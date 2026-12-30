import { useEffect, useState } from 'react';
import type { AnalysisJob } from '../types';
import { api } from '../services/api';

/**
 * Subscribes to real backend SSE progress updates with automatic fallback to polling.
 */
export function useJobProgress(jobId: string | null) {
  const [job, setJob] = useState<AnalysisJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!jobId) return;
    let active = true;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let es: EventSource | undefined;

    const isTerminal = (j: AnalysisJob) =>
      ['completed', 'completed_with_warnings', 'failed', 'cancelled'].includes(j.status);

    // Initial fetch
    api
      .getJob(jobId)
      .then((initial) => {
        if (!active) return;
        setJob(initial);
        if (isTerminal(initial)) return;

        // Open real SSE stream
        es = new EventSource(`/api/jobs/${jobId}/events`);
        es.onopen = () => {
          if (active) setConnected(true);
        };
        es.onmessage = (evt) => {
          if (!active) return;
          try {
            const parsed = JSON.parse(evt.data) as AnalysisJob;
            setJob(parsed);
            if (isTerminal(parsed)) {
              es?.close();
              setConnected(false);
            }
          } catch {
            // ignore malformed frame
          }
        };
        es.onerror = () => {
          if (!active) return;
          setConnected(false);
          es?.close();
          // Fallback to polling if SSE disconnects
          if (!pollTimer) {
            pollTimer = setInterval(async () => {
              try {
                const refreshed = await api.getJob(jobId);
                if (!active) return;
                setJob(refreshed);
                if (isTerminal(refreshed) && pollTimer) {
                  clearInterval(pollTimer);
                  pollTimer = undefined;
                }
              } catch (pollErr) {
                if (active) setError(pollErr instanceof Error ? pollErr.message : 'Polling failed');
              }
            }, 2000);
          }
        };
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load job');
      });

    return () => {
      active = false;
      es?.close();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [jobId]);

  return { job, error, connected, setJob };
}
