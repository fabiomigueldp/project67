import { useCallback, useState } from 'react';
import type { STTConfig } from '../types';
import { generateId } from '../types';
import { durationToCostTicks, extractCostTicks } from '../lib/cost-calculator';

const API_URL = '/api/stt';

interface BatchResult {
  id: string;
  text: string;
  words: { text: string; start: number; end: number; confidence?: number; speaker?: number }[];
  timestamp: number;
  duration: number;
  costTicks?: number;
  estimatedCostTicks: number;
  rawResponse: unknown;
}

interface BatchState {
  status: 'idle' | 'uploading' | 'processing' | 'done' | 'error';
  error: string | null;
}

export function useBatchSTT() {
  const [state, setState] = useState<BatchState>({
    status: 'idle',
    error: null,
  });

  const transcribe = useCallback(async (
    apiKey: string,
    config: STTConfig,
    blob: Blob,
    mimeType: string
  ): Promise<BatchResult> => {
    try {
      setState({ status: 'uploading', error: null });

      const formData = new FormData();
      const ext = mimeType.includes('webm') ? 'webm' : mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'm4a' : 'wav';
      if (config.language && config.language !== 'auto') {
        formData.append('language', config.language);
      }
      formData.append('format', config.format ? 'true' : 'false');
      formData.append('diarize', config.diarize ? 'true' : 'false');
      formData.append('filler_words', config.fillerWords ? 'true' : 'false');
      formData.append('file', blob, `recording.${ext}`);

      setState({ status: 'processing', error: null });

      const url = `${API_URL}?key=${encodeURIComponent(apiKey)}`;
      const response = await fetch(url, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Erro ${response.status}: ${text}`);
      }

      const result = await response.json() as Record<string, unknown>;
      setState({ status: 'done', error: null });

      const duration = Number(result.duration ?? 0);
      const costTicks = extractCostTicks(result);
      const words = Array.isArray(result.words) ? result.words : [];

      return {
        id: generateId(),
        text: String(result.text ?? ''),
        words: words.map((w): { text: string; start: number; end: number; confidence?: number; speaker?: number } => {
          const word = typeof w === 'object' && w !== null ? w as Record<string, unknown> : {};
          return {
            text: String(word.text ?? ''),
            start: Number(word.start ?? 0),
            end: Number(word.end ?? 0),
            confidence: typeof word.confidence === 'number' ? word.confidence : undefined,
            speaker: typeof word.speaker === 'number' ? word.speaker : undefined,
          };
        }),
        timestamp: Date.now(),
        duration,
        costTicks,
        estimatedCostTicks: durationToCostTicks(duration, 'batch'),
        rawResponse: result,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro de transcrição';
      setState({ status: 'error', error: message });
      throw err;
    }
  }, []);

  const reset = useCallback(() => {
    setState({ status: 'idle', error: null });
  }, []);

  return {
    ...state,
    transcribe,
    reset,
  };
}
