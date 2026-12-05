import React from 'react';
import { motion } from 'framer-motion';
import { ZeekLogType } from '../data/zeekLogs';
import { ArmedPivot, familyMeta, pivotQuery, schemaPivots } from '../lib/pivots';
import { CopyButton } from './CopyButton';
import { Play, Waypoints } from 'lucide-react';

interface PivotPanelProps {
  logType: ZeekLogType | null;
  allLogTypes: ZeekLogType[];
  armed: ArmedPivot | null;
  onArm: (pivot: ArmedPivot) => void;
  onLogTypeSelect: (logId: string) => void;
  onWalk: (logIds: string[]) => void;
}

export const PivotPanel: React.FC<PivotPanelProps> = ({
  logType,
  allLogTypes,
  armed,
  onArm,
  onLogTypeSelect,
  onWalk,
}) => {
  if (!logType) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center">
        <div>
          <div className="nx-kicker mb-2">Pivots</div>
          <p className="nx-dim">Select a log, then arm a join key.</p>
        </div>
      </div>
    );
  }

  const pivots = schemaPivots(logType, allLogTypes);

  return (
    <div className="h-full min-h-0 flex flex-col">
      <div className="p-4 border-b" style={{ borderColor: 'var(--line)' }}>
        <div className="nx-kicker">Pivots</div>
        <h2 className="text-lg font-semibold mt-1">{logType.id}.log</h2>
        <p className="text-sm nx-muted mt-1">
          Arm a key to light every log that can carry it, then walk the path.
        </p>
      </div>
      <div className="flex-1 overflow-auto nx-scroll p-3 space-y-3">
        {pivots.map((pivot, index) => {
          const isArmed = armed?.kind === 'field' && armed.family === pivot.family;
          const ids = [logType.id, ...pivot.targets.map(target => target.id)];
          const query = pivotQuery(allLogTypes, pivot.family, ids.slice(0, 5));
          return (
            <motion.article
              key={pivot.family}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03 }}
              className={`nx-card p-3 ${isArmed ? 'is-armed' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <button type="button" className="text-left min-w-0" onClick={() => onArm({
                  kind: 'field',
                  field: pivot.field,
                  family: pivot.family,
                  label: pivot.label,
                })}>
                  <div className="flex items-center gap-2">
                    <Waypoints className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                    <span className="font-semibold">{pivot.label}</span>
                  </div>
                  <code className="nx-mono text-xs nx-muted">{pivot.field}</code>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="nx-icon-btn"
                    aria-label={`Walk ${pivot.label}`}
                    onClick={() => {
                      onArm({ kind: 'field', field: pivot.field, family: pivot.family, label: pivot.label });
                      onWalk(ids);
                    }}
                  >
                    <Play className="w-4 h-4" />
                  </button>
                  <CopyButton text={query} label="Copy zeek-cut pivot" />
                </div>
              </div>
              <p className="text-sm nx-dim mt-2 leading-relaxed">{pivot.detail}</p>
              <div className="flex flex-wrap gap-1.5 mt-3">
                {pivot.targets.slice(0, 10).map(target => (
                  <button
                    key={target.id}
                    type="button"
                    className="nx-chip"
                    onClick={() => {
                      onArm({ kind: 'field', field: pivot.field, family: pivot.family, label: pivot.label });
                      onLogTypeSelect(target.id);
                    }}
                  >
                    <i style={{ background: target.color }} />
                    {target.id}
                  </button>
                ))}
                {pivot.targets.length > 10 && <span className="text-xs nx-muted self-center">+{pivot.targets.length - 10}</span>}
              </div>
              {isArmed && <pre className="nx-code mt-3">{query}</pre>}
              <div className="mt-2 text-[11px] nx-faint nx-muted">
                {familyMeta(pivot.family).label} · {pivot.targets.length} other logs
              </div>
            </motion.article>
          );
        })}
      </div>
    </div>
  );
};
