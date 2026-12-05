import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ZeekField, ZeekLogType } from '../data/zeekLogs';
import { ArmedPivot, fieldFamily, familyMeta } from '../lib/pivots';
import { docUrlFor } from '../lib/liveLogs';
import { CopyButton } from './CopyButton';
import { ExternalLink, Filter, Search, Waypoints } from 'lucide-react';

interface FieldDetailsProps {
  logType: ZeekLogType | null;
  armed: ArmedPivot | null;
  onArm: (pivot: ArmedPivot) => void;
}

const typeColor = (type: string) => {
  const colors: Record<string, string> = {
    time: 'text-sky-400',
    string: 'text-emerald-400',
    addr: 'text-violet-400',
    port: 'text-amber-400',
    count: 'text-orange-400',
    bool: 'text-pink-400',
    interval: 'text-cyan-400',
    enum: 'text-indigo-400',
    vector: 'text-rose-400',
    set: 'text-teal-400',
    record: 'text-fuchsia-400',
    double: 'text-lime-400',
  };
  return colors[type] ?? 'nx-muted';
};

export const FieldDetails: React.FC<FieldDetailsProps> = ({ logType, armed, onArm }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [showOptional, setShowOptional] = useState(true);

  const filtered = useMemo(() => {
    if (!logType) return [];
    const needle = searchTerm.trim().toLowerCase();
    return logType.fields.filter(field => {
      const matches = !needle || field.name.toLowerCase().includes(needle) || field.description.toLowerCase().includes(needle);
      return matches && (showOptional || !field.optional);
    });
  }, [logType, searchTerm, showOptional]);

  if (!logType) {
    return (
      <div className="h-full flex items-center justify-center p-8 text-center">
        <div>
          <div className="nx-kicker mb-2">Fields</div>
          <p className="nx-dim">Select a log to read its columns.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 flex flex-col">
      <div className="p-4 border-b" style={{ borderColor: 'var(--line)' }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="nx-kicker">Fields</div>
            <h2 className="text-lg font-semibold mt-1">{logType.id}.log</h2>
            <p className="text-sm nx-muted mt-1">{logType.description}</p>
          </div>
          <a className="nx-icon-btn" href={docUrlFor(logType.id)} target="_blank" rel="noreferrer" aria-label="Open in the Book of Zeek">
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
        <div className="flex gap-2 mt-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 nx-muted" />
            <input
              value={searchTerm}
              onChange={event => setSearchTerm(event.target.value)}
              placeholder="Filter fields"
              className="nx-input"
              style={{ height: 36 }}
              aria-label="Filter fields"
            />
          </div>
          <button type="button" className={`nx-btn ${showOptional ? 'is-on' : ''}`} onClick={() => setShowOptional(value => !value)}>
            <Filter className="w-3.5 h-3.5" />
            Optional
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto nx-scroll p-3 space-y-2">
        <AnimatePresence mode="popLayout">
          {filtered.map((field: ZeekField) => {
            const family = fieldFamily(logType, field.name);
            const armedHere = !!family && armed?.kind === 'field' && armed.family === family;
            return (
              <motion.article
                layout
                key={field.name}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={`nx-card p-3 ${armedHere ? 'is-armed' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="nx-mono text-sm">{field.name}</code>
                      <span className={`nx-mono text-[11px] ${typeColor(field.type)}`}>{field.type}</span>
                      {field.optional && <span className="text-[10px] nx-muted uppercase tracking-wider">optional</span>}
                    </div>
                    <p className="text-sm nx-dim mt-1.5 leading-relaxed">{field.description}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    {family && (
                      <button
                        type="button"
                        className={`nx-icon-btn ${armedHere ? 'is-on' : ''}`}
                        aria-label={`Pivot on ${field.name}`}
                        title={familyMeta(family).label}
                        onClick={() => onArm({
                          kind: 'field',
                          field: field.name,
                          family,
                          label: familyMeta(family).label,
                        })}
                      >
                        <Waypoints className="w-4 h-4" />
                      </button>
                    )}
                    <CopyButton text={field.name} label={`Copy ${field.name}`} />
                  </div>
                </div>
              </motion.article>
            );
          })}
        </AnimatePresence>
        {filtered.length === 0 && <p className="text-center text-sm nx-muted py-10">No fields match.</p>}
      </div>
      <div className="px-4 py-3 border-t text-xs nx-muted flex justify-between" style={{ borderColor: 'var(--line)' }}>
        <span>{filtered.length} of {logType.fields.length}</span>
        <span>{logType.fields.filter(field => !field.optional).length} required</span>
      </div>
    </div>
  );
};
