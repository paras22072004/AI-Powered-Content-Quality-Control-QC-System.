import type { ReactNode } from 'react';
import { ShieldCheck, LayoutDashboard, PlusCircle, AlertTriangle } from 'lucide-react';
import type { HealthResponse } from '../types';

interface LayoutProps {
  activeView: 'dashboard' | 'new' | 'processing' | 'report';
  onNavigate: (view: 'dashboard' | 'new') => void;
  health: HealthResponse | null;
  children: ReactNode;
}

export function Layout({ activeView, onNavigate, health, children }: LayoutProps) {
  return (
    <div className="min-h-screen text-slate-100 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#07090e]/80 backdrop-blur-xl">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-3 group focus:outline-none"
          >
            <div className="relative h-9 w-9 rounded-xl bg-gradient-to-br from-brand-500 via-indigo-500 to-teal-400 flex items-center justify-center shadow-lg shadow-brand-500/25 ring-1 ring-white/20 transition group-hover:scale-105">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div className="text-left">
              <div className="text-sm font-bold tracking-tight text-white flex items-center gap-2">
                FrameGuard AI
                <span className="text-[10px] font-mono font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-brand-500/15 text-brand-400 border border-brand-500/30">
                  Studio
                </span>
              </div>
              <div className="text-[11px] text-slate-400">Socialvert Content Quality Control</div>
            </div>
          </button>

          <nav className="flex items-center gap-1.5 p-1 rounded-xl bg-surface-900/80 border border-white/[0.07]">
            <button
              onClick={() => onNavigate('dashboard')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition ${
                activeView === 'dashboard'
                  ? 'bg-white/[0.1] text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Workspace</span>
            </button>
            <button
              onClick={() => onNavigate('new')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeView === 'new'
                  ? 'bg-gradient-to-r from-brand-500 to-indigo-500 text-white shadow-md shadow-brand-500/30'
                  : 'bg-brand-500/90 hover:bg-brand-500 text-white'
              }`}
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>New Analysis</span>
            </button>
          </nav>

          <div className="hidden lg:flex items-center gap-2 text-[11px]">
            {health ? (
              <>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border backdrop-blur-sm ${
                    health.ffmpeg.available
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {health.ffmpeg.available ? (
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-50" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                    </span>
                  ) : (
                    <AlertTriangle className="h-3 w-3" />
                  )}
                  FFmpeg {health.ffmpeg.available ? 'Ready' : 'Missing'}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border backdrop-blur-sm ${
                    health.ai.geminiKeyConfigured
                      ? 'bg-brand-500/10 border-brand-500/25 text-indigo-300'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      health.ai.geminiKeyConfigured ? 'bg-indigo-400' : 'bg-amber-400'
                    }`}
                  />
                  {health.ai.geminiKeyConfigured
                    ? `Gemini Live • ${health.ai.defaultModel}`
                    : 'API Key Unset'}
                </span>
              </>
            ) : (
              <span className="h-6 w-36 rounded-full bg-surface-850/60 animate-pulse" />
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-7 animate-fade-in">
        {children}
      </main>

      <footer className="border-t border-white/[0.06] py-5 text-center text-[11px] text-slate-500">
        <span className="font-medium text-slate-400">FrameGuard AI</span>
        <span className="mx-2 text-slate-700">•</span>
        FFmpeg Deterministic Pre-Screening + Gemini Multimodal QC
        <span className="mx-2 text-slate-700">•</span>
        Human editorial review recommended for regulated campaigns
      </footer>
    </div>
  );
}
