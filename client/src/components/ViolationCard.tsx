import { useState } from 'react';
import { ChevronDown, ChevronUp, Play, Wrench, ShieldAlert, Info, Copy, Check } from 'lucide-react';
import { CATEGORY_LABELS, type Severity, type Violation } from '../types';
import { SeverityBadge } from './SeverityBadge';
import { VerificationBadge } from './StatusBadge';

interface ViolationCardProps {
  violation: Violation;
  active: boolean;
  onSeek: (violation: Violation) => void;
}

const LEFT_ACCENT: Record<Severity, string> = {
  critical: 'before:bg-rose-500',
  high: 'before:bg-orange-500',
  medium: 'before:bg-amber-400',
  low: 'before:bg-sky-400',
};

export function ViolationCard({ violation, active, onSeek }: ViolationCardProps) {
  const [expanded, setExpanded] = useState(active);
  const [copied, setCopied] = useState(false);

  const isOpen = expanded || active;

  const handleCopyTimestamp = (e: React.MouseEvent) => {
    e.stopPropagation();
    void navigator.clipboard?.writeText(`${violation.timestampLabel} — ${violation.title}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div
      className={`relative rounded-xl border overflow-hidden transition-all duration-200 before:absolute before:left-0 before:top-0 before:bottom-0 before:w-[3px] ${
        LEFT_ACCENT[violation.severity]
      } ${
        active
          ? 'bg-surface-850/95 border-brand-500/60 shadow-[0_0_24px_rgba(91,108,249,0.16)]'
          : 'bg-surface-900/80 border-white/[0.07] hover:border-white/[0.15] hover:bg-surface-900'
      }`}
    >
      <div className="p-3.5 pl-4 flex items-start gap-3">
        <button
          type="button"
          onClick={() => onSeek(violation)}
          className="shrink-0 mt-0.5 px-2.5 py-1.5 rounded-lg bg-surface-950 hover:bg-brand-500 text-indigo-300 hover:text-white border border-white/[0.1] hover:border-brand-400 font-mono text-[11px] font-semibold flex items-center gap-1.5 transition tabular-nums shadow-sm"
          title="Jump video to timestamp"
        >
          <Play className="h-2.5 w-2.5 fill-current" />
          {violation.timestampLabel}
        </button>

        <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setExpanded(!isOpen)}>
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
            <SeverityBadge severity={violation.severity} />
            <VerificationBadge status={violation.verificationStatus} />
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-white/[0.05] text-slate-300 border border-white/[0.08]">
              {CATEGORY_LABELS[violation.category] ?? violation.category}
            </span>
            {violation.isDeterministic && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-teal-500/15 text-teal-300 border border-teal-500/30 font-medium">
                Deterministic
              </span>
            )}
          </div>
          <h4 className="text-[13.5px] font-semibold text-white leading-snug">{violation.title}</h4>
          <p className="text-xs text-slate-400 mt-1 line-clamp-2 leading-relaxed">{violation.description}</p>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyTimestamp}
            className="text-slate-500 hover:text-slate-200 p-1.5 rounded-lg hover:bg-white/[0.05] transition"
            title="Copy timestamp & issue title"
            aria-label="Copy timestamp"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setExpanded(!isOpen)}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/[0.05] transition"
            aria-label={isOpen ? 'Collapse details' : 'Expand details'}
          >
            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="border-t border-white/[0.06] px-4 py-3.5 bg-surface-950/65 space-y-3 text-xs animate-fade-in">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {violation.evidenceThumbnailUrl && (
              <div className="sm:col-span-1 relative group">
                <img
                  src={violation.evidenceThumbnailUrl}
                  alt={`Evidence frame at ${violation.timestampLabel}`}
                  onClick={() => onSeek(violation)}
                  className="w-full rounded-lg border border-white/[0.1] cursor-pointer group-hover:border-brand-400/70 transition object-cover aspect-video"
                />
                <span className="absolute bottom-1.5 right-1.5 font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/75 text-white border border-white/15 backdrop-blur-sm">
                  {violation.timestampLabel}
                </span>
              </div>
            )}
            <div className={violation.evidenceThumbnailUrl ? 'sm:col-span-2 space-y-2' : 'sm:col-span-3 space-y-2'}>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1.5">
                  <ShieldAlert className="h-3 w-3 text-slate-300" />
                  Observed Evidence ({violation.evidenceType})
                </div>
                <p className="text-slate-200 leading-relaxed">{violation.evidenceDescription}</p>
              </div>
              {violation.evidenceExcerpt && (
                <div className="p-2.5 rounded-lg bg-surface-900/90 border border-white/[0.07] font-mono text-[11px] text-indigo-200">
                  “{violation.evidenceExcerpt}”
                </div>
              )}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-gradient-to-r from-brand-500/[0.12] to-teal-500/[0.06] border border-brand-500/25 flex items-start gap-2.5">
            <Wrench className="h-3.5 w-3.5 text-indigo-300 shrink-0 mt-0.5" />
            <div>
              <span className="text-[10px] uppercase tracking-wider text-indigo-300 font-semibold block mb-0.5">
                Recommended Correction
              </span>
              <span className="text-slate-100 leading-relaxed">{violation.recommendedCorrection}</span>
            </div>
          </div>

          {violation.uncertaintyNote && (
            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-200 flex items-start gap-2 text-[11px]">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
              <span>{violation.uncertaintyNote}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-2 border-t border-white/[0.06]">
            <span>Rule: <span className="font-mono text-slate-300">{violation.guidelineId}</span></span>
            <span>Method: <span className="font-mono text-slate-300">{violation.detectionMethod}</span></span>
            <span>
              Heuristic confidence:{' '}
              <span className="font-mono text-slate-200">
                {violation.confidenceLevel} ({Math.round(violation.confidenceScore * 100)}%)
              </span>
              <span className="text-slate-600 ml-1">(not calibrated prob.)</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
