import { Mic, Square, Loader2 } from 'lucide-react';

interface RecordButtonProps {
  isRecording: boolean;
  isProcessing?: boolean;
  onClick: () => void;
  disabled?: boolean;
}

export function RecordButton({ isRecording, isProcessing, onClick, disabled }: RecordButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || isProcessing}
      className={`
        relative flex items-center justify-center w-28 h-28 rounded-full
        transition-all duration-300 ease-out
        border
        ${isRecording
          ? 'bg-white text-black border-white animate-pulse-record'
          : 'bg-transparent text-text-secondary border-border hover:border-border-hover hover:text-text-primary'
        }
        ${disabled ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'}
      `}
    >
      {isProcessing ? (
        <Loader2 className="w-8 h-8 animate-spin" />
      ) : isRecording ? (
        <Square className="w-8 h-8 fill-current" />
      ) : (
        <Mic className="w-8 h-8" />
      )}
    </button>
  );
}
