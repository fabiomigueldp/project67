import { useCallback, useRef, useState } from 'react';
import type { STTConfig, Word } from '../types';

const WS_URL = '/api/stt-stream';

interface StreamingCallbacks {
  onUtteranceComplete?: (text: string, words: Word[], duration: number) => void;
  onComplete?: (text: string, words: Word[], duration: number, costTicks?: number) => void;
  onError?: (message: string) => void;
}

interface StreamingState {
  status: 'idle' | 'connecting' | 'listening' | 'finalizing' | 'error';
  error: string | null;
  liveText: string;
  liveWords: Word[];
  duration: number;
}

const INITIAL_STATE: StreamingState = {
  status: 'idle',
  error: null,
  liveText: '',
  liveWords: [],
  duration: 0,
};

function tokenKey(value: string): string {
  return value
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function textTokens(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

function mergeTranscript(existing: string, incoming: string): string {
  const current = existing.trim();
  const next = incoming.trim();
  if (!current) return next;
  if (!next) return current;
  if (current === next) return current;
  if (next.startsWith(current)) return next;
  if (current.startsWith(next) || current.endsWith(next)) return current;

  const currentTokens = textTokens(current);
  const nextTokens = textTokens(next);
  const maxOverlap = Math.min(currentTokens.length, nextTokens.length);

  for (let size = maxOverlap; size > 0; size--) {
    const currentSuffix = currentTokens.slice(-size).map(tokenKey);
    const nextPrefix = nextTokens.slice(0, size).map(tokenKey);
    if (currentSuffix.every((token, index) => token === nextPrefix[index])) {
      return `${current} ${nextTokens.slice(size).join(' ')}`.trim();
    }
  }

  return `${current} ${next}`.trim();
}

function wordKey(word: Word): string {
  return tokenKey(word.text);
}

function wordsStartWith(words: Word[], prefix: Word[]): boolean {
  if (prefix.length > words.length) return false;
  return prefix.every((word, index) => wordKey(word) === wordKey(words[index]));
}

function wordsEndWith(words: Word[], suffix: Word[]): boolean {
  if (suffix.length > words.length) return false;
  const offset = words.length - suffix.length;
  return suffix.every((word, index) => wordKey(word) === wordKey(words[offset + index]));
}

function mergeWords(existing: Word[], incoming: Word[]): Word[] {
  if (existing.length === 0) return incoming;
  if (incoming.length === 0) return existing;
  if (wordsStartWith(incoming, existing)) return incoming;
  if (wordsStartWith(existing, incoming) || wordsEndWith(existing, incoming)) return existing;

  const maxOverlap = Math.min(existing.length, incoming.length);
  for (let size = maxOverlap; size > 0; size--) {
    const existingSuffix = existing.slice(-size);
    const incomingPrefix = incoming.slice(0, size);
    if (existingSuffix.every((word, index) => wordKey(word) === wordKey(incomingPrefix[index]))) {
      return [...existing, ...incoming.slice(size)];
    }
  }

  return [...existing, ...incoming];
}

export function useStreamingSTT() {
  const [state, setState] = useState<StreamingState>(INITIAL_STATE);

  const wsRef = useRef<WebSocket | null>(null);
  const startTimeRef = useRef<number>(0);
  const callbacksRef = useRef<StreamingCallbacks>({});
  const stableTextRef = useRef('');
  const stableWordsRef = useRef<Word[]>([]);
  const completedUtteranceCountRef = useRef(0);

  const resetStableUtterance = useCallback(() => {
    stableTextRef.current = '';
    stableWordsRef.current = [];
  }, []);

  const start = useCallback((apiKey: string, config: STTConfig, callbacks: StreamingCallbacks = {}): Promise<void> => {
    return new Promise((resolve, reject) => {
      callbacksRef.current = callbacks;
      startTimeRef.current = Date.now();
      completedUtteranceCountRef.current = 0;
      resetStableUtterance();

      const params = new URLSearchParams({
        key: apiKey,
        sample_rate: '16000',
        encoding: 'pcm',
        interim_results: config.interimResults ? 'true' : 'false',
        endpointing: String(config.endpointing),
        language: config.language === 'auto' ? '' : config.language,
        diarize: config.diarize ? 'true' : 'false',
        filler_words: config.fillerWords ? 'true' : 'false',
      });

      const url = `${WS_URL}?${params.toString()}`;
      const ws = new WebSocket(url);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      setState({ status: 'connecting', error: null, liveText: '', liveWords: [], duration: 0 });

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);

        if (msg.type === 'transcript.created') {
          setState(prev => ({ ...prev, status: 'listening' }));
          resolve();
          return;
        }

        if (msg.type === 'transcript.partial') {
          const text = msg.text ?? '';
          const words = (msg.words ?? []) as Word[];
          const duration = msg.duration ?? ((Date.now() - startTimeRef.current) / 1000);
          const isFinal = Boolean(msg.is_final);
          const speechFinal = Boolean(msg.speech_final);

          const mergedText = speechFinal
            ? (text.trim() || stableTextRef.current)
            : mergeTranscript(stableTextRef.current, text);
          const mergedWords = speechFinal
            ? (words.length > 0 ? words : stableWordsRef.current)
            : mergeWords(stableWordsRef.current, words);

          if (isFinal && !speechFinal) {
            stableTextRef.current = mergedText;
            stableWordsRef.current = mergedWords;
          }

          setState(prev => ({
            ...prev,
            status: 'listening',
            liveText: speechFinal ? '' : mergedText,
            liveWords: speechFinal ? [] : mergedWords,
            duration,
          }));

          if (speechFinal && (mergedText.trim().length > 0 || mergedWords.length > 0)) {
            callbacksRef.current.onUtteranceComplete?.(mergedText, mergedWords, duration);
            completedUtteranceCountRef.current += 1;
            resetStableUtterance();
          }
        }

        if (msg.type === 'transcript.done') {
          const doneText = String(msg.text ?? '').trim();
          const doneWords = (msg.words ?? []) as Word[];
          const hasUnclosedUtterance = stableTextRef.current.trim().length > 0 || stableWordsRef.current.length > 0;
          const shouldUseDoneTranscript = completedUtteranceCountRef.current === 0 || hasUnclosedUtterance;
          const text = shouldUseDoneTranscript ? (doneText || stableTextRef.current) : '';
          const words = shouldUseDoneTranscript ? (doneWords.length > 0 ? doneWords : stableWordsRef.current) : [];
          const duration = msg.duration ?? ((Date.now() - startTimeRef.current) / 1000);
          const costTicks = msg.usage?.cost_in_usd_ticks;

          setState(prev => ({
            ...prev,
            status: 'idle',
            liveText: '',
            liveWords: [],
            duration,
          }));

          callbacksRef.current.onComplete?.(text, words, duration, costTicks);
          callbacksRef.current = {};
          completedUtteranceCountRef.current = 0;
          resetStableUtterance();
          ws.close();
        }

        if (msg.type === 'error') {
          setState(prev => ({ ...prev, status: 'error', error: msg.message }));
          callbacksRef.current.onError?.(msg.message);
        }
      };

      ws.onerror = () => {
        setState(prev => ({ ...prev, status: 'error', error: 'Erro de conexão' }));
        callbacksRef.current.onError?.('Erro de conexão');
        reject(new Error('WebSocket error'));
      };

      ws.onclose = () => {
        setState(prev => prev.status === 'listening' ? { ...prev, status: 'idle' } : prev);
      };
    });
  }, [resetStableUtterance]);

  const sendChunk = useCallback((data: Int16Array) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(data.buffer as ArrayBuffer);
    }
  }, []);

  const stop = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'audio.done' }));
      setState(prev => ({ ...prev, status: 'finalizing' }));
    }
  }, []);

  const abort = useCallback(() => {
    wsRef.current?.close();
    callbacksRef.current = {};
    completedUtteranceCountRef.current = 0;
    resetStableUtterance();
    setState(INITIAL_STATE);
  }, [resetStableUtterance]);

  const reset = useCallback(() => {
    callbacksRef.current = {};
    completedUtteranceCountRef.current = 0;
    resetStableUtterance();
    setState(INITIAL_STATE);
  }, [resetStableUtterance]);

  return {
    ...state,
    start,
    sendChunk,
    stop,
    abort,
    reset,
  };
}
