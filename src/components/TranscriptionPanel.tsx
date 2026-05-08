import { useRef, useEffect } from 'react';
import type { Session, TextBlock, Word } from '../types';

interface TranscriptionPanelProps {
  session: Session | null;
  liveText?: string;
  liveWords?: Word[];
  isRecording?: boolean;
}

interface SpeakerTurn {
  key: string;
  speaker?: number;
  text: string;
  isInterim: boolean;
}

function joinWords(words: Word[]): string {
  return words.reduce((text, word) => {
    const value = word.text.trim();
    if (!value) return text;
    if (!text) return value;
    if (/^[,.;:!?%)]/.test(value)) return `${text}${value}`;
    if (/[([]$/.test(text)) return `${text}${value}`;
    return `${text} ${value}`;
  }, '');
}

function blockToSpeakerTurns(block: TextBlock): SpeakerTurn[] {
  const hasSpeakers = block.words.some(word => word.speaker != null);
  if (!hasSpeakers) {
    return block.text.trim()
      ? [{ key: block.id, text: block.text, isInterim: block.isInterim }]
      : [];
  }

  const turns: SpeakerTurn[] = [];
  let currentSpeaker = block.words[0]?.speaker;
  let currentWords: Word[] = [];

  for (const word of block.words) {
    if (word.speaker !== currentSpeaker && currentWords.length > 0) {
      turns.push({
        key: `${block.id}-${turns.length}`,
        speaker: currentSpeaker,
        text: joinWords(currentWords),
        isInterim: block.isInterim,
      });
      currentWords = [];
    }

    currentSpeaker = word.speaker;
    currentWords.push(word);
  }

  if (currentWords.length > 0) {
    turns.push({
      key: `${block.id}-${turns.length}`,
      speaker: currentSpeaker,
      text: joinWords(currentWords),
      isInterim: block.isInterim,
    });
  }

  return turns.filter(turn => turn.text.trim().length > 0);
}

function liveToSpeakerTurns(liveText: string, liveWords: Word[]): SpeakerTurn[] {
  if (liveWords.some(word => word.speaker != null)) {
    return blockToSpeakerTurns({
      id: 'live',
      text: liveText,
      words: liveWords,
      timestamp: Date.now(),
      duration: 0,
      estimatedCostTicks: 0,
      isInterim: true,
    });
  }

  return liveText.trim()
    ? [{ key: 'live', text: liveText, isInterim: true }]
    : [];
}

export function TranscriptionPanel({ session, liveText = '', liveWords = [], isRecording }: TranscriptionPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isRecording || !containerRef.current) return;
    const el = containerRef.current;
    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (isNearBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }, [liveText, isRecording]);

  if (!session) {
    return (
      <div className="flex-1 flex flex-col min-h-0 border border-border/30 rounded-md">
        <div className="flex-1 flex items-start pt-8 px-6">
          <p className="text-xs font-mono text-text-tertiary tracking-wider">
            Pressione o botão para começar
          </p>
        </div>
      </div>
    );
  }

  const finalizedBlocks = session.blocks.filter(block => !block.isInterim && block.text.trim().length > 0);
  const previewBlocks = isRecording
    ? session.blocks.filter(block => block.text.trim().length > 0)
    : finalizedBlocks;
  const hasSpeakerData = session.config.diarize && (
    previewBlocks.some(block => block.words.some(word => word.speaker != null)) ||
    liveWords.some(word => word.speaker != null)
  );
  const speakerTurns = hasSpeakerData
    ? [
      ...previewBlocks.flatMap(blockToSpeakerTurns),
      ...(isRecording ? liveToSpeakerTurns(liveText, liveWords) : []),
    ]
    : [];
  const speakerMap = new Map<number, number>();
  const getSpeakerLabel = (speaker?: number) => {
    if (speaker == null) return 'Texto';
    let normalized = speakerMap.get(speaker);
    if (normalized == null) {
      normalized = speakerMap.size + 1;
      speakerMap.set(speaker, normalized);
    }
    return `Voz ${normalized}`;
  };
  const diarizedPreviewText = session.config.diarize && isRecording
    ? previewBlocks.map(block => block.text).join(' ').trim()
    : session.text;
  const hasText = session.text.length > 0 || diarizedPreviewText.length > 0 || (isRecording && liveText);

  return (
    <div className="flex-1 flex flex-col min-h-0 border border-border/30 rounded-md">
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto px-6 py-8"
      >
        {hasText ? (
          <div className="max-w-3xl mx-auto">
            {hasSpeakerData ? (
              <div>
                <div className="mb-5 flex items-center gap-3 text-[10px] font-mono uppercase tracking-wider text-text-tertiary">
                  <span>Vozes estimadas</span>
                  {isRecording && <span>Prévia ao vivo</span>}
                </div>
                <div className="space-y-4">
                  {speakerTurns.map((turn) => (
                    <div key={turn.key} className="grid grid-cols-[4.75rem_1fr] gap-5">
                      <div className="pt-0.5 text-[10px] font-mono uppercase tracking-wider text-text-tertiary">
                        {getSpeakerLabel(turn.speaker)}
                      </div>
                      <p className={`text-[15px] leading-[1.7] whitespace-pre-wrap ${turn.isInterim ? 'text-text-secondary opacity-50' : 'text-text-primary'}`}>
                        {turn.text}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-[15px] leading-[1.7] text-text-primary whitespace-pre-wrap">
                {diarizedPreviewText}
                {isRecording && liveText && (
                  <>
                    {diarizedPreviewText.length > 0 && ' '}
                    <span className="text-text-secondary opacity-40">{liveText}</span>
                  </>
                )}
              </p>
            )}
          </div>
        ) : (
          <p className="text-xs font-mono text-text-tertiary tracking-wider">
            Aguardando áudio...
          </p>
        )}
      </div>
    </div>
  );
}
