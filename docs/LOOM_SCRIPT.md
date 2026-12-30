# Loom Walkthrough Script (4–6 Minutes) — FrameGuard AI

Use this concise, structured script when recording your video walkthrough for Socialvert LLC.

---

## 0:00 – 0:40 | 1. Business Problem
> "Hi Socialvert team! Today I'm walking through **FrameGuard AI**, an end-to-end AI-powered Video Content Quality Control system designed for marketing and social media teams who review high volumes of client video ads.
>
> Manually scrubbing through every campaign cut to verify brand logos, competitor safety, profanity, caption accuracy, restricted claims, and closing CTAs is slow and error-prone. FrameGuard automates first-pass QA while keeping human reviewers firmly in the loop with timestamped evidence."

## 0:40 – 1:30 | 2. Architecture & Technology Decisions
*(Show `docs/ARCHITECTURE.md` Mermaid diagram or briefly tour repo folders)*
> "Instead of dumping an entire raw video into one monolithic prompt, I built a **modular 6-stage pipeline**:
> - **Frontend**: React, Vite, TypeScript, Tailwind CSS, and Recharts.
> - **Backend**: Node.js, Express, Multer, Zod, and an async job queue streaming real progress via **Server-Sent Events (SSE)**.
> - **Media Engine**: FFmpeg and FFprobe handle validation, chunking with overlap, adaptive frame extraction, compressed mono audio, and **zero-cost deterministic checks** (`blackdetect`, `freezedetect`, `silencedetect`).
> - **AI**: Official `@google/genai` SDK using `gemini-3.5-flash-lite` as the cost-effective multimodal default and `gemini-3.8-flash` optionally for text-only Stage 5 cross-modal synthesis.
> - All client guidelines are supplied **dynamically** at runtime — zero hardcoded rules."

## 1:30 – 3:00 | 3. Live Demo: Upload, Dynamic Rubric & Processing
*(Open http://localhost:5173 → Dashboard → New Analysis)*
> "Let's upload our reproducible 24-second test clip (`auraspark_demo_qc.mp4`) created via FFmpeg with intentional violations: a fictional competitor card (`VOLTMAX`), an unsupported claim (`100% GUARANTEED TO CURE FATIGUE`), a 4-second black screen with dead air, and a missing closing CTA.
>
> Immediately on upload, FFprobe validates the container and displays real metadata: duration, resolution, FPS, codecs, and audio availability — plus a live preview.
>
> I'll also attach `sample_captions_with_gaps.srt` with an intentional 10-second gap, and load the AuraSpark preset rubric. Notice users can upload TXT/JSON/PDF briefs, edit rules, set severity and mandatory flags, or extract structured rules with AI.
>
> On the right, we tune chunking and frame sampling, see a **pre-run cost estimate**, and launch the job. Now we watch **real backend SSE progress events** across all stages — no fake loading bars."

## 3:00 – 4:15 | 4. QC Report & Timestamp Navigation
*(Open completed Report page)*
> "Here's the QC workbench:
> - Compliance score with the **explicit documented scoring formula** (Critical=25, High=12, Medium=6, Low=2 × verification multiplier).
> - Recharts severity distribution, run telemetry, and exact API token/cost tracking.
> - Embedded video player with **color-coded violation markers** plotted along the timeline.
> - Clicking any violation card or timeline marker **seeks the video directly to that timestamp** and expands the evidence thumbnail, excerpt, detection method (`deterministic_ffmpeg` vs. AI), qualitative confidence note, and recommended edit correction.
> - Reviewers can filter by severity, category, confidence, and verification status, inspect the clickable transcript, check the **Unverified Checks & Limitations** panel, and export as **JSON, CSV, or PDF**."

## 4:15 – 5:00 | 5. Cost Optimization, Error Handling & Security
> "For cost efficiency, we compress frames to ≤768px JPEGs and audio to mono 16kHz MP3, cap frames per chunk, deduplicate overlapping chunk findings, and run FFmpeg checks locally for free.
>
> For reliability and security: transient retries with exponential backoff, Zod validation with malformed-JSON repair retry, partial reports if one module fails, job cancellation, temp file cleanup, and XML-tag anti-injection delimiters wrapping untrusted rubrics and media text. And API keys never touch the frontend."

## 5:00 – 5:30 | 6. Limitations & Future Improvements
> "Finally, I'm explicit about limitations in `LIMITATIONS.md`: AI confidence isn't calibrated probability, 2-second frame sampling can miss brief flashes, logo detection is zero-shot without reference embeddings, and human sign-off is required for regulated ads. Next steps for enterprise scale would be Redis/BullMQ workers, S3 storage, scene-change keyframes, Gemini context caching, and PostgreSQL multi-tenancy.
>
> Thanks for reviewing!"
