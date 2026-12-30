import { useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Upload,
  Sparkles,
  Loader2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  type ClientRubric,
  type Modality,
  type RubricRule,
  type RuleCategory,
  type Severity,
} from '../types';
import { api } from '../services/api';
import { SeverityBadge } from './SeverityBadge';

interface RubricEditorProps {
  presets: ClientRubric[];
  rubric: ClientRubric;
  geminiKeyConfigured: boolean;
  onChange: (rubric: ClientRubric) => void;
}

const ALL_CATEGORIES = Object.keys(CATEGORY_LABELS) as RuleCategory[];
const ALL_MODALITIES: Modality[] = ['visual', 'audio', 'caption', 'contextual', 'technical'];

const SEV_DOT: Record<Severity, string> = {
  critical: 'bg-rose-500',
  high: 'bg-orange-400',
  medium: 'bg-amber-400',
  low: 'bg-sky-400',
};

export function RubricEditor({ presets, rubric, geminiKeyConfigured, onChange }: RubricEditorProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [normalizing, setNormalizing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleLoadPreset = (presetId: string) => {
    const found = presets.find((p) => p.id === presetId);
    if (found) {
      onChange(JSON.parse(JSON.stringify(found)) as ClientRubric);
      setExpandedIds(new Set()); // keep freshly loaded preset clean & collapsed
      setStatusMsg(`Loaded preset "${found.name}" (${found.rules.length} rules).`);
      setErrorMsg(null);
    }
  };

  const handleUploadGuideline = async (file: File) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.parseGuidelineFile(file);
      if (res.parsedRubric) {
        onChange(res.parsedRubric);
        setExpandedIds(new Set());
        setStatusMsg(`Imported JSON rubric "${res.parsedRubric.name}".`);
      } else {
        onChange({
          ...rubric,
          naturalLanguageGuidelines: [rubric.naturalLanguageGuidelines.trim(), res.text]
            .filter(Boolean)
            .join('\n\n'),
        });
        setStatusMsg(`Imported text from ${res.fileType.toUpperCase()} guideline file.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse guideline file.');
    }
  };

  const handleNormalize = async () => {
    if (!rubric.naturalLanguageGuidelines.trim()) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setNormalizing(true);
    try {
      const out = await api.normalizeGuidelines(
        rubric.naturalLanguageGuidelines,
        rubric.brandContext ? JSON.stringify(rubric.brandContext) : undefined
      );
      onChange({
        ...rubric,
        rules: [...rubric.rules, ...out.rules],
        brandContext: {
          ...rubric.brandContext,
          ...out.extractedBrandContext,
        },
      });
      setStatusMsg(
        `Extracted ${out.rules.length} structured rule(s)${out.ambiguities.length ? ` (${out.ambiguities.length} ambiguity note(s))` : ''}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Normalization failed.');
    } finally {
      setNormalizing(false);
    }
  };

  const addRule = () => {
    const id = `rule-${Date.now().toString(36)}`;
    const newRule: RubricRule = {
      id,
      title: 'New quality rule',
      description: 'Describe what must or must not appear in the video.',
      category: 'custom',
      severity: 'medium',
      mandatory: true,
      evaluationModalities: ['visual', 'audio', 'contextual'],
    };
    onChange({ ...rubric, rules: [newRule, ...rubric.rules] });
    setExpandedIds((prev) => new Set(prev).add(id));
  };

  const updateRule = (idx: number, patch: Partial<RubricRule>) => {
    const next = [...rubric.rules];
    next[idx] = { ...next[idx], ...patch };
    onChange({ ...rubric, rules: next });
  };

  const toggleModality = (idx: number, mod: Modality) => {
    const current = rubric.rules[idx].evaluationModalities;
    const next = current.includes(mod)
      ? current.length > 1
        ? current.filter((m) => m !== mod)
        : current
      : [...current, mod];
    updateRule(idx, { evaluationModalities: next });
  };

  const removeRule = (idx: number) => {
    const targetId = rubric.rules[idx].id;
    onChange({ ...rubric, rules: rubric.rules.filter((_, i) => i !== idx) });
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.delete(targetId);
      return next;
    });
  };

  return (
    <div className="glass-panel rounded-2xl overflow-hidden divide-y divide-white/[0.06]">
      {/* Band 1: Preset & Import Bar */}
      <div className="px-5 py-4 bg-white/[0.015] flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-400">
          Pick a preset, import a brief (<span className="text-slate-300">TXT / JSON / PDF</span>), or craft custom rules below.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) handleLoadPreset(e.target.value);
              e.target.value = '';
            }}
            className="input-surface text-xs rounded-xl px-3 py-2 cursor-pointer"
          >
            <option value="">Load Preset Rubric...</option>
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="text-xs font-medium px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.09] text-slate-100 flex items-center gap-1.5 transition"
          >
            <Upload className="h-3.5 w-3.5 text-teal-300" />
            Import File
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.json,.pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadGuideline(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Band 2: Identity & Natural-Language Brief */}
      <div className="p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Rubric Name
            </label>
            <input
              type="text"
              value={rubric.name}
              onChange={(e) => onChange({ ...rubric, name: e.target.value })}
              className="input-surface w-full rounded-xl px-3.5 py-2.5 text-xs font-medium"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Client / Brand Name
            </label>
            <input
              type="text"
              value={rubric.clientName}
              onChange={(e) => onChange({ ...rubric, clientName: e.target.value })}
              className="input-surface w-full rounded-xl px-3.5 py-2.5 text-xs font-medium"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Campaign Brief / Natural-Language Guidelines
            </label>
            <button
              type="button"
              disabled={normalizing || !geminiKeyConfigured || !rubric.naturalLanguageGuidelines.trim()}
              onClick={handleNormalize}
              title={!geminiKeyConfigured ? 'Requires GEMINI_API_KEY configured' : 'Convert text into structured rules using Gemini'}
              className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-brand-500/15 text-indigo-300 border border-brand-500/30 hover:bg-brand-500/25 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 transition"
            >
              {normalizing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
              Extract Rules with AI
            </button>
          </div>
          <textarea
            rows={3}
            value={rubric.naturalLanguageGuidelines}
            onChange={(e) => onChange({ ...rubric, naturalLanguageGuidelines: e.target.value })}
            placeholder="Describe brand rules, competitor names, restricted claims, tone, or closing CTA requirements..."
            className="input-surface w-full rounded-xl px-3.5 py-2.5 text-xs leading-relaxed resize-y"
          />
        </div>

        {statusMsg && (
          <div className="text-xs px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="text-xs px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {errorMsg}
          </div>
        )}
      </div>

      {/* Band 3: Clean Collapsible Structured Rules */}
      <div className="p-5 space-y-3.5 bg-surface-950/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-white">Structured Rules</span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.09] text-slate-300">
              {rubric.rules.length}
            </span>
            <span className="text-[11px] text-slate-500 hidden sm:inline">• Click any rule to edit</span>
          </div>
          <button
            type="button"
            onClick={addRule}
            className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-brand-500 text-white flex items-center gap-1.5 border border-white/[0.1] hover:border-brand-400 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Rule
          </button>
        </div>

        {rubric.rules.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/[0.1] py-8 px-4 text-center text-xs text-slate-400">
            No structured rules yet. Load a preset, click <strong className="text-slate-200">Extract Rules with AI</strong>, or add one manually.
          </div>
        ) : (
          <div className="space-y-2.5">
            {rubric.rules.map((rule, idx) => {
              const isOpen = expandedIds.has(rule.id);
              return (
                <div
                  key={rule.id}
                  className={`rounded-xl border transition-all duration-150 overflow-hidden ${
                    isOpen
                      ? 'bg-surface-900 border-brand-500/45 shadow-lg shadow-brand-500/5'
                      : 'bg-surface-900/70 border-white/[0.07] hover:border-white/[0.14]'
                  }`}
                >
                  {/* Collapsed Clean Summary Row */}
                  <div
                    onClick={() => toggleExpand(rule.id)}
                    className="px-4 py-3 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`h-2 w-2 rounded-full shrink-0 ${SEV_DOT[rule.severity]}`} />
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-white truncate">
                          {rule.title || 'Untitled rule'}
                        </div>
                        {!isOpen && (
                          <div className="text-[11px] text-slate-400 truncate mt-0.5 max-w-lg">
                            {rule.description}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="hidden sm:inline-flex text-[10px] px-2 py-0.5 rounded-md bg-white/[0.05] text-slate-300 border border-white/[0.08]">
                        {CATEGORY_LABELS[rule.category]}
                      </span>
                      <SeverityBadge severity={rule.severity} />
                      {rule.mandatory && (
                        <span className="hidden md:inline-flex text-[10px] px-1.5 py-0.5 rounded-md bg-brand-500/15 text-indigo-300 border border-brand-500/25 font-medium">
                          Required
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeRule(idx);
                        }}
                        className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                        aria-label="Delete rule"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <span className="text-slate-400 pl-0.5">
                        {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </span>
                    </div>
                  </div>

                  {/* Expanded Rule Editor */}
                  {isOpen && (
                    <div className="px-4 pb-4 pt-3 border-t border-white/[0.06] bg-surface-950/55 space-y-3.5 animate-fade-in">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-6 space-y-1">
                          <label className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                            Rule Title
                          </label>
                          <input
                            type="text"
                            value={rule.title}
                            onChange={(e) => updateRule(idx, { title: e.target.value })}
                            className="input-surface w-full rounded-lg px-3 py-2 text-xs font-medium"
                          />
                        </div>
                        <div className="sm:col-span-4 space-y-1">
                          <label className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                            Category
                          </label>
                          <select
                            value={rule.category}
                            onChange={(e) => updateRule(idx, { category: e.target.value as RuleCategory })}
                            className="input-surface w-full rounded-lg px-2.5 py-2 text-xs"
                          >
                            {ALL_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {CATEGORY_LABELS[c]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2 space-y-1">
                          <label className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                            Severity
                          </label>
                          <select
                            value={rule.severity}
                            onChange={(e) => updateRule(idx, { severity: e.target.value as Severity })}
                            className="input-surface w-full rounded-lg px-2.5 py-2 text-xs"
                          >
                            <option value="critical">Critical</option>
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                          Evaluation Criteria
                        </label>
                        <textarea
                          rows={2}
                          value={rule.description}
                          onChange={(e) => updateRule(idx, { description: e.target.value })}
                          className="input-surface w-full rounded-lg px-3 py-2 text-xs leading-relaxed"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] uppercase tracking-wider text-slate-500 mr-1">
                            Modalities:
                          </span>
                          {ALL_MODALITIES.map((mod) => {
                            const active = rule.evaluationModalities.includes(mod);
                            return (
                              <button
                                key={mod}
                                type="button"
                                onClick={() => toggleModality(idx, mod)}
                                className={`px-2 py-0.5 rounded-md text-[10px] font-medium border transition ${
                                  active
                                    ? 'bg-brand-500/20 border-brand-500/40 text-indigo-300'
                                    : 'bg-surface-900 border-white/[0.08] text-slate-500 hover:text-slate-300'
                                }`}
                              >
                                {mod}
                              </button>
                            );
                          })}
                        </div>
                        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={rule.mandatory}
                            onChange={(e) => updateRule(idx, { mandatory: e.target.checked })}
                            className="rounded border-white/20 bg-surface-900 text-brand-500 focus:ring-brand-500/30"
                          />
                          Mandatory rule
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
