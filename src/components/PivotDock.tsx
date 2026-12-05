import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArmedPivot } from '../lib/pivots';
import { CopyButton } from './CopyButton';
import { Pause, Play, X } from 'lucide-react';

export interface DockStep {
  id: string;
  color: string;
  count?: number;
}

interface PivotDockProps {
  armed: ArmedPivot | null;
  steps: DockStep[];
  activeId: string | null;
  playing: boolean;
  query: string;
  onTogglePlay: () => void;
  onClear: () => void;
  onPick: (id: string) => void;
}

export const PivotDock: React.FC<PivotDockProps> = ({
  armed,
  steps,
  activeId,
  playing,
  query,
  onTogglePlay,
  onClear,
  onPick,
}) => {
  return (
    <AnimatePresence>
      {armed && (
        <motion.div
          className="nx-dock"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="nx-kicker">Pivot armed</div>
              <div className="mt-1 flex items-baseline gap-2 min-w-0">
                <span className="font-semibold">{armed.label}</span>
                {armed.kind === 'value' && (
                  <code className="nx-mono text-xs truncate" style={{ color: 'var(--accent-2)' }}>{armed.value}</code>
                )}
                {armed.kind === 'field' && (
                  <code className="nx-mono text-xs nx-muted">{armed.field}</code>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              {steps.length > 1 && (
                <button type="button" className="nx-icon-btn" onClick={onTogglePlay} aria-label={playing ? 'Pause the walk' : 'Walk the pivot'}>
                  {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
              )}
              <CopyButton text={query} label="Copy pivot query" />
              <button type="button" className="nx-icon-btn" onClick={onClear} aria-label="Clear pivot">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex gap-1.5 mt-3 overflow-auto nx-scroll pb-1">
            {steps.map(step => (
              <button
                key={step.id}
                type="button"
                className={`nx-step ${activeId === step.id ? 'is-on' : ''}`}
                onClick={() => onPick(step.id)}
              >
                {activeId === step.id && (
                  <motion.span layoutId="walk-bead" className="nx-walk-bar" />
                )}
                <i className="w-2 h-2 rounded-full" style={{ background: step.color }} />
                {step.id}
                {typeof step.count === 'number' && <span className="nx-muted">{step.count}</span>}
              </button>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
