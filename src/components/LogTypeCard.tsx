import React from 'react';
import { ZeekLogType } from '../data/zeekLogs';

interface LogTypeCardProps {
  logType: ZeekLogType;
  isActive: boolean;
  onToggle: (id: string) => void;
  isSelected: boolean;
  onSelect: (id: string) => void;
  fieldHit?: string;
  delay?: number;
}

export const LogTypeCard: React.FC<LogTypeCardProps> = ({
  logType,
  isActive,
  onToggle,
  isSelected,
  onSelect,
  fieldHit,
  delay = 0,
}) => {
  return (
    <div
      role="button"
      tabIndex={0}
      className={`nx-log ${isSelected ? 'is-selected' : ''} ${isActive ? '' : 'is-off'}`}
      style={{ ['--log' as string]: logType.color, animationDelay: `${Math.min(delay, 10) * 24}ms` }}
      onClick={() => {
        onSelect(logType.id);
        if (!isActive) onToggle(logType.id);
      }}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(logType.id);
          if (!isActive) onToggle(logType.id);
        }
      }}
    >
      <span className="w-2.5 h-2.5 rounded-full" style={{ background: logType.color, boxShadow: `0 0 10px ${logType.color}` }} />
      <span className="min-w-0">
        <span className="nx-log-name">{logType.id}.log</span>
        <p>{logType.description}</p>
        {fieldHit && (
          <span className="nx-token mt-1.5" style={{ pointerEvents: 'none' }}>
            {fieldHit}
          </span>
        )}
      </span>
      <button
        type="button"
        className={`nx-switch ${isActive ? 'is-on' : ''}`}
        aria-label={isActive ? `Hide ${logType.id}.log on the graph` : `Show ${logType.id}.log on the graph`}
        aria-pressed={isActive}
        onClick={event => {
          event.stopPropagation();
          onToggle(logType.id);
        }}
      >
        <i />
      </button>
    </div>
  );
};
