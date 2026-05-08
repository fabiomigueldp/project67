import { useState, useCallback, useEffect, useRef } from 'react';
import { Settings, Menu, AlertCircle, Plus } from 'lucide-react';
import { useSessions } from './hooks/useSessions';
import { useAudioCapture } from './hooks/useAudioCapture';
import { useStreamingSTT } from './hooks/useStreamingSTT';
import { useBatchSTT } from './hooks/useBatchSTT';
import { RecordButton } from './components/RecordButton';
import { CostDashboard } from './components/CostDashboard';
import { ModeToggle } from './components/ModeToggle';
import { TranscriptionPanel } from './components/TranscriptionPanel';
import { SettingsDrawer } from './components/SettingsDrawer';
import { SessionsMenu } from './components/SessionsMenu';
import { pcmChunksToWavBlob } from './lib/audio-utils';
import { durationToCostTicks } from './lib/cost-calculator';

function App() {
  const {
    state,
    activeSession,
    createSession,
    startRecording,
    updateLiveBlock,
    finalizeBlock,
    replaceBlocks,
    finalizeInterimBlocks,
    reconcileStreamingCost,
    stopRecording,
    deleteSession,
    renameSession,
    setActiveSession,
    setApiKey,
    setGlobalConfig,
  } = useSessions();

  const audio = useAudioCapture();
  const streaming = useStreamingSTT();
  const batch = useBatchSTT();
  const streamingPcmChunksRef = useRef<Int16Array[]>([]);

  const [mode, setMode] = useState<'streaming' | 'batch'>('streaming');
  const [settingsOpen, setSettingsOpen] = useState(() => !state.apiKey);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const statusText =
    streaming.status === 'connecting' ? 'Conectando...' :
    streaming.status === 'listening' ? 'Ouvindo' :
    streaming.status === 'finalizing' ? 'Finalizando' :
    batch.status === 'uploading' ? 'Enviando' :
    batch.status === 'processing' ? 'Processando' :
    audio.error || streaming.error || batch.error ? 'Erro' :
    activeSession?.isRecording ? 'Gravando' :
    'Pronto';

  // Update live block as text comes in
  useEffect(() => {
    if (!activeSession?.isRecording || mode !== 'streaming') return;
    if (activeSession.config.diarize) return;
    if (streaming.liveText) {
      updateLiveBlock(activeSession.id, streaming.liveText, streaming.liveWords, streaming.duration);
    }
  }, [streaming.liveText, streaming.liveWords, streaming.duration, activeSession?.id, activeSession?.isRecording, activeSession?.config.diarize, mode, updateLiveBlock]);

  const handleNewSession = useCallback(() => {
    const id = createSession(mode, state.globalConfig);
    setActiveSession(id);
  }, [createSession, mode, state.globalConfig, setActiveSession]);

  const handleToggleRecord = useCallback(async () => {
    if (!state.apiKey) {
      setSettingsOpen(true);
      return;
    }

    // Stop recording
    if (activeSession?.isRecording) {
      if (mode === 'streaming') {
        audio.stopStreaming();
        streaming.stop();
      } else {
        audio.stopBatch();
      }
      return;
    }

    // Start recording
    let sessionId = activeSession?.id;
    if (!sessionId) {
      sessionId = createSession(mode, state.globalConfig);
    }

    startRecording(sessionId, mode);

    if (mode === 'streaming') {
      streamingPcmChunksRef.current = [];
      const refineWithBatch = state.globalConfig.diarize;
      try {
        await streaming.start(state.apiKey, state.globalConfig, {
          onUtteranceComplete: (text, words, duration) => {
            if (refineWithBatch) {
              updateLiveBlock(sessionId, text, words, duration);
            } else {
              finalizeBlock(sessionId, text, words, duration);
            }
            startRecording(sessionId, mode);
          },
          onComplete: async (text, words, duration, costTicks) => {
            if (refineWithBatch) {
              if (text.trim().length > 0 || words.length > 0) {
                updateLiveBlock(sessionId, text, words, duration);
              }

              try {
                const wavBlob = pcmChunksToWavBlob(streamingPcmChunksRef.current);
                const item = await batch.transcribe(state.apiKey, state.globalConfig, wavBlob, 'audio/wav');
                const streamingCostTicks = costTicks ?? durationToCostTicks(duration, 'streaming');
                const batchCostTicks = item.costTicks ?? item.estimatedCostTicks;
                replaceBlocks(sessionId, [{
                  id: item.id,
                  text: item.text,
                  words: item.words,
                  timestamp: item.timestamp,
                  duration: item.duration,
                  costTicks: streamingCostTicks + batchCostTicks,
                  estimatedCostTicks: item.estimatedCostTicks,
                  rawResponse: item.rawResponse,
                  isInterim: false,
                }]);
                batch.reset();
              } catch {
                finalizeInterimBlocks(sessionId, 'streaming');
              } finally {
                streamingPcmChunksRef.current = [];
              }
            } else {
              if (text.trim().length > 0 || words.length > 0) {
                finalizeBlock(sessionId, text, words, duration);
              }
              if (costTicks != null) {
                reconcileStreamingCost(sessionId, costTicks);
              }
            }
            audio.stopStreaming();
            stopRecording(sessionId);
            streaming.reset();
          },
          onError: () => {
            if (refineWithBatch) {
              finalizeInterimBlocks(sessionId, 'streaming');
            }
            streamingPcmChunksRef.current = [];
            audio.stopStreaming();
            stopRecording(sessionId);
            streaming.reset();
          },
        });
        await audio.startStreaming((chunk) => {
          if (refineWithBatch) {
            streamingPcmChunksRef.current.push(new Int16Array(chunk));
          }
          streaming.sendChunk(chunk);
        });
      } catch {
        stopRecording(sessionId);
        streaming.abort();
        audio.stopStreaming();
        streamingPcmChunksRef.current = [];
      }
    } else {
      try {
        const { blob, mimeType } = await audio.startBatch();
        const item = await batch.transcribe(state.apiKey, state.globalConfig, blob, mimeType);
        finalizeBlock(sessionId, item.text, item.words, item.duration, item.costTicks, item.rawResponse, 'batch');
        stopRecording(sessionId);
        batch.reset();
      } catch {
        stopRecording(sessionId);
      }
    }
  }, [state.apiKey, state.globalConfig, activeSession, mode, createSession, startRecording, streaming, audio, batch, stopRecording, updateLiveBlock, finalizeBlock, replaceBlocks, finalizeInterimBlocks, reconcileStreamingCost]);

  const isRecording = activeSession?.isRecording ?? false;
  const isProcessing = batch.status === 'uploading' || batch.status === 'processing';

  return (
    <div className="h-full flex flex-col bg-bg">
      {/* Header */}
      <header className="h-14 flex-shrink-0 flex items-center justify-between px-5 border-b border-border bg-bg/80 backdrop-blur-sm z-30">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSessionsOpen(true)}
            className="text-text-tertiary hover:text-text-primary transition-colors p-1"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            onClick={handleNewSession}
            className="text-text-tertiary hover:text-text-primary transition-colors p-1"
            title="Nova sessão"
          >
            <Plus className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono uppercase tracking-widest text-text-secondary ml-1">echo.stt</span>
        </div>

        <CostDashboard session={activeSession} />

        <button
          onClick={() => setSettingsOpen(true)}
          className="text-text-tertiary hover:text-text-primary transition-colors p-1"
        >
          <Settings className="w-4 h-4" />
        </button>
      </header>

      {/* Main Stage */}
      <main className="flex-1 flex flex-col min-h-0 overflow-hidden">
        {/* Mode Toggle + Button Area */}
        <div className="flex-shrink-0 flex flex-col items-center justify-center py-6 gap-4">
          <ModeToggle
            mode={mode}
            onChange={setMode}
            disabled={isRecording || isProcessing}
          />

          <RecordButton
            isRecording={isRecording}
            isProcessing={isProcessing}
            onClick={handleToggleRecord}
            disabled={!state.apiKey}
          />

          <div className="flex items-center gap-2 h-4">
            {(audio.error || streaming.error || batch.error) ? (
              <>
                <AlertCircle className="w-3 h-3 text-red-400" />
                <span className="text-[11px] font-mono text-red-400">
                  {audio.error || streaming.error || batch.error}
                </span>
              </>
            ) : (
              <span className="text-[11px] font-mono text-text-tertiary uppercase tracking-wider">
                {statusText}
              </span>
            )}
          </div>
        </div>

        {/* Transcription Panel */}
        <div className="flex-1 min-h-0 px-5 pb-5">
          <TranscriptionPanel
            session={activeSession}
            liveText={streaming.liveText}
            liveWords={streaming.liveWords}
            isRecording={isRecording}
          />
        </div>
      </main>

      {/* Drawers */}
      <SessionsMenu
        isOpen={sessionsOpen}
        onClose={() => setSessionsOpen(false)}
        sessions={state.sessions}
        activeSessionId={state.activeSessionId}
        onSelect={setActiveSession}
        onDelete={deleteSession}
        onRename={renameSession}
        onNewSession={() => {
          handleNewSession();
          setSessionsOpen(false);
        }}
      />

      <SettingsDrawer
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiKey={state.apiKey}
        onApiKeyChange={setApiKey}
        config={state.globalConfig}
        onConfigChange={setGlobalConfig}
      />
    </div>
  );
}

export default App;
