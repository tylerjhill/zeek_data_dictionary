import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { zeekLogs } from '../data/zeekLogs';
import { CORE_LOG_IDS } from '../lib/pivots';
import { Search } from 'lucide-react';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onSelectLog: (id: string) => void;
  onSelectField: (logId: string, field: string) => void;
  onShowCore: () => void;
  onShowAll: () => void;
  onClearPivot: () => void;
  pivotArmed: boolean;
}

interface Item {
  id: string;
  title: string;
  hint: string;
  run: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onSelectLog,
  onSelectField,
  onShowCore,
  onShowAll,
  onClearPivot,
  pivotArmed,
}) => {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setCursor(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const needle = query.trim().toLowerCase();
    const actions: Item[] = [
      { id: 'core', title: 'Show the core graph', hint: 'conn, dns, http, ssl, files…', run: onShowCore },
      { id: 'all', title: 'Light every log', hint: `${zeekLogs.length} logs`, run: onShowAll },
    ];
    if (pivotArmed) actions.push({ id: 'clear', title: 'Clear the pivot', hint: 'Release the graph', run: onClearPivot });

    if (!needle) {
      const logs = CORE_LOG_IDS.map(id => zeekLogs.find(log => log.id === id)).filter(Boolean);
      return [
        ...logs.map(log => ({
          id: `log-${log!.id}`,
          title: `${log!.id}.log`,
          hint: log!.name,
          run: () => onSelectLog(log!.id),
        })),
        ...actions,
      ];
    }

    const logs = zeekLogs.filter(log =>
      log.id.includes(needle) ||
      log.name.toLowerCase().includes(needle) ||
      log.description.toLowerCase().includes(needle)
    ).slice(0, 8);

    const fields: Item[] = [];
    for (const log of zeekLogs) {
      for (const field of log.fields) {
        if (fields.length >= 6) break;
        if (!field.name.toLowerCase().includes(needle) && !field.description.toLowerCase().includes(needle)) continue;
        fields.push({
          id: `field-${log.id}-${field.name}`,
          title: field.name,
          hint: `${log.id}.log · ${field.type}`,
          run: () => onSelectField(log.id, field.name),
        });
      }
    }

    return [
      ...logs.map(log => ({
        id: `log-${log.id}`,
        title: `${log.id}.log`,
        hint: log.description,
        run: () => onSelectLog(log.id),
      })),
      ...fields,
      ...actions.filter(action => action.title.toLowerCase().includes(needle)),
    ];
  }, [query, onSelectLog, onSelectField, onShowCore, onShowAll, onClearPivot, pivotArmed]);

  useEffect(() => setCursor(0), [query, open]);

  useEffect(() => {
    itemRefs.current[cursor]?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
          style={{ background: 'color-mix(in oklab, #000 55%, transparent)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={onClose}
        >
          <motion.div
            role="dialog"
            aria-label="Command palette"
            className="nx-card w-full max-w-xl overflow-hidden"
            style={{ boxShadow: 'var(--shadow)' }}
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="relative border-b" style={{ borderColor: 'var(--line)' }}>
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 nx-muted" />
              <input
                ref={inputRef}
                value={query}
                onChange={event => setQuery(event.target.value)}
                placeholder="Jump to a log, field, or action"
                className="w-full bg-transparent py-4 pl-11 pr-4 outline-none"
                onKeyDown={event => {
                  if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    setCursor(index => (index + 1) % Math.max(items.length, 1));
                  } else if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    setCursor(index => (index - 1 + items.length) % Math.max(items.length, 1));
                  } else if (event.key === 'Enter' && items[cursor]) {
                    event.preventDefault();
                    items[cursor].run();
                    onClose();
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    onClose();
                  }
                }}
              />
            </div>
            <div className="max-h-80 overflow-auto nx-scroll p-2">
              {items.length === 0 && <div className="px-3 py-8 text-center text-sm nx-muted">Nothing matches.</div>}
              {items.map((item, index) => (
                <button
                  key={item.id}
                  ref={node => { itemRefs.current[index] = node; }}
                  type="button"
                  className="w-full text-left rounded-xl px-3 py-2.5 flex items-center justify-between gap-3"
                  style={{ background: index === cursor ? 'var(--bg-4)' : 'transparent' }}
                  onMouseEnter={() => setCursor(index)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                >
                  <span className="nx-mono text-sm">{item.title}</span>
                  <span className="text-xs nx-muted truncate">{item.hint}</span>
                </button>
              ))}
            </div>
            <div className="flex gap-3 px-4 py-2 text-[11px] nx-muted border-t" style={{ borderColor: 'var(--line)' }}>
              <span><kbd className="nx-kbd">↑↓</kbd> move</span>
              <span><kbd className="nx-kbd">enter</kbd> open</span>
              <span><kbd className="nx-kbd">esc</kbd> close</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
