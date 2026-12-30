import type { AnalysisJob, VerificationStatus } from '../types';

export function JobStatusBadge({ status }: { status: AnalysisJob['status'] }) {
  const styles: Record<AnalysisJob['status'], string> = {
    queued: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    running: 'bg-brand-500/15 text-brand-400 border-brand-500/40 animate-pulse',
    completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    completed_with_warnings: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    failed: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    cancelled: 'bg-slate-600/20 text-slate-400 border-slate-600/40',
  };
  const labels: Record<AnalysisJob['status'], string> = {
    queued: 'Queued',
    running: 'Processing',
    completed: 'Completed',
    completed_with_warnings: 'Done w/ Warnings',
    failed: 'Failed',
    cancelled: 'Cancelled',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const styles: Record<VerificationStatus, string> = {
    confirmed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    likely: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    needs_review: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  };
  const labels: Record<VerificationStatus, string> = {
    confirmed: 'Confirmed',
    likely: 'Likely',
    needs_review: 'Needs Review',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

export function RecommendationBadge({ rec }: { rec: 'pass' | 'needs_review' | 'fail' }) {
  const styles = {
    pass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    needs_review: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    fail: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  };
  const labels = {
    pass: 'PASS',
    needs_review: 'NEEDS REVIEW',
    fail: 'FAIL',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold tracking-wider border ${styles[rec]}`}>
      {labels[rec]}
    </span>
  );
}
