import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { categories, zeekLogs } from './data/zeekLogs';
import { GraphVisualization } from './components/GraphVisualization';
import { LogTypeCard } from './components/LogTypeCard';
import { FieldDetails } from './components/FieldDetails';
import { PivotPanel } from './components/PivotPanel';
import { CorrelationExamples } from './components/CorrelationExamples';
import { CategoryFilter } from './components/CategoryFilter';
import { SearchBar } from './components/SearchBar';
import { CommandPalette } from './components/CommandPalette';
import { LiveFeed } from './components/LiveFeed';
import { PivotDock } from './components/PivotDock';
import {
  ArmedPivot,
  CORE_LOG_IDS,
  familyMeta,
  fieldFamily,
  logsInFamily,
  orderLogIds,
  pivotQuery,
  PivotKey,
} from './lib/pivots';
import { expandChain, LiveToken } from './lib/liveLogs';
import { useTheme } from './lib/useTheme';
import { useZeekWire } from './lib/useZeekWire';
import { ExternalLink, FileText, Github, Lightbulb, Menu, Moon, Radio, Search, Sun, Waypoints, X } from 'lucide-react';

type InspectorTab = 'fields' | 'pivots' | 'hunt' | 'wire';
type Pane = 'logs' | 'graph' | 'inspect';

function useCompact() {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 1180px)');
    const apply = () => setCompact(query.matches);
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);
  return compact;
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

export default function App() {
  const { theme, toggle } = useTheme();
  const compact = useCompact();
  const now = useClock();
  const { wire, pulling, progress, refresh } = useZeekWire();
  const searchRef = useRef<HTMLInputElement>(null);

  const [activeNodes, setActiveNodes] = useState<Set<string>>(() => new Set(CORE_LOG_IDS));
  const [selectedNode, setSelectedNode] = useState<string | null>('conn');
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(() => new Set(categories.map(category => category.id)));
  const [searchQuery, setSearchQuery] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [tab, setTab] = useState<InspectorTab>('fields');
  const [pane, setPane] = useState<Pane>('graph');
  const [armed, setArmed] = useState<ArmedPivot | null>(null);
  const [playing, setPlaying] = useState(false);
  const [walkIndex, setWalkIndex] = useState(0);

  const graphData = useMemo(
    () => zeekLogs.filter(log => selectedCategories.has(log.category)),
    [selectedCategories],
  );

  const filteredLogs = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return zeekLogs.filter(log => {
      if (!selectedCategories.has(log.category)) return false;
      if (!needle) return true;
      return log.id.includes(needle)
        || log.name.toLowerCase().includes(needle)
        || log.description.toLowerCase().includes(needle)
        || log.fields.some(field => field.name.toLowerCase().includes(needle) || field.description.toLowerCase().includes(needle));
    });
  }, [searchQuery, selectedCategories]);

  const selectedLog = selectedNode ? zeekLogs.find(log => log.id === selectedNode) ?? null : null;

  const steps = useMemo(() => {
    if (!armed) return [];
    if (armed.kind === 'field') {
      if (armed.family === 'time') return [];
      return orderLogIds(logsInFamily(zeekLogs, armed.family)).map(id => ({
        id,
        color: zeekLogs.find(log => log.id === id)?.color ?? '#8ea497',
      }));
    }
    const chain = expandChain(wire?.records ?? [], armed.key, armed.value);
    const counts = new Map<string, number>();
    chain.forEach(record => counts.set(record.logId, (counts.get(record.logId) ?? 0) + 1));
    return orderLogIds(counts.keys()).map(id => ({
      id,
      color: zeekLogs.find(log => log.id === id)?.color ?? '#8ea497',
      count: counts.get(id),
    }));
  }, [armed, wire]);

  const focusIds = useMemo(() => {
    if (armed?.kind === 'field') {
      if (armed.family === 'time') return null;
      return new Set(logsInFamily(zeekLogs, armed.family));
    }
    if (armed?.kind === 'value') {
      const chain = expandChain(wire?.records ?? [], armed.key, armed.value);
      const ids = new Set(chain.map(record => record.logId));
      if (ids.size > 0) return ids;
      return new Set(logsInFamily(zeekLogs, armed.key));
    }
    const needle = searchQuery.trim().toLowerCase();
    if (needle.length < 2) return null;
    const hits = zeekLogs.filter(log =>
      log.id.includes(needle)
      || log.name.toLowerCase().includes(needle)
      || log.fields.some(field => field.name.toLowerCase().includes(needle))
    );
    if (hits.length === 0 || hits.length === zeekLogs.length) return null;
    return new Set(hits.map(log => log.id));
  }, [armed, wire, searchQuery]);

  const linkLabel = !armed || (armed.kind === 'field' && armed.family === 'time')
    ? null
    : armed.kind === 'field' ? armed.field : armed.key;

  const queryText = useMemo(() => {
    if (!armed) return '';
    const family: PivotKey = armed.kind === 'field' ? armed.family : armed.key;
    const ids = steps.length ? steps.map(step => step.id) : [selectedNode ?? 'conn'];
    return pivotQuery(zeekLogs, family, ids, armed.kind === 'value' ? armed.value : undefined);
  }, [armed, steps, selectedNode]);

  useEffect(() => {
    if (!playing || steps.length < 2) return;
    const id = window.setInterval(() => {
      setWalkIndex(index => (index + 1) % steps.length);
    }, 1300);
    return () => window.clearInterval(id);
  }, [playing, steps.length]);

  useEffect(() => {
    if (!playing) return;
    const step = steps[walkIndex];
    if (step) setSelectedNode(step.id);
  }, [playing, walkIndex, steps]);

  useEffect(() => {
    if (!steps.length) return;
    setActiveNodes(previous => {
      let changed = false;
      const next = new Set(previous);
      steps.forEach(step => {
        if (!next.has(step.id)) {
          next.add(step.id);
          changed = true;
        }
      });
      return changed ? next : previous;
    });
  }, [steps]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (event.key === 'Escape') {
        if (paletteOpen) {
          setPaletteOpen(false);
          return;
        }
        if (!typing && armed) setArmed(null);
        return;
      }
      if (typing || paletteOpen) return;
      if (event.key === '/') {
        event.preventDefault();
        if (compact) setPane('logs');
        searchRef.current?.focus();
      } else if (event.key === '1') setTab('fields');
      else if (event.key === '2') setTab('pivots');
      else if (event.key === '3') setTab('hunt');
      else if (event.key === '4') setTab('wire');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [armed, compact, paletteOpen]);

  const arm = (pivot: ArmedPivot | null) => {
    setArmed(pivot);
    setPlaying(false);
    setWalkIndex(0);
  };

  const selectLog = (id: string, inspect = false) => {
    setSelectedNode(id);
    setPlaying(false);
    setActiveNodes(previous => (previous.has(id) ? previous : new Set(previous).add(id)));
    if (inspect && compact) setPane('inspect');
  };

  const toggleNode = (id: string) => {
    setActiveNodes(previous => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleCategory = (categoryId: string) => {
    setSelectedCategories(previous => {
      const next = new Set(previous);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      return next;
    });
  };

  const armField = (logId: string, fieldName: string) => {
    const log = zeekLogs.find(item => item.id === logId);
    if (!log) return;
    const family = fieldFamily(log, fieldName);
    selectLog(logId, true);
    setTab('pivots');
    if (!family) return;
    arm({ kind: 'field', field: fieldName, family, label: familyMeta(family).label });
  };

  const armToken = (token: LiveToken) => {
    arm({
      kind: 'value',
      key: token.key,
      value: token.value,
      label: familyMeta(token.key).label,
    });
    setTab('wire');
  };

  const utc = now.toLocaleTimeString('en-GB', { timeZone: 'UTC', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const ct = now.toLocaleTimeString('en-US', { timeZone: 'America/Chicago', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const tabs: { id: InspectorTab; label: string; icon: React.ReactNode }[] = [
    { id: 'fields', label: 'Fields', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'pivots', label: 'Pivots', icon: <Waypoints className="w-3.5 h-3.5" /> },
    { id: 'hunt', label: 'Hunt', icon: <Lightbulb className="w-3.5 h-3.5" /> },
    { id: 'wire', label: 'Wire', icon: <Radio className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="nx-app">
      <header className="nx-header">
        <div className="nx-brand">
          {compact && (
            <button type="button" className="nx-icon-btn" aria-label="Open sections" onClick={() => setPane(pane === 'logs' ? 'graph' : 'logs')}>
              {pane === 'logs' ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          )}
          <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
            <rect x="1.5" y="1.5" width="25" height="25" rx="8" fill="var(--accent-dim)" stroke="var(--accent)" />
            <circle cx="14" cy="14" r="3.2" fill="var(--accent)" />
            <circle cx="14" cy="14" r="7.2" fill="none" stroke="var(--accent)" strokeOpacity="0.75" />
          </svg>
          <div className="min-w-0">
            <h1>ZEEK DICTIONARY</h1>
            <p>Pivot the logs. Pull the book.</p>
          </div>
        </div>

        <div className="nx-header-actions">
          <div className="nx-clock" aria-label="Current time">
            <span><b>{utc}</b> UTC</span>
            <span><b>{ct}</b> CT</span>
          </div>
          <button type="button" className={`nx-btn ${wire?.source === 'live' && !pulling ? 'is-on' : ''}`} onClick={() => { setTab('wire'); if (compact) setPane('inspect'); }}>
            <span className={`nx-pulse-dot ${wire?.source === 'excerpt' ? 'is-warn' : ''}`} />
            <span className="hidden sm:inline">{pulling ? 'Syncing' : wire?.version ? `Zeek ${wire.version}` : 'Wire'}</span>
          </button>
          <button type="button" className="nx-btn" onClick={() => setPaletteOpen(true)}>
            <Search className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Jump</span>
            <kbd className="nx-kbd hidden md:inline">⌘K</kbd>
          </button>
          <a className="nx-icon-btn" href="https://docs.zeek.org/en/current/reference/logs/index.html" target="_blank" rel="noreferrer" aria-label="Book of Zeek logs">
            <ExternalLink className="w-4 h-4" />
          </a>
          <a className="nx-icon-btn" href="https://github.com/tylerjhill/zeek_data_dictionary" target="_blank" rel="noreferrer" aria-label="GitHub repository">
            <Github className="w-4 h-4" />
          </a>
          <button type="button" className="nx-icon-btn" onClick={toggle} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <div className={`nx-body ${compact ? `is-${pane}` : ''}`}>
        <aside className="nx-side">
          <div className="p-3 border-b space-y-3" style={{ borderColor: 'var(--line)' }}>
            <SearchBar onSearch={setSearchQuery} inputRef={searchRef} />
            <CategoryFilter selectedCategories={selectedCategories} onCategoryToggle={toggleCategory} />
          </div>
          <div className="px-3 pt-3 flex items-center justify-between">
            <span className="nx-kicker">{filteredLogs.length} logs</span>
            <span className="text-[11px] nx-muted">{activeNodes.size} on graph</span>
          </div>
          <div className="flex-1 overflow-auto nx-scroll px-2 pb-4">
            {categories.map(category => {
              const logs = filteredLogs.filter(log => log.category === category.id);
              if (logs.length === 0) return null;
              return (
                <section key={category.id} className="mt-3">
                  <h2 className="px-2 mb-1 text-[11px] font-semibold tracking-wide" style={{ color: category.color }}>
                    {category.name}
                  </h2>
                  {logs.map((log, index) => {
                    const needle = searchQuery.trim().toLowerCase();
                    const named = !needle || log.id.includes(needle) || log.name.toLowerCase().includes(needle) || log.description.toLowerCase().includes(needle);
                    const fieldHit = named ? undefined : log.fields.find(field => field.name.toLowerCase().includes(needle) || field.description.toLowerCase().includes(needle))?.name;
                    return (
                      <LogTypeCard
                        key={log.id}
                        logType={log}
                        isActive={activeNodes.has(log.id)}
                        isSelected={selectedNode === log.id}
                        onToggle={toggleNode}
                        onSelect={id => selectLog(id, true)}
                        fieldHit={fieldHit}
                        delay={index}
                      />
                    );
                  })}
                </section>
              );
            })}
            {filteredLogs.length === 0 && <p className="text-center text-sm nx-muted py-12">No logs match.</p>}
          </div>
        </aside>

        <div className="nx-stage-wrap">
          <GraphVisualization
            data={graphData}
            activeNodes={activeNodes}
            selectedNode={selectedNode}
            focusIds={focusIds}
            linkLabel={linkLabel}
            onNodeClick={id => {
              setSelectedNode(id);
              setPlaying(false);
            }}
            onIsolate={id => {
              const log = zeekLogs.find(item => item.id === id);
              if (!log) return;
              const neighborhood = [id, ...log.relatedLogs.filter(related => zeekLogs.some(item => item.id === related))];
              setActiveNodes(new Set(neighborhood));
              setSelectedNode(id);
              setPlaying(false);
            }}
            onShowCore={() => setActiveNodes(new Set(CORE_LOG_IDS))}
            onShowAll={() => setActiveNodes(new Set(zeekLogs.map(log => log.id)))}
            onShowNone={() => setActiveNodes(new Set())}
          />
          <PivotDock
            armed={armed}
            steps={steps}
            activeId={selectedNode}
            playing={playing}
            query={queryText}
            onTogglePlay={() => {
              setPlaying(value => !value);
              if (!playing && steps[walkIndex]) setSelectedNode(steps[walkIndex].id);
            }}
            onClear={() => arm(null)}
            onPick={id => {
              setPlaying(false);
              setSelectedNode(id);
              setWalkIndex(Math.max(0, steps.findIndex(step => step.id === id)));
            }}
          />
        </div>

        <aside className="nx-inspector">
          <div className="nx-tabs">
            {tabs.map(item => (
              <button
                key={item.id}
                type="button"
                className={`nx-tab ${tab === item.id ? 'is-on' : ''}`}
                onClick={() => setTab(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
                {tab === item.id && <motion.span layoutId="inspector-tab" className="nx-tab-bar" />}
              </button>
            ))}
          </div>
          <div className="flex-1 min-h-0 overflow-hidden">
            {tab === 'fields' && <FieldDetails logType={selectedLog} armed={armed} onArm={arm} />}
            {tab === 'pivots' && (
              <PivotPanel
                logType={selectedLog}
                allLogTypes={zeekLogs}
                armed={armed}
                onArm={arm}
                onLogTypeSelect={id => selectLog(id, true)}
                onWalk={() => {
                  setPlaying(true);
                  setWalkIndex(0);
                }}
              />
            )}
            {tab === 'hunt' && (
              <CorrelationExamples
                logType={selectedLog}
                allLogTypes={zeekLogs}
                onArmUid={() => {
                  const log = selectedLog;
                  if (!log || !log.fields.some(field => field.name === 'uid')) return;
                  arm({ kind: 'field', field: 'uid', family: 'uid', label: familyMeta('uid').label });
                  setTab('pivots');
                }}
              />
            )}
            {tab === 'wire' && (
              <LiveFeed
                wire={wire}
                pulling={pulling}
                progress={progress}
                armed={armed}
                onRefresh={refresh}
                onPivot={armToken}
                onSelectLog={id => selectLog(id, false)}
              />
            )}
          </div>
        </aside>
      </div>

      {compact && (
        <nav className="nx-bottom">
          <button type="button" className={pane === 'logs' ? 'is-on' : ''} onClick={() => setPane('logs')}>Logs</button>
          <button type="button" className={pane === 'graph' ? 'is-on' : ''} onClick={() => setPane('graph')}>Graph</button>
          <button type="button" className={pane === 'inspect' ? 'is-on' : ''} onClick={() => setPane('inspect')}>Detail</button>
        </nav>
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onSelectLog={id => selectLog(id, true)}
        onSelectField={armField}
        onShowCore={() => setActiveNodes(new Set(CORE_LOG_IDS))}
        onShowAll={() => setActiveNodes(new Set(zeekLogs.map(log => log.id)))}
        onClearPivot={() => arm(null)}
        pivotArmed={!!armed}
      />
    </div>
  );
}
