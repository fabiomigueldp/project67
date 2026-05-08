import { Radio, FileAudio } from 'lucide-react';

interface ModeToggleProps {
  mode: 'streaming' | 'batch';
  onChange: (mode: 'streaming' | 'batch') => void;
  disabled?: boolean;
}

export function ModeToggle({ mode, onChange, disabled }: ModeToggleProps) {
  return (
    <div className="inline-flex items-center bg-surface border border-border rounded-md p-0.5">
      <button
        onClick={() => onChange('streaming')}
        disabled={disabled}
        className={`
          flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-mono uppercase tracking-wider transition-colors
          ${mode === 'streaming'
            ? 'bg-border-hover text-text-primary'
            : 'text-text-tertiary hover:text-text-secondary'
          }
          ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}
        `}
      >
        <Radio className="w-3 h-3" />
        Streaming
      </button>
      <button
        onClick={() => onChange('batch')}
        disabled={disabled}
        className={`
          flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-mono uppercase tracking-wider transition-colors
          ${mode === 'batch'
            ? 'bg-border-hover text-text-primary'
            : 'text-text-tertiary hover:text-text-secondary'
          }
          ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}
        `}
      >
        <FileAudio className="w-3 h-3" />
        Batch
      </button>
    </div>
  );
}
