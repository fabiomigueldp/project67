export interface STTConfig {
  language: string;
  format: boolean;
  diarize: boolean;
  fillerWords: boolean;
  interimResults: boolean;
  endpointing: number;
}

export interface Word {
  text: string;
  start: number;
  end: number;
  confidence?: number;
  speaker?: number;
}

export interface TextBlock {
  id: string;
  text: string;
  words: Word[];
  timestamp: number;
  duration: number;
  costTicks?: number;
  estimatedCostTicks: number;
  rawResponse?: unknown;
  isInterim: boolean;
}

export interface Session {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  mode: 'streaming' | 'batch';
  config: STTConfig;
  blocks: TextBlock[];
  text: string;
  totalCostTicks: number;
  totalDuration: number;
  isActive: boolean;
  isRecording: boolean;
}

export interface AppState {
  sessions: Session[];
  activeSessionId: string | null;
  apiKey: string;
  globalConfig: STTConfig;
}

export const DEFAULT_CONFIG: STTConfig = {
  language: 'pt',
  format: true,
  diarize: false,
  fillerWords: false,
  interimResults: true,
  endpointing: 300,
};

export function generateId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const SUPPORTED_LANGUAGES = [
  { code: 'auto', name: 'Auto' },
  { code: 'ar', name: 'Arabic' },
  { code: 'cs', name: 'Czech' },
  { code: 'da', name: 'Danish' },
  { code: 'nl', name: 'Dutch' },
  { code: 'en', name: 'English' },
  { code: 'fil', name: 'Filipino' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'hi', name: 'Hindi' },
  { code: 'id', name: 'Indonesian' },
  { code: 'it', name: 'Italian' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'mk', name: 'Macedonian' },
  { code: 'ms', name: 'Malay' },
  { code: 'fa', name: 'Persian' },
  { code: 'pl', name: 'Polish' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ro', name: 'Romanian' },
  { code: 'ru', name: 'Russian' },
  { code: 'es', name: 'Spanish' },
  { code: 'sv', name: 'Swedish' },
  { code: 'th', name: 'Thai' },
  { code: 'tr', name: 'Turkish' },
  { code: 'vi', name: 'Vietnamese' },
];
