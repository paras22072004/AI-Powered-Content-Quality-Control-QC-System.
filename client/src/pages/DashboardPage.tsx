import {
  PlusCircle,
  FileVideo,
  Trash2,
  ArrowRight,
  AlertTriangle,
  BarChart3,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Sparkles,
} from 'lucide-react';
import type { AnalysisJob, HealthResponse } from '../types';
import { formatDuration, formatRelativeDate } from '../utils/format';
import { JobStatusBadge, RecommendationBadge } from '../components/StatusBadge';

interface DashboardPageProps {
  jobs: AnalysisJob[];
  health: HealthResponse | null;
  onNewAnalysis: () => void;
  onOpenJob: (job: AnalysisJob) => void;
  onDeleteJob: (jobId: string) => void;
}

export function DashboardPage({
  jobs,
  health,
  onNewAnalysis,
  onOpenJob,
  onDeleteJob,
}: DashboardPageProps) {
  const completedJobs = jobs.filter(
    (j) => (j.status === 'completed' || j.status === 'completed_with_warnings') && j.summary
  );
  const avgScore =
    completedJobs.length > 0
      ? Math.round(
          completedJobs.reduce((acc, j) => acc + (j.summary?.complianceScore ?? 0), 0) /
            completedJobs.length
        )
      : null;
  const totalViolations = completedJobs.reduce(
    (acc, j) => acc + (j.summary?.totalViolations ?? 0),
    0
  );
  const activeCount = jobs.filter((j) => j.status === 'running' || j.status === 'queued').length;

  return (
    <div className="space-y-6">
      {/* Studio Hero Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-surface-900 via-[#101627] to-surface-900 p-6 sm:p-7 shadow-2xl">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-12 h-48 w-48 rounded-full bg-teal-400/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-brand-500/15 border border-brand-500/30 text-indigo-300">
              <Sparkles className="h-3 w-3" />
              Multimodal Video Quality Control
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Ship brand-safe videos, faster.
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Audit MP4, MOV, and WebM creatives against dynamic client rubrics with deterministic FFmpeg checks, Gemini multimodal inspection, and frame-accurate timeline review.
            </p>
          </div>
          <button
            onClick={onNewAnalysis}
            className="px-5 py-3 rounded-xl bg-gradient-to-r from-brand-500 to-indigo-500 hover:from-brand-400 hover:to-indigo-400 text-white text-sm font-semibold flex items-center gap-2 shadow-lg shadow-brand-500/30 ring-1 ring-white/15 transition transform hover:-translate-y-0.5"
          >
            <PlusCircle className="h-4 w-4" />
            New Video Analysis
          </button>
        </div>
      </div>

      {/* API Key Notice */}
      {health && !health.ai.geminiKeyConfigured && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-semibold text-amber-200">
              GEMINI_API_KEY is not set in server environment
            </div>
            <p className="text-amber-200/80">
              Add your Gemini API key to <code className="font-mono bg-black/30 px-1 rounded">.env</code> and restart the server for real multimodal audio, visual, caption, and contextual analysis. You can still upload videos, run FFmpeg preprocessing & deterministic technical checks, or explicitly opt into the clearly labeled Mock Demo provider to preview the full UI.
            </p>
          </div>
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Analyses',
            value: String(jobs.length),
            sub: `${completedJobs.length} completed`,
            icon: BarChart3,
            iconBg: 'from-brand-500/25 to-indigo-500/10 border-brand-500/30 text-indigo-300',
          },
          {
            label: 'Avg Compliance Score',
            value: avgScore !== null ? `${avgScore}` : '—',
            suffix: avgScore !== null ? '/100' : '',
            sub: avgScore !== null ? (avgScore >= 85 ? 'Campaign ready' : avgScore >= 60 ? 'Needs review' : 'Action required') : 'No completed runs',
            icon: CheckCircle2,
            iconBg: 'from-emerald-500/25 to-teal-500/10 border-emerald-500/30 text-emerald-300',
          },
          {
            label: 'Violations Found',
            value: String(totalViolations),
            sub: 'Across verified runs',
            icon: ShieldAlert,
            iconBg: 'from-rose-500/25 to-orange-500/10 border-rose-500/30 text-rose-300',
          },
          {
            label: 'Active Queue Jobs',
            value: String(activeCount),
            sub: activeCount > 0 ? 'Pipeline running' : 'Workers idle',
            icon: Clock,
            iconBg: 'from-amber-500/25 to-yellow-500/10 border-amber-500/30 text-amber-300',
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="glass-panel glass-panel-hover rounded-2xl p-4 sm:p-5 flex items-start justify-between gap-3"
            >
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  {stat.label}
                </div>
                <div className="text-2xl sm:text-3xl font-bold text-white mt-1.5 tabular-nums flex items-baseline gap-0.5">
                  {stat.value}
                  {stat.suffix && <span className="text-xs font-medium text-slate-500">{stat.suffix}</span>}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">{stat.sub}</div>
              </div>
              <div
                className={`h-10 w-10 rounded-xl bg-gradient-to-br border flex items-center justify-center shrink-0 ${stat.iconBg}`}
              >
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Jobs table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Recent Analysis Jobs</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">Click any row to inspect progress or open its QC report</p>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/[0.08] text-slate-300">
            {jobs.length} job{jobs.length === 1 ? '' : 's'}
          </span>
        </div>

        {jobs.length === 0 ? (
          <div className="p-14 text-center space-y-4">
            <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-brand-500/20 to-teal-500/10 border border-white/[0.1] mx-auto flex items-center justify-center shadow-lg">
              <FileVideo className="h-8 w-8 text-indigo-300" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">No video analyses yet</h3>
              <p className="text-xs text-slate-400 mt-1.5 max-w-md mx-auto leading-relaxed">
                Upload an MP4, MOV, or WebM video and configure client-specific rules to generate a timestamped quality control report.
              </p>
            </div>
            <button
              onClick={onNewAnalysis}
              className="px-5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-lg shadow-brand-500/25 transition"
            >
              <PlusCircle className="h-4 w-4" />
              Start First Analysis
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-950/60 text-slate-400 uppercase tracking-wider text-[10px] border-b border-white/[0.06]">
                <tr>
                  <th className="px-5 py-3">Video Creative</th>
                  <th className="px-4 py-3">Client Rubric</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Score</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {jobs.map((job) => {
                  const score = job.summary?.complianceScore;
                  const barColor =
                    score === undefined
                      ? 'bg-brand-500'
                      : score >= 85
                      ? 'bg-emerald-400'
                      : score >= 60
                      ? 'bg-amber-400'
                      : 'bg-rose-400';

                  return (
                    <tr
                      key={job.id}
                      className="hover:bg-white/[0.03] transition cursor-pointer group"
                      onClick={() => onOpenJob(job)}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="h-9 w-9 rounded-lg bg-surface-850 border border-white/[0.07] flex items-center justify-center shrink-0">
                            <FileVideo className="h-4 w-4 text-indigo-300" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate max-w-[210px] group-hover:text-indigo-200 transition">
                              {job.video.originalFilename}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {formatDuration(job.video.durationSec)} • {job.video.width}×{job.video.height}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-300">
                        <div className="truncate max-w-[180px] font-medium">{job.rubric.name}</div>
                        <div className="text-[11px] text-slate-500">{job.rubric.rules.length} rule(s)</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <JobStatusBadge status={job.status} />
                          {job.summary?.isMockReport && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                              MOCK
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="w-24 space-y-1">
                          <div className="font-mono text-white tabular-nums text-[11px]">
                            {score !== undefined ? `${score}/100` : `${job.progressPct}%`}
                          </div>
                          <div className="h-1.5 rounded-full bg-surface-950 overflow-hidden border border-white/[0.06]">
                            <div
                              className={`h-full rounded-full transition-all ${barColor}`}
                              style={{ width: `${score !== undefined ? score : job.progressPct}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {job.summary ? (
                          <RecommendationBadge rec={job.summary.finalRecommendation} />
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-400 whitespace-nowrap">
                        {formatRelativeDate(job.createdAt)}
                      </td>
                      <td
                        className="px-5 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => onOpenJob(job)}
                            className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-brand-500 text-slate-200 hover:text-white border border-white/[0.08] hover:border-brand-400 inline-flex items-center gap-1 font-medium transition"
                          >
                            {job.reportId ? 'Open Report' : 'Inspect'}
                            <ArrowRight className="h-3 w-3" />
                          </button>
                          <button
                            onClick={() => onDeleteJob(job.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                            title="Delete job"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
