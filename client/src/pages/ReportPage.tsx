import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Search,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Clock,
  FileJson,
  FileSpreadsheet,
  FileText,
  Filter,
  Loader2,
  MessageSquareText,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  type QcReport,
  type Violation,
} from '../types';
import { api } from '../services/api';
import { formatDuration, formatUsd } from '../utils/format';
import { ScoreRing } from '../components/ScoreRing';
import { RecommendationBadge } from '../components/StatusBadge';
import { SeverityChart } from '../components/SeverityChart';
import { VideoTimelinePlayer } from '../components/VideoTimelinePlayer';
import { ViolationCard } from '../components/ViolationCard';

interface ReportPageProps {
  jobId: string;
  onBack: () => void;
}

export function ReportPage({ jobId, onBack }: ReportPageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [report, setReport] = useState<QcReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeViolationId, setActiveViolationId] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [confidenceFilter, setConfidenceFilter] = useState('all');
  const [rightTab, setRightTab] = useState<'violations' | 'transcript' | 'coverage'>('violations');

  useEffect(() => {
    api
      .getReport(jobId)
      .then(setReport)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load QC report.'));
  }, [jobId]);

  const handleSeek = (v: Violation) => {
    setActiveViolationId(v.id);
    if (videoRef.current) {
      videoRef.current.currentTime = v.startTimeSec;
      void videoRef.current.play().catch(() => {
        // autoplay may be blocked; seek still applied
      });
    }
  };

  const seekSeconds = (sec: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = sec;
      void videoRef.current.play().catch(() => {});
    }
  };

  const filteredViolations = useMemo(() => {
    if (!report) return [];
    const q = search.trim().toLowerCase();
    return report.violations.filter((v) => {
      if (severityFilter !== 'all' && v.severity !== severityFilter) return false;
      if (categoryFilter !== 'all' && v.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && v.verificationStatus !== statusFilter) return false;
      if (confidenceFilter !== 'all' && v.confidenceLevel !== confidenceFilter) return false;
      if (q) {
        const hay = `${v.title} ${v.description} ${v.evidenceDescription} ${v.evidenceExcerpt ?? ''} ${v.guidelineId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report, search, severityFilter, categoryFilter, statusFilter, confidenceFilter]);

  const presentCategories = useMemo(() => {
    if (!report) return [];
    return Array.from(new Set(report.violations.map((v) => v.category)));
  }, [report]);

  if (error) {
    return (
      <div className="space-y-4">
        <button onClick={onBack} className="text-xs text-slate-400 hover:text-white flex items-center gap-1">
          <ArrowLeft className="h-4 w-4" /> Back to Dashboard
        </button>
        <div className="p-6 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
          {error}
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="py-20 flex flex-col items-center gap-3 text-slate-400">
        <Loader2 className="h-8 w-8 animate-spin text-brand-400" />
        <p className="text-sm">Loading QC report...</p>
      </div>
    );
  }

  const hasActiveFilters =
    Boolean(search.trim()) ||
    severityFilter !== 'all' ||
    categoryFilter !== 'all' ||
    statusFilter !== 'all' ||
    confidenceFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setSeverityFilter('all');
    setCategoryFilter('all');
    setStatusFilter('all');
    setConfidenceFilter('all');
  };

  return (
    <div className="space-y-6">
      {/* Studio Report Hero Header */}
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <button
            onClick={onBack}
            className="mt-0.5 p-2 rounded-xl bg-surface-950/70 border border-white/[0.08] text-slate-300 hover:text-white hover:border-white/[0.16] transition"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold text-white tracking-tight truncate">
                {report.video.originalFilename}
              </h1>
              <RecommendationBadge rec={report.finalRecommendation} />
              {report.isMockReport && (
                <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                  Mock Demo
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Client: <span className="text-slate-200 font-medium">{report.rubric.clientName}</span></span>
              <span className="text-slate-700">•</span>
              <span>Rubric: <span className="text-slate-200">{report.rubric.name}</span></span>
              <span className="text-slate-700">•</span>
              <span className="font-mono text-slate-500">{report.reportId}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={api.getExportUrl(jobId, 'json')}
            className="px-3 py-2 rounded-xl bg-surface-950/80 hover:bg-white/[0.07] border border-white/[0.09] text-xs font-medium text-slate-200 flex items-center gap-1.5 transition"
          >
            <FileJson className="h-3.5 w-3.5 text-indigo-300" />
            JSON
          </a>
          <a
            href={api.getExportUrl(jobId, 'csv')}
            className="px-3 py-2 rounded-xl bg-surface-950/80 hover:bg-white/[0.07] border border-white/[0.09] text-xs font-medium text-slate-200 flex items-center gap-1.5 transition"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
            CSV
          </a>
          <a
            href={api.getExportUrl(jobId, 'pdf')}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-brand-500 to-indigo-500 hover:from-brand-400 hover:to-indigo-400 text-xs font-semibold text-white flex items-center gap-1.5 shadow-lg shadow-brand-500/25 transition"
          >
            <Download className="h-3.5 w-3.5" />
            Export PDF
          </a>
        </div>
      </div>

      {/* Mock warning banner */}
      {report.isMockReport && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-start gap-3 text-xs text-amber-200">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>Demo / Mock Provider Report:</strong> Real FFmpeg metadata extraction, frame/audio preprocessing, and deterministic technical checks executed, but AI-stage findings are clearly labeled placeholders. Set <code className="font-mono bg-black/30 px-1 rounded">GEMINI_API_KEY</code> in <code className="font-mono bg-black/30 px-1 rounded">.env</code> to run live multimodal QC.
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-4 rounded-xl bg-surface-900 border border-surface-700 p-4 flex items-center gap-4">
          <ScoreRing score={report.complianceScore} size={92} />
          <div className="min-w-0 space-y-1">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Compliance Score
            </div>
            <div className="text-lg font-bold text-white">
              {report.totalViolations} Issue{report.totalViolations === 1 ? '' : 's'}
            </div>
            <p className="text-[11px] text-slate-500 leading-snug">
              Penalty: -{report.scoringBreakdown.totalPenalty} pts
              {report.scoringBreakdown.mandatoryViolationCount > 0 &&
                ` • ${report.scoringBreakdown.mandatoryViolationCount} mandatory`}
            </p>
          </div>
        </div>

        <div className="md:col-span-4 rounded-xl bg-surface-900 border border-surface-700 p-4">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
            Violations by Severity
          </div>
          <SeverityChart counts={report.violationsBySeverity} />
        </div>

        <div className="md:col-span-4 rounded-xl bg-surface-900 border border-surface-700 p-4 flex flex-col justify-between text-xs space-y-2">
          <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            Run Telemetry & Cost
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2 rounded-lg bg-surface-850 border border-surface-800">
              <div className="text-[10px] text-slate-500 flex items-center gap-1">
                <Clock className="h-3 w-3" /> Processing
              </div>
              <div className="font-mono text-white mt-0.5">{(report.processingTimeMs / 1000).toFixed(1)}s</div>
            </div>
            <div className="p-2 rounded-lg bg-surface-850 border border-surface-800">
              <div className="text-[10px] text-slate-500 flex items-center gap-1">
                <Cpu className="h-3 w-3" /> Frames / Chunks
              </div>
              <div className="font-mono text-white mt-0.5">
                {report.framesAnalyzed} / {report.chunkCount}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-surface-850 border border-surface-800">
              <div className="text-[10px] text-slate-500">API Tokens</div>
              <div className="font-mono text-white mt-0.5">
                {report.apiUsage.totalTokens.toLocaleString()}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-surface-850 border border-surface-800">
              <div className="text-[10px] text-slate-500">Est. Cost</div>
              <div className="font-mono text-emerald-400 font-semibold mt-0.5">
                {formatUsd(report.apiUsage.estimatedCostUsd)}
              </div>
            </div>
          </div>
          <div className="text-[10px] text-slate-500 truncate" title={report.apiUsage.pricingNote}>
            {report.apiUsage.model} • {report.apiUsage.pricingNote}
          </div>
        </div>
      </div>

      {/* Executive Summary */}
      <div className="rounded-xl bg-surface-900 border border-surface-700 p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-400">
          <FileText className="h-3.5 w-3.5" />
          Executive Summary
        </div>
        <p className="text-sm text-slate-200 leading-relaxed">{report.executiveSummary}</p>
        <p className="text-[11px] text-slate-500">
          <strong>Scoring Formula:</strong> {report.scoringBreakdown.formulaDescription}
        </p>
      </div>

      {/* Main QC Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sticky Video Player */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
          <VideoTimelinePlayer
            videoRef={videoRef}
            src={api.getVideoStreamUrl(report.video.id)}
            durationSec={report.video.durationSec}
            violations={report.violations}
            activeViolationId={activeViolationId}
            onSelectViolation={handleSeek}
          />

          {/* Unverified Checks & Limitations */}
          <div className="rounded-xl bg-surface-900 border border-surface-700 p-4 space-y-3 text-xs">
            <h3 className="font-semibold text-white flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              Unverified Checks & Limitations
            </h3>
            {report.unverifiedChecks.length > 0 && (
              <ul className="space-y-1.5 text-amber-200/90">
                {report.unverifiedChecks.map((u, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-amber-400">•</span>
                    <span>{u}</span>
                  </li>
                ))}
              </ul>
            )}
            <ul className="space-y-1 text-slate-400 pt-2 border-t border-surface-800">
              {report.limitations.map((l, i) => (
                <li key={i} className="flex items-start gap-2 text-[11px]">
                  <span className="text-slate-600">•</span>
                  <span>{l}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right Column: Violations / Transcript / Coverage */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-surface-900 border border-surface-700 w-fit">
            {[
              { id: 'violations', label: `Violations (${report.violations.length})` },
              { id: 'transcript', label: `Transcript (${report.transcript.length})` },
              { id: 'coverage', label: 'Pipeline Coverage' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRightTab(tab.id as typeof rightTab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  rightTab === tab.id
                    ? 'bg-brand-500 text-white shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {rightTab === 'violations' && (
            <div className="space-y-3">
              {/* Filter Bar */}
              <div className="rounded-xl bg-surface-900 border border-surface-700 p-3 space-y-2.5">
                <div className="relative">
                  <Search className="h-4 w-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search title, description, rule ID, or evidence quote..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-surface-950 border border-surface-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-brand-500"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <Filter className="h-3.5 w-3.5 text-slate-500" />
                  <select
                    value={severityFilter}
                    onChange={(e) => setSeverityFilter(e.target.value)}
                    className="bg-surface-950 border border-surface-800 rounded-md px-2 py-1 text-slate-200"
                  >
                    <option value="all">All Severities</option>
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="bg-surface-950 border border-surface-800 rounded-md px-2 py-1 text-slate-200"
                  >
                    <option value="all">All Categories</option>
                    {presentCategories.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_LABELS[c] ?? c}
                      </option>
                    ))}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="bg-surface-950 border border-surface-800 rounded-md px-2 py-1 text-slate-200"
                  >
                    <option value="all">All Verification</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="likely">Likely</option>
                    <option value="needs_review">Needs Review</option>
                  </select>
                  <select
                    value={confidenceFilter}
                    onChange={(e) => setConfidenceFilter(e.target.value)}
                    className="bg-surface-950 border border-white/[0.08] rounded-md px-2 py-1 text-slate-200"
                  >
                    <option value="all">All Confidence</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="ml-auto px-2.5 py-1 rounded-md text-[11px] font-medium text-indigo-300 hover:text-white bg-brand-500/15 hover:bg-brand-500/25 border border-brand-500/30 transition"
                    >
                      Clear filters
                    </button>
                  )}
                </div>
              </div>

              {filteredViolations.length === 0 ? (
                <div className="rounded-xl bg-surface-900 border border-surface-800 p-10 text-center space-y-2">
                  <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
                  <div className="text-sm font-semibold text-white">No matching violations</div>
                  <p className="text-xs text-slate-400">
                    {report.violations.length === 0
                      ? 'No rubric violations were detected across verified checks.'
                      : 'Try clearing one or more active filters.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredViolations.map((v) => (
                    <ViolationCard
                      key={v.id}
                      violation={v}
                      active={activeViolationId === v.id}
                      onSeek={handleSeek}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {rightTab === 'transcript' && (
            <div className="rounded-xl bg-surface-900 border border-surface-700 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white flex items-center gap-1.5">
                  <MessageSquareText className="h-4 w-4 text-brand-400" />
                  Speech Transcript
                </span>
                <span className="text-slate-400">
                  Status: <span className="font-mono text-slate-200">{report.transcriptStatus}</span> • Captions:{' '}
                  <span className="font-mono text-slate-200">{report.captionSource}</span>
                </span>
              </div>
              {report.transcript.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No spoken transcript available for this video.
                </p>
              ) : (
                <div className="space-y-2 max-h-[520px] overflow-y-auto">
                  {report.transcript.map((seg, i) => (
                    <div
                      key={i}
                      onClick={() => seekSeconds(seg.startTimeSec)}
                      className="p-2.5 rounded-lg bg-surface-950 border border-surface-800 hover:border-brand-500/50 cursor-pointer flex gap-3 text-xs"
                    >
                      <span className="font-mono text-brand-400 shrink-0 tabular-nums">
                        {formatDuration(seg.startTimeSec)}
                      </span>
                      <div className="flex-1">
                        <p className={seg.isUnclear ? 'text-amber-200/80 italic' : 'text-slate-200'}>
                          {seg.text}
                        </p>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          Confidence: {seg.confidence}
                          {seg.isUnclear ? ' • Unclear audio' : ''}
                          {seg.speaker ? ` • ${seg.speaker}` : ''}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {rightTab === 'coverage' && (
            <div className="rounded-xl bg-surface-900 border border-surface-700 divide-y divide-surface-800 text-xs">
              {report.analysisCoverage.map((cov) => (
                <div key={cov.stage} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-white capitalize">
                      {cov.stage.replace(/_/g, ' ')}
                    </div>
                    <div className="text-slate-400 mt-0.5">{cov.message}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                        cov.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : cov.status === 'partial'
                          ? 'bg-amber-500/15 text-amber-300'
                          : cov.status === 'failed'
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-slate-700/40 text-slate-400'
                      }`}
                    >
                      {cov.status}
                    </span>
                    <div className="text-[10px] text-slate-500 font-mono mt-1">
                      {(cov.durationMs / 1000).toFixed(2)}s
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
