import { useState } from 'react';
import { X, Trash2, MessageSquare, Plus } from 'lucide-react';
import type { Session } from '../types';
import { formatTimestamp, formatCost, formatDuration } from '../lib/format';

interface SessionsMenuProps {
  isOpen: boolean;
  onClose: () => void;
  sessions: Session[];
  activeSessionId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onNewSession: () => void;
}

export function SessionsMenu({ isOpen, onClose, sessions, activeSessionId, onSelect, onDelete, onRename, onNewSession }: SessionsMenuProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const startRename = (s: Session) => {
    setEditingId(s.id);
    setEditName(s.name);
  };

  const commitRename = () => {
    if (editingId && editName.trim()) {
      onRename(editingId, editName.trim());
    }
    setEditingId(null);
  };

  return (
    <>
      <div
        className={`
          fixed top-0 left-0 h-full w-72 bg-surface border-r border-border z-50
          transform transition-transform duration-300 ease-out
          flex flex-col
          ${isOpen ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <span className="text-xs font-mono uppercase tracking-widest text-text-secondary">Sessões</span>
          <div className="flex items-center gap-2">
            <button
              onClick={onNewSession}
              className="text-text-tertiary hover:text-text-primary transition-colors"
              title="Nova sessão"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button onClick={onClose} className="text-text-tertiary hover:text-text-primary transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {sessions.length === 0 ? (
            <div className="p-5 text-[10px] font-mono text-text-tertiary text-center">
              Nenhuma sessão ainda
            </div>
          ) : (
            <div className="divide-y divide-border">
              {sessions.map(session => (
                <div
                  key={session.id}
                  className={`
                    px-5 py-3 cursor-pointer transition-colors
                    ${session.id === activeSessionId ? 'bg-bg' : 'hover:bg-bg/50'}
                  `}
                  onClick={() => { onSelect(session.id); onClose(); }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      {editingId === session.id ? (
                        <input
                          autoFocus
                          value={editName}
                          onChange={e => setEditName(e.target.value)}
                          onBlur={commitRename}
                          onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setEditingId(null); }}
                          className="w-full bg-bg border border-border rounded px-1.5 py-0.5 text-[11px] text-text-primary focus:outline-none"
                          onClick={e => e.stopPropagation()}
                        />
                      ) : (
                        <div
                          className="text-xs text-text-primary truncate"
                          onDoubleClick={e => { e.stopPropagation(); startRename(session); }}
                        >
                          {session.name}
                        </div>
                      )}
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] font-mono text-text-tertiary">{formatTimestamp(session.createdAt)}</span>
                        {session.isActive && (
                          <span className="text-[9px] font-mono uppercase tracking-wider text-text-primary bg-border-hover px-1 rounded">Ativa</span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={e => { e.stopPropagation(); onDelete(session.id); }}
                      className="text-text-tertiary hover:text-red-400 transition-colors flex-shrink-0 mt-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="flex items-center gap-3 mt-2">
                    <span className="text-[10px] font-mono text-text-tertiary">{formatDuration(session.totalDuration)}</span>
                    <span className="text-[10px] font-mono text-text-secondary">{formatCost(session.totalCostTicks)}</span>
                    <span className="text-[10px] font-mono text-text-tertiary flex items-center gap-1">
                      <MessageSquare className="w-2.5 h-2.5" />
                      {session.blocks.length}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
