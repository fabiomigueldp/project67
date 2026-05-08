import { useCallback, useRef, useState } from 'react';
import { float32ToInt16, downsampleBuffer, getMimeTypeForRecording } from '../lib/audio-utils';

const TARGET_SAMPLE_RATE = 16000;
const CHUNK_MS = 100;

interface AudioCaptureState {
  isRecording: boolean;
  error: string | null;
}

export function useAudioCapture() {
  const [state, setState] = useState<AudioCaptureState>({ isRecording: false, error: null });
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const bufferRef = useRef<Float32Array[]>([]);
  const accumulatedRef = useRef<Float32Array>(new Float32Array(0));
  const sampleRateRef = useRef<number>(48000);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onChunkRef = useRef<((data: Int16Array) => void) | null>(null);

  // Batch recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const batchChunksRef = useRef<Blob[]>([]);

  const flushStreamingBuffers = useCallback((flushRemainder = false) => {
    if (bufferRef.current.length > 0) {
      const joined = new Float32Array(bufferRef.current.reduce((s, b) => s + b.length, 0));
      let offset = 0;
      for (const b of bufferRef.current) {
        joined.set(b, offset);
        offset += b.length;
      }
      bufferRef.current = [];

      const downsampled = downsampleBuffer(joined, sampleRateRef.current, TARGET_SAMPLE_RATE);
      const next = new Float32Array(accumulatedRef.current.length + downsampled.length);
      next.set(accumulatedRef.current);
      next.set(downsampled, accumulatedRef.current.length);
      accumulatedRef.current = next;
    }

    const chunkSamples = Math.round((TARGET_SAMPLE_RATE * CHUNK_MS) / 1000);
    while (accumulatedRef.current.length >= chunkSamples) {
      const slice = accumulatedRef.current.slice(0, chunkSamples);
      onChunkRef.current?.(float32ToInt16(slice));
      accumulatedRef.current = accumulatedRef.current.slice(chunkSamples);
    }

    if (flushRemainder && accumulatedRef.current.length > 0) {
      onChunkRef.current?.(float32ToInt16(accumulatedRef.current));
      accumulatedRef.current = new Float32Array(0);
    }
  }, []);

  const startStreaming = useCallback(async (onChunk: (data: Int16Array) => void) => {
    try {
      setState({ isRecording: true, error: null });
      onChunkRef.current = onChunk;
      bufferRef.current = [];
      accumulatedRef.current = new Float32Array(0);

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioContext = new AudioContext({ sampleRate: 48000 });
      audioContextRef.current = audioContext;
      sampleRateRef.current = audioContext.sampleRate;

      const source = audioContext.createMediaStreamSource(stream);
      sourceRef.current = source;

      const bufferSize = 4096;
      const processor = audioContext.createScriptProcessor(bufferSize, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        const data = e.inputBuffer.getChannelData(0);
        bufferRef.current.push(new Float32Array(data));
      };

      const gain = audioContext.createGain();
      gain.gain.value = 0;
      gainRef.current = gain;

      source.connect(processor);
      processor.connect(gain);
      gain.connect(audioContext.destination);

      intervalRef.current = setInterval(() => {
        flushStreamingBuffers();
      }, CHUNK_MS);
    } catch (err) {
      setState({ isRecording: false, error: err instanceof Error ? err.message : 'Microfone negado' });
    }
  }, [flushStreamingBuffers]);

  const stopStreaming = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    flushStreamingBuffers(true);
    processorRef.current?.disconnect();
    sourceRef.current?.disconnect();
    gainRef.current?.disconnect();
    audioContextRef.current?.close();
    streamRef.current?.getTracks().forEach(t => t.stop());
    processorRef.current = null;
    sourceRef.current = null;
    gainRef.current = null;
    audioContextRef.current = null;
    streamRef.current = null;
    bufferRef.current = [];
    accumulatedRef.current = new Float32Array(0);
    setState({ isRecording: false, error: null });
  }, [flushStreamingBuffers]);

  const startBatch = useCallback(async (): Promise<{ blob: Blob; mimeType: string }> => {
    try {
      setState({ isRecording: true, error: null });
      batchChunksRef.current = [];

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = getMimeTypeForRecording();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;

      return new Promise((resolve, reject) => {
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) batchChunksRef.current.push(e.data);
        };

        recorder.onstop = () => {
          const blob = new Blob(batchChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          stream.getTracks().forEach(t => t.stop());
          setState({ isRecording: false, error: null });
          resolve({ blob, mimeType: recorder.mimeType || 'audio/webm' });
        };

        recorder.onerror = (e) => {
          const message = e instanceof ErrorEvent && e.message ? e.message : 'Erro de gravação';
          stream.getTracks().forEach(t => t.stop());
          setState({ isRecording: false, error: message });
          reject(new Error(message));
        };

        recorder.start(1000);
      });
    } catch (err) {
      setState({ isRecording: false, error: err instanceof Error ? err.message : 'Microfone negado' });
      throw err;
    }
  }, []);

  const stopBatch = useCallback(() => {
    mediaRecorderRef.current?.stop();
  }, []);

  return {
    isRecording: state.isRecording,
    error: state.error,
    startStreaming,
    stopStreaming,
    startBatch,
    stopBatch,
  };
}
