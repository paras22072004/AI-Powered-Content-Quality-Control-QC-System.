export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / Math.pow(1024, exp)).toFixed(exp === 0 ? 0 : 1)} ${units[exp]}`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const total = Math.floor(safe);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatRelativeDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatUsd(usd: number | null | undefined): string {
  if (usd === null || usd === undefined) return 'N/A';
  if (usd === 0) return '$0.00';
  if (usd < 0.01) return `$${usd.toFixed(5)}`;
  return `$${usd.toFixed(4)}`;
}

export function stageLabel(stage: string): string {
  const map: Record<string, string> = {
    queued: 'Queued',
    uploading: 'Uploading',
    metadata_extraction: 'Metadata Extraction',
    video_preprocessing: 'Video Preprocessing',
    audio_analysis: 'Audio & Speech Analysis',
    visual_analysis: 'Visual Frame Analysis',
    caption_analysis: 'Caption & Subtitle Check',
    context_analysis: 'Contextual Analysis',
    consolidation: 'Violation Consolidation',
    report_generation: 'Report Generation',
    completed: 'Completed',
    completed_with_warnings: 'Completed w/ Warnings',
    failed: 'Failed',
    cancelled: 'Cancelled',
  };
  return map[stage] ?? stage.replace(/_/g, ' ');
}
