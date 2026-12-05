import { useCallback, useEffect, useState } from 'react';
import {
  excerptWire,
  pullZeekWire,
  readWireCache,
  WireSnapshot,
  writeWireCache,
} from './liveLogs';

export function useZeekWire() {
  const [refreshTick, setRefreshTick] = useState(0);
  const [wire, setWire] = useState<WireSnapshot | null>(() => readWireCache());
  const [stream, setStream] = useState<WireSnapshot | null>(null);
  const [pulling, setPulling] = useState(true);
  const [progress, setProgress] = useState({ done: 0, total: 24 });

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setPulling(true);
    setStream(null);
    setProgress({ done: 0, total: 24 });

    pullZeekWire({
      signal: controller.signal,
      onUpdate: update => {
        if (cancelled || update.records.length === 0) {
          if (!cancelled) setProgress({ done: update.done, total: update.total });
          return;
        }
        setProgress({ done: update.done, total: update.total });
        setStream({
          source: 'live',
          version: update.version,
          updated: update.updated,
          fetchedAt: Date.now(),
          records: update.records,
          pagesOk: update.pagesOk,
          pagesTotal: update.total,
        });
      },
    }).then(result => {
      if (cancelled) return;
      if (result.records.length > 0) {
        const snapshot: WireSnapshot = {
          source: 'live',
          version: result.version,
          updated: result.updated,
          fetchedAt: Date.now(),
          records: result.records,
          pagesOk: result.pagesOk,
          pagesTotal: result.pagesTotal,
        };
        setWire(snapshot);
        setStream(null);
        writeWireCache(snapshot);
      } else {
        setStream(null);
        setWire(current => current && current.records.length > 0
          ? { ...current, error: 'Refresh failed. Showing the last pull.' }
          : excerptWire());
      }
    }).catch(() => {
      if (cancelled) return;
      setStream(null);
      setWire(current => current && current.records.length > 0
        ? { ...current, error: 'Refresh failed. Showing the last pull.' }
        : excerptWire());
    }).finally(() => {
      if (!cancelled) setPulling(false);
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [refreshTick]);

  const refresh = useCallback(() => setRefreshTick(tick => tick + 1), []);
  const visible = stream && stream.records.length > 0 ? stream : wire;

  return { wire: visible, pulling, progress, refresh };
}
