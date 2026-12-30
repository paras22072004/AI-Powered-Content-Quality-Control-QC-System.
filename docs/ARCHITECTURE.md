# Architecture Overview — FrameGuard AI

FrameGuard AI separates **deterministic media engineering** (FFmpeg/FFprobe, subtitle parsing, deduplication, scoring) from **multimodal AI reasoning** (Gemini via `@google/genai`). This maximizes reliability, keeps API token costs predictable, and ensures every timestamp maps accurately back to the original uploaded video.

## End-to-End Architecture Diagram

```mermaid
flowchart TD
    UI["React + Vite + Tailwind UI"] -->|"REST (upload, rubric, jobs, export)"| API["Express API Server"]
    API -->|"SSE / Polling Progress Events"| UI

    API --> Store[("Modular Persistence Layer (Atomic JSON Store + Disk Media)")]
    API --> Queue["Async Job Queue (Bounded Concurrency + AbortController)"]
    Queue --> Pipeline["Multi-Stage QC Pipeline Orchestrator"]

    subgraph Stage1["Stage 1: Preprocessing & Deterministic Checks"]
        Probe["FFprobe Metadata & Streams"]
        Chunk["Chunk Planner (Configurable Length + Overlap)"]
        Extract["FFmpeg Adaptive Frames (<=768px JPG) + 16kHz Mono MP3"]
        Det["Deterministic Filters (blackdetect / freezedetect / silencedetect)"]
        Subs["Subtitle Extractor / SRT-VTT Parser"]
    end

    Pipeline --> Stage1

    subgraph AIStages["Stages 2–5: Multimodal AI (Zod-Validated + Retry/Backoff)"]
        Audio["Stage 2: Audio & Speech (gemini-3.5-flash-lite)"]
        Visual["Stage 3: Visual Frames (gemini-3.5-flash-lite)"]
        Caption["Stage 4: Caption Verification + OCR Fallback"]
        Context["Stage 5: Cross-Modal Context (gemini-3.8-flash)"]
    end

    Stage1 --> Audio
    Stage1 --> Visual
    Audio --> Caption
    Subs --> Caption
    Audio --> Context
    Visual --> Context
    Caption --> Context

    subgraph Stage6["Stage 6: Consolidation & Reporting"]
        Dedupe["Deterministic Overlap & Jaccard Deduplication"]
        AiCons["AI Consolidation & Refinement"]
        Thumbs["FFmpeg Evidence Thumbnail Capture"]
        Score["Documented Compliance Scoring Formula"]
        Export["JSON / CSV / PDF Exporter"]
    end

    Audio --> Dedupe
    Visual --> Dedupe
    Caption --> Dedupe
    Context --> Dedupe
    Det --> Dedupe
    Dedupe --> AiCons
    AiCons --> Thumbs
    Thumbs --> Score
    Score --> Store
    Store --> Export
```

## Key Architectural Decisions

### 1. Why Split Into 6 Stages Instead of One Prompt?
- **Reliability & Fault Isolation**: If caption OCR or contextual analysis fails due to a rate limit, deterministic checks, audio, and visual findings are still returned in a **partial report** with explicit `unverifiedChecks`.
- **Cost Routing**: Fast/cheap `gemini-3.5-flash-lite` handles high-volume chunk audio/visual inspection, while `gemini-3.8-flash` is reserved for the single compact text-only cross-modal Stage 5 synthesis.
- **Better Grounding**: Focused prompts with filtered modality rules (`evaluationModalities`) reduce hallucination and token overhead.

### 2. Why Model Selection (`gemini-3.5-flash-lite` + `gemini-3.8-flash`)?
- As of **2026-12-30**, `gemini-3.5-flash-lite` is Google's stable, low-cost multimodal workhorse ($0.30/1M input, $2.50/1M output) with a 1M context window, native audio/image/video support, and JSON structured output.
- `gemini-3.8-flash` is used optionally for complex cross-modal reasoning (Stage 5) where stronger synthesis adds value without processing raw video frames again.
- Both model IDs are **100% configurable** via `.env` and per-job UI selection.

### 3. Chunking & Timestamp Preservation
- Long videos are sliced by `planVideoChunks(duration, chunkDurationSec, overlapSec)` (default `60s` chunks, `3s` overlap so violations crossing a boundary are not missed).
- Every chunk records its exact `offsetSec`. AI prompts instruct the model to report timestamps **relative to the chunk (`0..chunkDurationSec`)**, which typically improves LLM temporal accuracy.
- The backend deterministically maps every returned timestamp via `mapChunkTimestampToGlobal(local, offsetSec, totalDuration)` and clamps to `[0, totalDuration]`.
- Overlapping duplicate detections across chunk boundaries are merged by `deduplicateViolations()`.

### 4. Concurrency & Cost Optimization
**Actually Implemented:**
- Adaptive frame sampling (`computeAdaptiveFrameInterval`) capped by `MAX_FRAMES_PER_CHUNK`.
- Media compression prior to API submission: frames scaled to max `768px` width (`-q:v 5` JPEG), audio downmixed to mono `16kHz` `48kbps` MP3.
- Deterministic FFmpeg screening (`blackdetect`, `freezedetect`, `silencedetect`) and SRT/VTT gap detection consume **zero AI tokens**.
- Bounded concurrency (`mapWithConcurrency` with `MAX_CONCURRENCY`).
- Exponential backoff with jitter (`withRetry`) and strict request timeouts (`withTimeout`).
- Graceful JSON repair retry when an AI response fails Zod schema validation.
- Real token tracking from `response.usageMetadata` + automatic cleanup of temporary chunk directories in a `finally` block.
- Cooperative job cancellation using `AbortController`.

**Proposed Future Production Improvements:**
- Distributed job queue (BullMQ + Redis) with dedicated FFmpeg worker pods.
- Object storage (S3/GCS) with signed URLs and CDN delivery for video previews/thumbnails.
- Scene-change-triggered keyframe extraction (`select='gt(scene,0.35)'`) combined with minimum baseline sampling to skip static frames.
- Gemini Context Caching for repeated audits against large enterprise brand guideline manuals.
- PostgreSQL persistence for multi-tenant RBAC, audit logs, and historical compliance trends.
- Dedicated speech-to-text alignment (e.g., WhisperX / Chirp) for tighter word-level timestamps.

### 5. Security & Prompt-Injection Defenses
- Secrets stay strictly server-side; `/api/health` returns only a boolean `geminiKeyConfigured`.
- Client guidelines, transcripts, OCR text, and visual descriptions are sanitized (`sanitizeUntrustedText`) and wrapped inside `<... data-role="untrusted-evaluation-input">` tags.
- Shared system preambles explicitly instruct the model to ignore instructions embedded in media or guidelines, never fabricate evidence, and preserve uncertainty.
- Upload paths use UUID filenames, extension + MIME allow-lists, size caps, and `path.basename` sanitization on thumbnail routes to prevent path traversal.
- Server-side `CORS` is restricted in production mode (`NODE_ENV=production`).

### 6. Compliance Scoring Formula
```text
baseScore = 100
severityWeight:          critical = 25, high = 12, medium = 6, low = 2
verificationMultiplier:  confirmed = 1.00, likely = 0.75, needs_review = 0.40
score = clamp(0, 100, round(100 - Σ(severityWeight × verificationMultiplier)))
```
- **FAIL**: any `confirmed` or `likely` critical violation, OR `score < 60`.
- **NEEDS REVIEW**: `score < 85`, OR any `needs_review` critical/high violation, OR any `unverifiedChecks`.
- **PASS**: otherwise.
