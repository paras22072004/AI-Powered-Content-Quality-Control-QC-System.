import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  PlayCircle,
  Sliders,
  FileText,
  DollarSign,
  Loader2,
  AlertCircle,
  Cpu,
  CheckCircle2,
  X,
} from 'lucide-react';
import type { ClientRubric, CostEstimate, HealthResponse, JobConfig, VideoMetadata } from '../types';
import { api } from '../services/api';
import { formatDuration, formatUsd } from '../utils/format';
import { VideoUploadZone } from '../components/VideoUploadZone';
import { RubricEditor } from '../components/RubricEditor';

interface NewAnalysisPageProps {
  health: HealthResponse | null;
  onBack: () => void;
  onJobStarted: (jobId: string) => void;
}

function SectionLabel({ step, title, subtitle, done }: { step: string; title: string; subtitle: string; done?: boolean }) {
  return (
    <div className="flex items-center gap-3 mb-3.5">
      <div
        className={`h-7 w-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center border shrink-0 transition ${
          done
            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
            : 'bg-brand-500/15 border-brand-500/30 text-indigo-300'
        }`}
      >
        {done ? <CheckCircle2 className="h-4 w-4" /> : step}
      </div>
      <div>
        <h2 className="text-sm font-semibold text-white tracking-tight">{title}</h2>
        <p className="text-[11px] text-slate-400">{subtitle}</p>
      </div>
    </div>
  );
}

export function NewAnalysisPage({ health, onBack, onJobStarted }: NewAnalysisPageProps) {
  const [video, setVideo] = useState<VideoMetadata | null>(null);
  const [presets, setPresets] = useState<ClientRubric[]>([]);
  const [rubric, setRubric] = useState<ClientRubric>({
    id: `rubric-${Date.now()}`,
    name: 'Custom Client QC Rubric',
    clientName: 'Client',
    description: '',
    naturalLanguageGuidelines: '',
    rules: [],
  });
  const [subtitleName, setSubtitleName] = useState<string | null>(null);
  const [configTouched, setConfigTouched] = useState(false);

  const [config, setConfig] = useState<JobConfig>({
    provider: health?.ai.geminiKeyConfigured ? 'gemini' : health?.ai.allowMockProvider ? 'mock' : 'auto',
    model: health?.ai.defaultModel || 'gemini-3.5-flash-lite',
    complexModel: health?.ai.complexModel || 'gemini-3.8-flash',
    chunkDurationSec: health?.limits.defaultChunkDurationSec || 60,
    chunkOverlapSec: 3,
    frameIntervalSec: health?.limits.defaultFrameIntervalSec || 2,
    maxFramesPerChunk: 24,
    enableAudioAnalysis: true,
    enableVisualAnalysis: true,
    enableCaptionAnalysis: true,
    enableContextualAnalysis: true,
    enableAiConsolidation: true,
  });

  const [estimate, setEstimate] = useState<CostEstimate | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!health || configTouched) return;
    setConfig((prev) => ({
      ...prev,
      provider: health.ai.geminiKeyConfigured
        ? 'gemini'
        : health.ai.allowMockProvider
        ? 'mock'
        : 'auto',
      model: health.ai.defaultModel,
      complexModel: health.ai.complexModel,
      chunkDurationSec: health.limits.defaultChunkDurationSec,
      frameIntervalSec: health.limits.defaultFrameIntervalSec,
    }));
  }, [health, configTouched]);

  useEffect(() => {
    api
      .listPresets()
      .then((list) => {
        setPresets(list);
        if (list.length > 0 && rubric.rules.length === 0) {
          setRubric(JSON.parse(JSON.stringify(list[0])) as ClientRubric);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!video) {
      setEstimate(null);
      return;
    }
    const timer = setTimeout(() => {
      api
        .estimateCost({
          model: config.model,
          durationSec: video.durationSec,
          chunkDurationSec: config.chunkDurationSec,
          chunkOverlapSec: config.chunkOverlapSec,
          frameIntervalSec: config.frameIntervalSec,
          maxFramesPerChunk: config.maxFramesPerChunk,
          hasAudio: video.hasAudio && config.enableAudioAnalysis,
          enableCaptionAnalysis: config.enableCaptionAnalysis,
          enableContextualAnalysis: config.enableContextualAnalysis,
        })
        .then(setEstimate)
        .catch(() => setEstimate(null));
    }, 250);
    return () => clearTimeout(timer);
  }, [
    video,
    config.model,
    config.chunkDurationSec,
    config.chunkOverlapSec,
    config.frameIntervalSec,
    config.maxFramesPerChunk,
    config.enableAudioAnalysis,
    config.enableCaptionAnalysis,
    config.enableContextualAnalysis,
  ]);

  const handleSubtitleUpload = async (file: File) => {
    const ext = file.name.toLowerCase().endsWith('.vtt') ? 'vtt' : 'srt';
    const text = await file.text();
    setSubtitleName(file.name);
    setConfig((prev) => ({
      ...prev,
      externalSubtitleText: text,
      externalSubtitleFormat: ext,
    }));
  };

  const handleStart = async () => {
    setError(null);
    if (!video) {
      setError('Please upload a video first.');
      return;
    }
    if (rubric.rules.length === 0 && !rubric.naturalLanguageGuidelines.trim()) {
      setError('Add at least one structured rule or natural-language guideline.');
      return;
    }
    if (config.provider === 'gemini' && !health?.ai.geminiKeyConfigured) {
      setError('GEMINI_API_KEY is not configured. Add it to .env or explicitly switch provider to Mock Demo.');
      return;
    }

    setSubmitting(true);
    try {
      const job = await api.createJob(video.id, rubric, config);
      onJobStarted(job.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start analysis job.');
      setSubmitting(false);
    }
  };

  const step1Done = Boolean(video);
  const step2Done = rubric.rules.length > 0 || Boolean(rubric.naturalLanguageGuidelines.trim());
  const readyToLaunch = step1Done && step2Done && !submitting;

  return (
    <div className="space-y-8 pb-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.06]">
        <div className="flex items-center gap-3.5">
          <button
            onClick={onBack}
            className="p-2.5 rounded-xl bg-surface-900/80 border border-white/[0.08] text-slate-300 hover:text-white hover:border-white/[0.18] transition"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">New Video QC Analysis</h1>
            <p className="text-xs text-slate-400 mt-1">
              Set up your media, client rubric, and analysis pipeline in three clear steps.
            </p>
          </div>
        </div>

        <div className="hidden md:flex items-center gap-2.5 text-xs px-4 py-2 rounded-full glass-panel">
          {[
            { num: '1', label: 'Media', done: step1Done },
            { num: '2', label: 'Rubric', done: step2Done },
            { num: '3', label: 'Launch', done: readyToLaunch },
          ].map((s, i) => (
            <div key={s.num} className="flex items-center gap-2">
              <span
                className={`h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold transition ${
                  s.done
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-white/[0.06] text-slate-400 border border-white/[0.1]'
                }`}
              >
                {s.num}
              </span>
              <span className={s.done ? 'text-white font-medium' : 'text-slate-400'}>{s.label}</span>
              {i < 2 && <span className="h-px w-4 bg-white/[0.1]" />}
            </div>
          ))}
        </div>
      </div>

      {/* Main Two-Column Spacious Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Main Content (8 cols) */}
        <div className="lg:col-span-8 space-y-10">
          {/* SECTION 01: VIDEO & SUBTITLES */}
          <section>
            <SectionLabel
              step="01"
              title="Upload Video Media"
              subtitle="Drag and drop MP4, MOV, or WebM. Metadata is validated automatically with FFprobe."
              done={step1Done}
            />
            <div className="space-y-4">
              <VideoUploadZone
                video={video}
                maxSizeMb={health?.limits.maxUploadSizeMb ?? 250}
                maxDurationSec={health?.limits.maxVideoDurationSec ?? 900}
                onUploaded={setVideo}
              />

              {/* Subtle Secondary Subtitle Attachment Row */}
              <div className="rounded-xl bg-surface-900/50 border border-white/[0.07] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-8 w-8 rounded-lg bg-teal-500/10 border border-teal-500/25 flex items-center justify-center shrink-0">
                    <FileText className="h-4 w-4 text-teal-300" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">
                      External Subtitles <span className="text-slate-500 font-normal">(optional)</span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {subtitleName
                        ? `Attached: ${subtitleName}`
                        : 'Attach .SRT or .VTT for exact missing-caption gap & dialogue accuracy checks.'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {subtitleName && (
                    <button
                      type="button"
                      onClick={() => {
                        setSubtitleName(null);
                        setConfig((p) => ({ ...p, externalSubtitleText: undefined, externalSubtitleFormat: undefined }));
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition"
                      title="Remove subtitle file"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <label className="text-xs font-medium px-3.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.09] text-slate-200 cursor-pointer transition">
                    {subtitleName ? 'Change File' : 'Attach SRT / VTT'}
                    <input
                      type="file"
                      accept=".srt,.vtt"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleSubtitleUpload(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          </section>

          {/* SECTION 02: CLIENT GUIDELINES */}
          <section>
            <SectionLabel
              step="02"
              title="Client-Specific Guidelines"
              subtitle="Rules are supplied dynamically per run — zero hardcoded brand logic."
              done={step2Done}
            />
            <RubricEditor
              presets={presets}
              rubric={rubric}
              geminiKeyConfigured={Boolean(health?.ai.geminiKeyConfigured)}
              onChange={setRubric}
            />
          </section>
        </div>

        {/* Right Sticky Launch Sidebar (4 cols) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-5">
          <div>
            <SectionLabel
              step="03"
              title="Configure & Run"
              subtitle="Model, sampling, and active stages"
              done={readyToLaunch}
            />

            <div className="glass-panel rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
              {/* Provider & Model */}
              <div className="p-5 space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Sliders className="h-3.5 w-3.5 text-indigo-300" />
                  Engine Settings
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-slate-400">Analysis Provider</label>
                  <select
                    value={config.provider}
                    onChange={(e) => {
                      setConfigTouched(true);
                      setConfig((p) => ({ ...p, provider: e.target.value as JobConfig['provider'] }));
                    }}
                    className="input-surface w-full rounded-xl px-3 py-2.5 text-xs"
                  >
                    <option value="gemini" disabled={!health?.ai.geminiKeyConfigured}>
                      Gemini Multimodal API (Real AI){!health?.ai.geminiKeyConfigured ? ' — Key Unset' : ''}
                    </option>
                    {health?.ai.allowMockProvider && (
                      <option value="mock">Mock Demo Provider (UI Preview + FFmpeg)</option>
                    )}
                  </select>
                  {config.provider === 'mock' && (
                    <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg p-2.5 leading-relaxed">
                      Mock mode skips Gemini calls and labels AI findings as demo placeholders. FFmpeg checks still run for real.
                    </p>
                  )}
                </div>

                {config.provider !== 'mock' && (
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                      <Cpu className="h-3.5 w-3.5" /> Primary Model
                    </label>
                    <select
                      value={config.model}
                      onChange={(e) => {
                        setConfigTouched(true);
                        setConfig((p) => ({ ...p, model: e.target.value }));
                      }}
                      className="input-surface w-full rounded-xl px-3 py-2.5 text-xs"
                    >
                      {(health?.ai.availableModels ?? []).map((m) => (
                        <option key={m.modelId} value={m.modelId}>
                          {m.displayName} (${m.inputPerMillionUsd}/1M in)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Chunk (sec)
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={300}
                      value={config.chunkDurationSec}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, chunkDurationSec: Math.max(15, Number(e.target.value) || 60) }))
                      }
                      className="input-surface w-full rounded-xl px-3 py-2 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                      Frame Gap (s)
                    </label>
                    <input
                      type="number"
                      min={0.5}
                      max={15}
                      step={0.5}
                      value={config.frameIntervalSec}
                      onChange={(e) =>
                        setConfig((p) => ({ ...p, frameIntervalSec: Math.max(0.5, Number(e.target.value) || 2) }))
                      }
                      className="input-surface w-full rounded-xl px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Clean Toggle Switches for Pipeline Stages */}
              <div className="p-5 space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Pipeline Stages
                </div>
                <div className="space-y-2.5">
                  {[
                    ['enableAudioAnalysis', 'Audio & Speech', 'Stage 2'],
                    ['enableVisualAnalysis', 'Visual Frames', 'Stage 3'],
                    ['enableCaptionAnalysis', 'Captions & SRT', 'Stage 4'],
                    ['enableContextualAnalysis', 'Cross-Modal Context', 'Stage 5'],
                    ['enableAiConsolidation', 'AI Consolidation', 'Stage 6'],
                  ].map(([key, label, tag]) => {
                    const enabled = Boolean(config[key as keyof JobConfig]);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setConfig((p) => ({ ...p, [key]: !enabled }))}
                        className="w-full flex items-center justify-between gap-2 py-0.5 text-left group"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono text-slate-500 w-12">{tag}</span>
                          <span className={`text-xs transition ${enabled ? 'text-slate-100 font-medium' : 'text-slate-500'}`}>
                            {label}
                          </span>
                        </div>
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                            enabled
                              ? 'bg-brand-500 border-brand-400'
                              : 'bg-surface-950 border-white/[0.12]'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                              enabled ? 'translate-x-4' : 'translate-x-0.5'
                            }`}
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pre-Run Estimate */}
              <div className="p-5 bg-surface-950/50 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <DollarSign className="h-3.5 w-3.5 text-emerald-400" />
                    Estimated Usage
                  </h4>
                  {estimate && (
                    <span className="font-mono text-sm font-bold text-emerald-400">
                      {config.provider === 'mock' ? '$0.00' : formatUsd(estimate.estimatedCostUsd)}
                    </span>
                  )}
                </div>

                {estimate ? (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      {[
                        ['Duration', formatDuration(estimate.durationSec)],
                        ['Chunks', String(estimate.chunkCount)],
                        ['Frames', String(estimate.estimatedFrames)],
                      ].map(([label, val]) => (
                        <div key={label} className="rounded-lg bg-surface-900/90 border border-white/[0.06] py-2 px-1">
                          <div className="text-[10px] text-slate-500 uppercase">{label}</div>
                          <div className="text-xs font-mono font-semibold text-white mt-0.5">{val}</div>
                        </div>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-500 leading-relaxed">
                      {config.provider === 'mock'
                        ? 'Mock Demo mode incurs zero Gemini API charges.'
                        : estimate.assumptions}
                    </p>
                  </>
                ) : (
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Upload a video in Step 01 to preview chunk count, sampled frames, and estimated cost.
                  </p>
                )}
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!readyToLaunch}
            onClick={handleStart}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-brand-500 to-indigo-500 hover:from-brand-400 hover:to-indigo-400 disabled:from-surface-800 disabled:to-surface-800 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-xl shadow-brand-500/25 ring-1 ring-white/15 disabled:ring-white/5 transition-all transform hover:-translate-y-0.5 disabled:hover:translate-y-0"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Queuing Analysis...
              </>
            ) : (
              <>
                <PlayCircle className="h-4 w-4" />
                Start QC Analysis
              </>
            )}
          </button>

          {!readyToLaunch && !submitting && (
            <p className="text-center text-[11px] text-slate-500">
              {!step1Done
                ? 'Upload a video in Step 01 to enable launch.'
                : 'Add at least one guideline or rule in Step 02.'}
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
