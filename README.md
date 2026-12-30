# FrameGuard AI — Video Content Quality Control System

**Built for Socialvert LLC** | End-to-end multimodal video QA workbench powered by FFmpeg, Node.js/Express, React/TypeScript, and the official Google GenAI SDK (Gemini).

Analyze uploaded videos (MP4, MOV, WebM) against **dynamic, client-specific guidelines** and receive timestamped quality violations with supporting evidence, evidence frame thumbnails, severity levels, qualitative confidence, verification status, actionable edit recommendations, and exportable JSON/CSV/PDF reports.

---

## Key Features

- **Real Video Ingestion & Validation**: Drag-and-drop upload (MP4, MOV, WebM) with FFprobe metadata extraction (duration, size, resolution, FPS, codecs, audio presence, embedded subtitle streams), corrupted-file rejection, configurable size/duration limits, and byte-range preview streaming.
- **Dynamic Client-Specific Rubrics**: Natural-language guidelines, structured rule CRUD (category, severity, mandatory flag, target modalities), TXT/JSON/PDF guideline upload, reusable presets (Ad Campaign, Social Short-Form, Branded Content), and AI-assisted rule extraction when `GEMINI_API_KEY` is configured. Zero hardcoded analysis rules.
- **Modular 6-Stage AI + Deterministic Pipeline**:
  1. **Video Preprocessing & Deterministic Checks** (FFmpeg/FFprobe): Chunking with overlap, adaptive frame sampling, compressed mono 16kHz MP3 extraction, embedded subtitle extraction, `blackdetect`, `freezedetect`, and `silencedetect`.
  2. **Audio & Speech Analysis**: Timestamped transcription (distinguishing confirmed vs. low-confidence/unclear audio), abusive language, restricted claims, spoken CTAs.
  3. **Visual Frame Analysis**: Timestamped frames inspected for brand logos, competitor visibility, on-screen text, visual quality, and end-screen CTAs.
  4. **Caption & Subtitle Verification**: Embedded tracks, uploaded `.SRT`/`.VTT`, deterministic missing-caption gap detection, and burned-in caption OCR fallback. Explicitly marks unverifiable captions instead of hallucinating.
  5. **Contextual Cross-Modal Analysis**: Connects dialogue, visuals, captions, and brand rules to catch contradictions, misleading claims, and missing global requirements.
  6. **Violation Consolidation & Report Generation**: Deterministic deduplication + optional AI consolidation, severity ranking, evidence thumbnail capture, documented compliance scoring formula, and executive summary.
- **Interactive QC Workbench UI**: Dark-theme React + Tailwind dashboard, real **Server-Sent Events (SSE)** pipeline progress stream (with polling fallback), Recharts severity distribution chart, embedded video player with **color-coded violation timeline markers**, click-to-seek finding cards, multi-facet filtering, searchable transcript, and **JSON / CSV / PDF exports**.
- **Prompt-Injection Defense**: Client guidelines, transcripts, and OCR text are sanitized and wrapped inside role-labeled `<untrusted-evaluation-input>` delimiter tags across all version-controlled prompt templates.
- **Honest Provider Separation**: Real Gemini API (`@google/genai`) is the default when `GEMINI_API_KEY` is set. A clearly labeled **Mock Demo Provider** is available strictly for UI preview without an API key; every mock report carries unmistakable warnings and never claims real AI analysis.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 6, TypeScript, Tailwind CSS 3, Recharts, Lucide React |
| Backend | Node.js (>=20), Express 4, TypeScript (`tsx` in dev), Multer, Zod |
| Video Processing | FFmpeg & FFprobe (auto-uses system binaries, `FFMPEG_PATH`, or bundled `ffmpeg-static`/`ffprobe-static`) |
| AI SDK & Models | Official `@google/genai` SDK (`gemini-3.5-flash-lite` default, `gemini-3.8-flash` optional complex model) |
| Reporting | JSON, RFC-4180 CSV, PDF (`pdfkit`) |
| Persistence | Modular file-backed atomic JSON store (`./data/store/`) — zero external DB required |
| Testing | Vitest |

---

## Prerequisites

- **Node.js 20+** and **npm 10+**
- **FFmpeg & FFprobe**: Optional to install globally because `ffmpeg-static` and `ffprobe-static` are installed automatically by `npm install`. To use system binaries instead:
  - macOS: `brew install ffmpeg`
  - Ubuntu/Debian: `sudo apt install ffmpeg`
  - Windows: `winget install Gyan.FFmpeg`
- **Gemini API Key** (for real AI analysis): Obtain a free or paid key at https://aistudio.google.com/apikey.

---

## Setup & Installation

```bash
# 1. Install dependencies (installs server, client, and bundled FFmpeg/FFprobe)
npm install

# 2. Configure environment variables
cp .env.example .env
# Edit .env and paste your GEMINI_API_KEY=your_key_here

# 3. Generate the reproducible synthetic demo video (samples/auraspark_demo_qc.mp4)
npm run generate:sample

# 4. Run development servers (Backend :3001 + Frontend :5173)
npm run dev
```

Open **http://localhost:5173** in your browser.

### Production Build

```bash
npm run build
npm start
# Serves API and built React app from http://localhost:3001
```

---

## Running Tests & Typechecks

```bash
# Typecheck server and client
npm run typecheck

# Run Vitest unit test suite (27 tests across 7 files)
npm test
```

Test coverage includes:
- Timestamp formatting, parsing, clamping, and chunk offset restoration (`tests/timestamp.test.ts`)
- Chunk planning & adaptive frame interval calculation (`tests/chunking.test.ts`)
- Zod schema validation & malformed AI enum recovery (`tests/schema.test.ts`)
- Violation deduplication, interval merging & severity ranking (`tests/deduplication.test.ts`)
- Compliance score formula & recommendation thresholds (`tests/scoring.test.ts`)
- Rubric normalization schemas & prompt-injection sanitization (`tests/rubric.test.ts`)
- SRT/VTT parsing, gap detection & speech-caption overlap (`tests/subtitleParser.test.ts`)

---

## Reproducible Sample Analysis Workflow

1. Run `npm run generate:sample` to create `samples/auraspark_demo_qc.mp4` (24 seconds, H.264/AAC, 960×540 @ 24 fps).
2. Navigate to **New Analysis** in the UI.
3. Upload `samples/auraspark_demo_qc.mp4`.
4. Optionally attach `samples/sample_captions_with_gaps.srt` (contains an intentional 10s caption gap between `00:09.5` and `00:19.5`).
5. Load the preset **"Brand Ad Campaign (AuraSpark Example)"** or upload `samples/aura_brand_rubric.json`.
6. Choose **Gemini Multimodal API** (if `GEMINI_API_KEY` is configured) or **Mock Demo Provider** (to preview the full pipeline + real FFmpeg deterministic checks without an API key).
7. Click **Start QC Analysis**, watch live SSE stage progress, then inspect the **QC Report** and compare against `samples/ground_truth.json`.

---

## Environment Variables

See `.env.example` for the full list:

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3001` | Backend API port |
| `GEMINI_API_KEY` | *(empty)* | Google AI Studio API key (never sent to frontend) |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Primary multimodal model |
| `GEMINI_COMPLEX_MODEL` | `gemini-3.8-flash` | Model for Stage 5 cross-modal context analysis |
| `AI_PROVIDER` | `auto` | `auto`, `gemini`, or `mock` |
| `ALLOW_MOCK_PROVIDER` | `true` | Allows explicit UI opt-in to clearly labeled Mock Demo mode |
| `MAX_UPLOAD_SIZE_MB` | `250` | Multer file size ceiling |
| `MAX_VIDEO_DURATION_SEC` | `900` | Reject videos longer than 15 minutes |
| `CHUNK_DURATION_SEC` | `60` | Default chunk size for long videos |
| `CHUNK_OVERLAP_SEC` | `3` | Overlap window across chunk boundaries |
| `FRAME_INTERVAL_SEC` | `2` | Adaptive frame sampling base interval |
| `MAX_FRAMES_PER_CHUNK` | `24` | Cost guardrail capping frames sent per chunk |
| `MAX_CONCURRENCY` | `2` | Bounded parallel API calls per stage |
| `API_TIMEOUT_MS` | `120000` | Per-request timeout |
| `MAX_RETRIES` | `3` | Transient error retries with exponential backoff |
| `FFMPEG_PATH` / `FFPROBE_PATH` | *(auto)* | Optional override for custom FFmpeg binaries |
| `RETENTION_HOURS` | `24` | Temp file retention window |

---

## REST API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Safe runtime health (FFmpeg status, key configured boolean, limits) |
| `POST` | `/api/videos/upload` | Upload MP4/MOV/WebM (`video` field) & probe metadata |
| `GET` | `/api/videos` | List uploaded videos |
| `GET` | `/api/videos/:videoId` | Get metadata for one video |
| `GET` | `/api/videos/:videoId/stream` | Range-capable video streaming for preview & seeking |
| `GET` | `/api/media/thumbnails/:jobId/:filename` | Serve violation evidence frame thumbnail |
| `GET` | `/api/rubrics/presets` | List reusable preset rubrics |
| `POST` | `/api/rubrics/parse` | Parse TXT/JSON/PDF guideline file |
| `POST` | `/api/rubrics/normalize` | AI-normalize raw guideline text into structured rules |
| `POST` | `/api/jobs/estimate` | Estimate chunks, frames, and approximate API cost |
| `POST` | `/api/jobs` | Create & enqueue a QC analysis job |
| `GET` | `/api/jobs` | List analysis jobs |
| `GET` | `/api/jobs/:jobId` | Fetch current job status/logs |
| `GET` | `/api/jobs/:jobId/events` | Real-time Server-Sent Events (SSE) progress stream |
| `POST` | `/api/jobs/:jobId/cancel` | Cancel queued or running job |
| `DELETE` | `/api/jobs/:jobId` | Delete job and report |
| `GET` | `/api/jobs/:jobId/report` | Retrieve structured QC report |
| `GET` | `/api/jobs/:jobId/report/export?format=json\|csv\|pdf` | Download report export |

---

## Troubleshooting

- **`GEMINI_API_KEY is not configured`**: Add your key to `.env` in the project root and restart the server. Check `/api/health` to verify `geminiKeyConfigured: true`.
- **Upload rejected (`Invalid or unreadable video file`)**: Confirm the file is a valid MP4, MOV, or WebM with a playable video stream.
- **Port already in use**: Change `PORT` in `.env` (and update the proxy target in `client/vite.config.ts` if changing backend dev port).
- **Large video slow to preprocess**: Increase `FRAME_INTERVAL_SEC` (e.g., `3`–`4`s) or lower `MAX_FRAMES_PER_CHUNK` in the Pipeline Configuration panel.

---

## Additional Documentation

- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — Data flow, Mermaid diagram, chunking, cost controls, security & scaling
- [COST_ANALYSIS.md](docs/COST_ANALYSIS.md) — Model pricing source, 30s / 1m / 5m estimates, and cost optimization levers
- [LIMITATIONS.md](docs/LIMITATIONS.md) — Honest engineering limitations, accuracy caveats & human-review requirements
- [LOOM_SCRIPT.md](docs/LOOM_SCRIPT.md) — 4–6 minute hiring-assignment walkthrough script
