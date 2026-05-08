import { useState } from 'react';
import { X, Eye, EyeOff, Info } from 'lucide-react';
import type { STTConfig } from '../types';
import { SUPPORTED_LANGUAGES } from '../types';

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  onApiKeyChange: (key: string) => void;
  config: STTConfig;
  onConfigChange: (config: STTConfig) => void;
}

export function SettingsDrawer({ isOpen, onClose, apiKey, onApiKeyChange, config, onConfigChange }: SettingsDrawerProps) {
  const [showKey, setShowKey] = useState(false);

  const update = (partial: Partial<STTConfig>) => {
    onConfigChange({ ...config, ...partial });
  };

  return (
    <>
      <div
        className={`
          fixed top-0 right-0 h-full w-80 bg-surface border-l border-border z-50
          transform transition-transform duration-300 ease-out
          flex flex-col
          ${isOpen ? 'translate-x-0' : 'translate-x-full'}
        `}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <span className="text-xs font-mono uppercase tracking-widest text-text-secondary">Configurações</span>
          <button onClick={onClose} className="text-text-tertiary hover:text-text-primary transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* API Key */}
          <div className="space-y-2">
            <label className="text-[10px] font-mono uppercase tracking-wider text-text-tertiary">API Key xAI</label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={e => onApiKeyChange(e.target.value)}
                placeholder="xai-..."
                className="w-full bg-bg border border-border rounded px-3 py-2 text-xs text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-border-hover font-mono"
              />
              <button
                onClick={() => setShowKey(!showKey)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-secondary"
              >
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <p className="text-[10px] text-text-tertiary leading-relaxed">
              Armazenada localmente. O app usa um proxy local para autenticar o streaming WebSocket com segurança.
            </p>
          </div>

          {/* Language */}
          <div className="space-y-2">
            <label className="text-[10px] font-mono uppercase tracking-wider text-text-tertiary">Idioma</label>
            <select
              value={config.language}
              onChange={e => update({ language: e.target.value })}
              className="w-full bg-bg border border-border rounded px-3 py-2 text-xs text-text-primary focus:outline-none focus:border-border-hover"
            >
              {SUPPORTED_LANGUAGES.map(lang => (
                <option key={lang.code} value={lang.code}>{lang.name}</option>
              ))}
            </select>
          </div>

          {/* Toggles */}
          <div className="space-y-3">
            <Toggle
              label="Formatação de texto"
              description="Controla o batch; no streaming a normalização depende do idioma"
              checked={config.format}
              onChange={v => update({ format: v })}
            />
            <Toggle
              label="Diarização"
              description="Identifica diferentes falantes"
              checked={config.diarize}
              onChange={v => update({ diarize: v })}
            />
            <Toggle
              label="Palavras de preenchimento"
              description="Inclui 'uh', 'um', 'er' na transcrição"
              checked={config.fillerWords}
              onChange={v => update({ fillerWords: v })}
            />
            <Toggle
              label="Resultados interim"
              description="Mostra transcrição parcial durante o streaming"
              checked={config.interimResults}
              onChange={v => update({ interimResults: v })}
            />
          </div>

          {/* Endpointing */}
          <div className="space-y-2">
            <label className="text-[10px] font-mono uppercase tracking-wider text-text-tertiary">
              Endpointing (ms): {config.endpointing}
            </label>
            <input
              type="range"
              min={0}
              max={5000}
              step={10}
              value={config.endpointing}
              onChange={e => update({ endpointing: Number(e.target.value) })}
              className="w-full accent-white"
            />
            <p className="text-[10px] text-text-tertiary">Silêncio necessário para finalizar uma frase no streaming.</p>
          </div>

          {/* Pricing info */}
          <div className="border border-border rounded p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-text-secondary">
              <Info className="w-3 h-3" />
              <span className="text-[10px] font-mono uppercase tracking-wider">Preços xAI STT</span>
            </div>
            <div className="flex justify-between text-[10px] font-mono text-text-tertiary">
              <span>Batch</span>
              <span>$0.10 / hora</span>
            </div>
            <div className="flex justify-between text-[10px] font-mono text-text-tertiary">
              <span>Streaming</span>
              <span>$0.20 / hora</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

function Toggle({ label, description, checked, onChange }: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <div className="text-xs text-text-primary">{label}</div>
        <div className="text-[10px] text-text-tertiary mt-0.5">{description}</div>
      </div>
      <button
        onClick={() => onChange(!checked)}
        className={`
          relative w-8 h-4 rounded-full transition-colors duration-200 flex-shrink-0 mt-0.5
          ${checked ? 'bg-white' : 'bg-border-hover'}
        `}
      >
        <span
          className={`
            absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-black transition-transform duration-200
            ${checked ? 'translate-x-4' : 'translate-x-0'}
          `}
        />
      </button>
    </div>
  );
}
