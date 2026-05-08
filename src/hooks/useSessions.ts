import { useCallback, useState, useEffect } from 'react';
import type { AppState, Session, STTConfig, TextBlock, Word } from '../types';
import { DEFAULT_CONFIG, generateId } from '../types';
import { durationToCostTicks } from '../lib/cost-calculator';

const STORAGE_KEY = 'echo-stt-state-v2';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState & { sessions?: unknown[] };
      // migrate from v1 if needed
      if (Array.isArray(parsed.sessions) && isRecord(parsed.sessions[0]) && parsed.sessions[0].items !== undefined) {
        parsed.sessions = parsed.sessions.map((session) => {
          const s: Record<string, unknown> = isRecord(session) ? session : {};
          const items: unknown[] = Array.isArray(s.items) ? s.items : [];
          return {
          ...s,
          blocks: items.map((legacyItem) => {
            const item = isRecord(legacyItem) ? legacyItem : {};
            return {
            id: String(item.id ?? generateId()),
            text: String(item.text ?? ''),
            words: Array.isArray(item.words) ? item.words as Word[] : [],
            timestamp: Number(item.timestamp ?? Date.now()),
            duration: Number(item.duration ?? 0),
            costTicks: typeof item.costTicks === 'number' ? item.costTicks : undefined,
            estimatedCostTicks: typeof item.estimatedCostTicks === 'number' ? item.estimatedCostTicks : 0,
            rawResponse: item.rawResponse,
            isInterim: false,
            };
          }),
          text: items
            .map((legacyItem) => isRecord(legacyItem) ? String(legacyItem.text ?? '') : '')
            .join(' '),
          isRecording: false,
          };
        }) as Session[];
      }
      return parsed;
    }
  } catch {
    // Ignore malformed or unavailable localStorage state and start clean.
  }
  return {
    sessions: [],
    activeSessionId: null,
    apiKey: '',
    globalConfig: DEFAULT_CONFIG,
  };
}

function saveState(state: AppState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or browser privacy failures.
  }
}

function deriveText(blocks: TextBlock[]): string {
  return blocks
    .filter(b => !b.isInterim && b.text.trim().length > 0)
    .map(b => b.text)
    .join(' ')
    .trim();
}

function computeTotals(blocks: TextBlock[]) {
  const totalDuration = blocks.reduce((sum, b) => sum + b.duration, 0);
  const totalCostTicks = blocks.reduce((sum, b) => sum + (b.costTicks ?? b.estimatedCostTicks), 0);
  return { totalDuration, totalCostTicks };
}

function distributeCostTicks(blocks: TextBlock[], actualTotalCostTicks: number): TextBlock[] {
  const finalizedIndexes = blocks
    .map((block, index) => ({ block, index }))
    .filter(({ block }) => !block.isInterim && block.text.trim().length > 0);

  if (finalizedIndexes.length === 0) return blocks;

  const totalDuration = finalizedIndexes.reduce((sum, { block }) => sum + block.duration, 0);
  let assignedTicks = 0;

  return blocks.map((block, index) => {
    const finalizedIndex = finalizedIndexes.findIndex(item => item.index === index);
    if (finalizedIndex === -1) return block;

    const isLast = finalizedIndex === finalizedIndexes.length - 1;
    const costTicks = isLast
      ? actualTotalCostTicks - assignedTicks
      : Math.round(
        actualTotalCostTicks * (
          totalDuration > 0
            ? block.duration / totalDuration
            : 1 / finalizedIndexes.length
        )
      );

    assignedTicks += costTicks;
    return { ...block, costTicks };
  });
}

export function useSessions() {
  const [state, setState] = useState<AppState>(loadState);

  useEffect(() => {
    saveState(state);
  }, [state]);

  const createSession = useCallback((mode: 'streaming' | 'batch', config: STTConfig) => {
    const session: Session = {
      id: generateId(),
      name: `Sessão ${new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      mode,
      config,
      blocks: [],
      text: '',
      totalCostTicks: 0,
      totalDuration: 0,
      isActive: true,
      isRecording: false,
    };
    setState(prev => ({
      ...prev,
      sessions: [session, ...prev.sessions.map(s => ({ ...s, isActive: false }))],
      activeSessionId: session.id,
    }));
    return session.id;
  }, []);

  const startRecording = useCallback((sessionId: string, mode: 'streaming' | 'batch') => {
    setState(prev => {
      const sessions = prev.sessions.map(s => {
        if (s.id !== sessionId) return s;
        const block: TextBlock = {
          id: generateId(),
          text: '',
          words: [],
          timestamp: Date.now(),
          duration: 0,
          estimatedCostTicks: 0,
          isInterim: true,
        };
        return {
          ...s,
          mode,
          blocks: [...s.blocks, block],
          isRecording: true,
          updatedAt: Date.now(),
        };
      });
      return { ...prev, sessions };
    });
  }, []);

  const updateLiveBlock = useCallback((sessionId: string, text: string, words: Word[], duration: number) => {
    setState(prev => {
      const sessions = prev.sessions.map(s => {
        if (s.id !== sessionId || s.blocks.length === 0) return s;
        const blocks = [...s.blocks];
        const last = blocks[blocks.length - 1];
        blocks[blocks.length - 1] = {
          ...last,
          text,
          words,
          duration,
          estimatedCostTicks: durationToCostTicks(duration, 'streaming'),
          isInterim: true,
        };
        const { totalDuration, totalCostTicks } = computeTotals(blocks);
        return {
          ...s,
          blocks,
          text: deriveText(blocks),
          totalDuration,
          totalCostTicks,
          updatedAt: Date.now(),
        };
      });
      return { ...prev, sessions };
    });
  }, []);

  const finalizeBlock = useCallback((
    sessionId: string,
    text: string,
    words: Word[],
    duration: number,
    costTicks?: number,
    rawResponse?: unknown,
    mode: 'streaming' | 'batch' = 'streaming'
  ) => {
    setState(prev => {
      const sessions = prev.sessions.map(s => {
        if (s.id !== sessionId || s.blocks.length === 0) return s;
        const blocks = [...s.blocks];
        const last = blocks[blocks.length - 1];
        blocks[blocks.length - 1] = {
          ...last,
          text,
          words,
          duration,
          costTicks,
          estimatedCostTicks: durationToCostTicks(duration, mode),
          rawResponse,
          isInterim: false,
        };
        const { totalDuration, totalCostTicks } = computeTotals(blocks);
        return {
          ...s,
          blocks,
          text: deriveText(blocks),
          totalDuration,
          totalCostTicks,
          updatedAt: Date.now(),
        };
      });
      return { ...prev, sessions };
    });
  }, []);

  const appendBlock = useCallback((sessionId: string, block: TextBlock) => {
    setState(prev => {
      const sessions = prev.sessions.map(s => {
        if (s.id !== sessionId) return s;
        const blocks = [...s.blocks, block];
        const { totalDuration, totalCostTicks } = computeTotals(blocks);
        return {
          ...s,
          blocks,
          text: deriveText(blocks),
          totalDuration,
          totalCostTicks,
          updatedAt: Date.now(),
        };
      });
      return { ...prev, sessions };
    });
  }, []);

  const replaceBlocks = useCallback((sessionId: string, nextBlocks: TextBlock[]) => {
    setState(prev => {
      const sessions = prev.sessions.map(s => {
        if (s.id !== sessionId) return s;
        const blocks = nextBlocks.filter(block => block.text.trim().length > 0 || block.words.length > 0);
        const { totalDuration, totalCostTicks } = computeTotals(blocks);
        return {
          ...s,
          blocks,
          text: deriveText(blocks),
          totalDuration,
          totalCostTicks,
          updatedAt: Date.now(),
        };
      });
      return { ...prev, sessions };
    });
  }, []);

  const finalizeInterimBlocks = useCallback((sessionId: string, mode: 'streaming' | 'batch' = 'streaming') => {
    setState(prev => {
      const sessions = prev.sessions.map(s => {
        if (s.id !== sessionId) return s;
        const blocks = s.blocks
          .filter(block => block.text.trim().length > 0 || block.words.length > 0)
          .map(block => ({
            ...block,
            isInterim: false,
            estimatedCostTicks: block.estimatedCostTicks || durationToCostTicks(block.duration, mode),
          }));
        const { totalDuration, totalCostTicks } = computeTotals(blocks);
        return {
          ...s,
          blocks,
          text: deriveText(blocks),
          totalDuration,
          totalCostTicks,
          updatedAt: Date.now(),
        };
      });
      return { ...prev, sessions };
    });
  }, []);

  const reconcileStreamingCost = useCallback((sessionId: string, actualTotalCostTicks: number) => {
    setState(prev => {
      const sessions = prev.sessions.map(s => {
        if (s.id !== sessionId) return s;
        const blocks = distributeCostTicks(s.blocks, actualTotalCostTicks);
        const { totalDuration, totalCostTicks } = computeTotals(blocks);
        return {
          ...s,
          blocks,
          totalDuration,
          totalCostTicks,
          updatedAt: Date.now(),
        };
      });
      return { ...prev, sessions };
    });
  }, []);

  const stopRecording = useCallback((sessionId: string) => {
    setState(prev => {
      const sessions = prev.sessions.map(s => {
        if (s.id !== sessionId) return s;
        // If last block is empty, remove it
        const blocks = s.blocks.length > 0 && s.blocks[s.blocks.length - 1].text === ''
          ? s.blocks.slice(0, -1)
          : s.blocks;
        const { totalDuration, totalCostTicks } = computeTotals(blocks);
        return {
          ...s,
          blocks,
          text: deriveText(blocks),
          totalDuration,
          totalCostTicks,
          isRecording: false,
          updatedAt: Date.now(),
        };
      });
      return { ...prev, sessions };
    });
  }, []);

  const deleteSession = useCallback((sessionId: string) => {
    setState(prev => {
      const sessions = prev.sessions.filter(s => s.id !== sessionId);
      return {
        ...prev,
        sessions,
        activeSessionId: prev.activeSessionId === sessionId ? (sessions[0]?.id ?? null) : prev.activeSessionId,
      };
    });
  }, []);

  const renameSession = useCallback((sessionId: string, name: string) => {
    setState(prev => ({
      ...prev,
      sessions: prev.sessions.map(s => (s.id === sessionId ? { ...s, name } : s)),
    }));
  }, []);

  const setActiveSession = useCallback((sessionId: string | null) => {
    setState(prev => ({
      ...prev,
      sessions: prev.sessions.map(s => ({ ...s, isActive: s.id === sessionId })),
      activeSessionId: sessionId,
    }));
  }, []);

  const setApiKey = useCallback((apiKey: string) => {
    setState(prev => ({ ...prev, apiKey }));
  }, []);

  const setGlobalConfig = useCallback((config: STTConfig) => {
    setState(prev => ({ ...prev, globalConfig: config }));
  }, []);

  const activeSession = state.sessions.find(s => s.id === state.activeSessionId) ?? null;

  return {
    state,
    activeSession,
    createSession,
    startRecording,
    updateLiveBlock,
    finalizeBlock,
    appendBlock,
    replaceBlocks,
    finalizeInterimBlocks,
    reconcileStreamingCost,
    stopRecording,
    deleteSession,
    renameSession,
    setActiveSession,
    setApiKey,
    setGlobalConfig,
  };
}
