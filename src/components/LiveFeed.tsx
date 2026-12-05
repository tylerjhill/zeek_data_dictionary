import React, { useEffect, useMemo, useRef, useState } from 'react';
import { zeekLogs } from '../data/zeekLogs';
import {
  docUrlFor,
  expandChain,
  formatPulledAt,
  formatZeekTime,
  LiveRecord,
  LiveToken,
  WireSnapshot,
} from '../lib/liveLogs';
import { ArmedPivot } from '../lib/pivots';
import { ExternalLink, Radio, RefreshCw } from 'lucide-react';

interface LiveFeedProps {
  wire: WireSnapshot | null;
  pulling: boolean;
  progress: { done: number; total: number };
  armed: ArmedPivot | null;
  onRefresh: () => void;
  onPivot: (token: LiveToken) => void;
  onSelectLog: (logId: string) => void;
}

function shortValue(value: string): string {
  if (value.length <= 22) return value;
  return `${value.slice(0, 10)}…${value.slice(-4)}`;
}

export const LiveFeed: React.FC<LiveFeedProps> = ({
  wire,
  pulling,
  progress,
  armed,
  onRefresh,
  onPivot,
  onSelectLog,
}) => {
  const [filter, setFilter] = useState<string>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const records = useMemo(() => wire?.records ?? [], [wire]);

  const chain = useMemo(() => {
    if (armed?.kind !== 'value') return null;
    return expandChain(records, armed.key, armed.value);
  }, [armed, records]);

  const pool = chain ?? records;

  const present = useMemo(() => [...new Set(pool.map(record => record.logId))], [pool]);

  const visible = useMemo(() => {
    const activeFilter = filter !== 'all' && present.includes(filter) ? filter : 'all';
    const rows = activeFilter === 'all' ? pool : pool.filter(record => record.logId === activeFilter);
    if (chain) return rows;
    return rows.slice().sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0));
  }, [pool, present, filter, chain]);

  const colorFor = (logId: string) => zeekLogs.find(log => log.id === logId)?.color ?? 'var(--accent)';
  const pivotValue = armed?.kind === 'value' ? `${armed.key}:${armed.value}` : '';
  const hopped = !!chain && armed?.kind === 'value' && chain.some(record =>
    !record.tokens.some(token => token.key === armed.key && token.value.toLowerCase() === armed.value.toLowerCase())
  );

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [pivotValue, filter]);

  return (
    <div className="h-full min-h-0 flex flex-col">
      <div className="p-4 border-b" style={{ borderColor: 'var(--line)' }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className={`nx-pulse-dot ${wire?.source === 'excerpt' ? 'is-warn' : pulling ? '' : wire ? '' : 'is-idle'}`} />
              <div className="nx-kicker">Wire</div>
            </div>
            <h2 className="text-lg font-semibold mt-1">Book of Zeek</h2>
            <p className="text-xs nx-muted mt-1 leading-relaxed">
              {pulling && `Reading docs.zeek.org · ${progress.done}/${progress.total}`}
              {!pulling && wire?.source === 'live' && (
                <>
                  {wire.version ? `Book of Zeek ${wire.version}` : 'docs.zeek.org'}
                  {wire.updated ? ` · updated ${wire.updated}` : ''}
                  {` · pulled ${formatPulledAt(wire.fetchedAt)}`}
                </>
              )}
              {!pulling && wire?.source === 'cache' && `Cached pull · ${formatPulledAt(wire.fetchedAt)}`}
              {!pulling && wire?.source === 'excerpt' && 'Saved excerpt from the Book of Zeek'}
              {!pulling && !wire && 'Waiting for docs.zeek.org'}
            </p>
            {wire?.error && <p className="text-xs mt-1" style={{ color: 'var(--amber)' }}>{wire.error}</p>}
          </div>
          <div className="flex items-center gap-1">
            <a className="nx-icon-btn" href="https://docs.zeek.org/en/current/reference/logs/index.html" target="_blank" rel="noreferrer" aria-label="Open the log reference">
              <ExternalLink className="w-4 h-4" />
            </a>
            <button type="button" className="nx-icon-btn" onClick={onRefresh} aria-label="Pull logs again" disabled={pulling}>
              <RefreshCw className={`w-4 h-4 ${pulling ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
        <div className="flex gap-1.5 mt-3 overflow-auto nx-scroll pb-1">
          <button type="button" className={`nx-chip ${filter === 'all' || !present.includes(filter) ? 'is-on' : ''}`} onClick={() => setFilter('all')}>
            {chain ? 'Pivot' : 'All'} <span className="nx-muted">{pool.length}</span>
          </button>
          {present.map(logId => (
            <button key={logId} type="button" className={`nx-chip ${filter === logId ? 'is-on' : ''}`} onClick={() => setFilter(logId)}>
              <i style={{ background: colorFor(logId) }} />
              {logId}
            </button>
          ))}
        </div>
        {chain && (
          <p className="text-xs mt-2" style={{ color: 'var(--accent-2)' }}>
            {chain.length} record{chain.length === 1 ? '' : 's'} on this pivot
            {hopped ? ', including one hop across uid and file id' : ''}.
          </p>
        )}
      </div>

      <div ref={listRef} className="flex-1 overflow-auto nx-scroll p-3 space-y-2">
        {pulling && records.length === 0 && (
          <>
            <div className="nx-skel" />
            <div className="nx-skel" />
            <div className="nx-skel" />
          </>
        )}
        {!pulling && records.length === 0 && (
          <div className="text-center py-12">
            <Radio className="w-8 h-8 mx-auto mb-3 nx-muted" />
            <p className="text-sm nx-muted">No records yet.</p>
          </div>
        )}
        {visible.map((record: LiveRecord, index) => {
          const time = formatZeekTime(record.ts);
          const open = openId === record.id;
          const tokens = record.tokens.slice(0, 6);
          return (
            <article
              key={record.id}
              className={`nx-row ${chain ? 'is-hit' : ''}`}
              style={{ animationDelay: `${Math.min(index, 12) * 20}ms` }}
            >
              <button type="button" className="w-full text-left" onClick={() => {
                setOpenId(open ? null : record.id);
                onSelectLog(record.logId);
              }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="nx-chip" style={{ pointerEvents: 'none', borderColor: colorFor(record.logId) }}>
                    <i style={{ background: colorFor(record.logId) }} />
                    {record.logId}
                  </span>
                  <span className="nx-mono text-[11px] nx-muted">{time.utc}</span>
                </div>
                <p className="text-sm mt-2 leading-snug">{record.summary}</p>
                {time.ct && <p className="text-[11px] nx-muted mt-1">{time.ct}</p>}
              </button>
              {tokens.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {tokens.map(token => {
                    const on = armed?.kind === 'value' && armed.key === token.key && armed.value.toLowerCase() === token.value.toLowerCase();
                    return (
                      <button
                        key={`${token.key}-${token.value}`}
                        type="button"
                        className={`nx-token ${on ? 'is-on' : ''}`}
                        title={`${token.label} · pivot`}
                        onClick={() => onPivot(token)}
                      >
                        {token.label} {shortValue(token.value)}
                      </button>
                    );
                  })}
                </div>
              )}
              {open && (
                <div className="mt-3 space-y-1">
                  {record.fields.map(field => (
                    <div key={field.name} className="grid grid-cols-[110px_minmax(0,1fr)] gap-2 text-xs">
                      <span className="nx-mono nx-muted truncate">{field.name}</span>
                      <span className="nx-mono break-all">{field.value}</span>
                    </div>
                  ))}
                  <a className="inline-flex items-center gap-1 text-xs mt-2" style={{ color: 'var(--accent)' }} href={docUrlFor(record.logId)} target="_blank" rel="noreferrer">
                    Source page <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
