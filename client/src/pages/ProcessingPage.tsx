import { ArrowLeft, CheckCircle2, Loader2, AlertTriangle, XCircle, Circle, Ban, FileCheck2, Radio } from 'lucide-react';
import { useJobProgress } from '../hooks/useJobProgress';
import { api } from '../services/api';
import { stageLabel } from '../utils/format';
import { JobStatusBadge } from '../components/StatusBadge';

interface ProcessingPageProps {
  jobId: string;
  onBack: () => void;
  onViewReport: (jobId: string) => void;
}

export function ProcessingPage({ jobId, onBack, onViewReport }: ProcessingPageProps) {
  const { job, error, connected } = useJobProgress(jobId);

  const isRunning = job && (job.status === 'running' || job.status === 'queued');
  const hasReport = job && Boolean(job.reportId);

  const handleCancel = async () => {
    try {
      await api.cancelJob(jobId);
    } catch {
      // handled via SSE update
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl bg-surface-900/80 border border-white/[0.08] text-slate-300 hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-white tracking-tight">Pipeline Execution</h1>
              {job && <JobStatusBadge status={job.status} />}
              {connected && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                  <Radio className="h-3 w-3 animate-pulse" />
                  Live SSE
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              {job?.video.originalFilename ?? jobId}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isRunning && (
            <button
              onClick={handleCancel}
              className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-medium flex items-center gap-1.5 transition"
            >
              <Ban className="h-3.5 w-3.5" />
              Cancel Job
            </button>
          )}
          {hasReport && (
            <button
              onClick={() => onViewReport(jobId)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-brand-500 to-indigo-500 hover:from-brand-400 hover:to-indigo-400 text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-brand-500/25 transition"
            >
              <FileCheck2 className="h-4 w-4" />
              Open QC Report
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      {job && (
        <>
          {/* Progress Bar */}
          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">
                Active Stage: <span className="text-indigo-300">{stageLabel(job.currentStage)}</span>
              </span>
              <span className="font-mono text-sm font-bold text-white tabular-nums">
                {job.progressPct}%
              </span>
            </div>
            <div className="h-3 rounded-full bg-surface-950 overflow-hidden border border-white/[0.08]">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  job.status === 'failed'
                    ? 'bg-rose-500'
                    : job.status === 'cancelled'
                    ? 'bg-slate-500'
                    : job.progressPct < 100
                    ? 'bg-gradient-to-r from-brand-500 via-teal-400 to-brand-500 progress-shimmer'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-400'
                }`}
                style={{ width: `${job.progressPct}%` }}
              />
            </div>
            {job.error && (
              <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
                <strong>Error:</strong> {job.error}
              </div>
            )}
          </div>

          {/* Connected Vertical Stepper */}
          <div className="glass-panel rounded-2xl divide-y divide-white/[0.05] overflow-hidden">
            {job.stages.map((st, idx) => {
              const Icon =
                st.status === 'completed'
                  ? CheckCircle2
                  : st.status === 'in_progress'
                  ? Loader2
                  : st.status === 'warning'
                  ? AlertTriangle
                  : st.status === 'failed'
                  ? XCircle
                  : Circle;

              const badgeBg =
                st.status === 'completed'
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : st.status === 'in_progress'
                  ? 'bg-brand-500/20 border-brand-500/40 text-indigo-300'
                  : st.status === 'warning'
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                  : st.status === 'failed'
                  ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                  : 'bg-white/[0.04] border-white/[0.08] text-slate-500';

              return (
                <div
                  key={st.stage}
                  className={`px-5 py-3.5 flex items-center gap-4 transition ${
                    st.status === 'in_progress' ? 'bg-brand-500/[0.06]' : ''
                  }`}
                >
                  <div className={`h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 ${badgeBg}`}>
                    <Icon className={`h-4 w-4 ${st.status === 'in_progress' ? 'animate-spin' : ''}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">
                        <span className="font-mono text-slate-500 mr-2">{String(idx + 1).padStart(2, '0')}</span>
                        {stageLabel(st.stage)}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider font-mono text-slate-500">
                        {st.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">{st.message}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Event Logs */}
          <div className="rounded-2xl bg-surface-950/90 border border-white/[0.08] p-4 shadow-inner">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-2.5 flex items-center justify-between">
              <span>Pipeline Event Console</span>
              <span className="font-mono text-slate-600">{job.logs.length} event(s)</span>
            </div>
            <div className="font-mono text-[11px] space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {job.logs.map((l, i) => (
                <div key={i} className="flex gap-2.5 leading-relaxed">
                  <span className="text-slate-600 shrink-0 tabular-nums">
                    {new Date(l.timestamp).toLocaleTimeString()}
                  </span>
                  <span
                    className={`shrink-0 uppercase font-semibold ${
                      l.level === 'error'
                        ? 'text-rose-400'
                        : l.level === 'warn'
                        ? 'text-amber-400'
                        : 'text-teal-400'
                    }`}
                  >
                    [{l.stage}]
                  </span>
                  <span className="text-slate-300">{l.message}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
