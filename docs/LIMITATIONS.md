# Honest Engineering Limitations & Caveats

FrameGuard AI is built to augment human quality assurance teams — **not** replace legal, regulatory, or editorial sign-off. Below are known technical and operational limitations documented transparently.

1. **AI Hallucinations & False Positives/Negatives**
   - Multimodal LLMs can occasionally misread stylized typography, mistake a benign object for a competitor product, or over-flag nuanced humor/sarcasm.
   - Mitigation: Prompts require explicit observable evidence, `verificationStatus` separates deterministic checks from AI guesses, and unsubstantiated/contradictory findings are filtered during Stage 6 consolidation.

2. **Confidence Scores Are Not Calibrated Probabilities**
   - Model-reported `confidenceScore` (0–1) and `confidenceLevel` (`high`/`medium`/`low`) are qualitative heuristics, **not** mathematically calibrated accuracy probabilities. Only deterministic checks (`isDeterministic: true`) carry objective verification.

3. **Adaptive Frame Sampling & Timestamp Precision**
   - Visual analysis examines compressed still frames sampled at `FRAME_INTERVAL_SEC` (default `2s`). Rapid cuts, subliminal flashes, or brief 0.5-second logo overlays occurring between sampled frames can be missed.
   - Timestamp precision for AI visual detections is bounded by the sampling interval (~±1–2s). Decreasing `FRAME_INTERVAL_SEC` improves recall at higher token cost.

4. **Logo & Product Recognition Limitations**
   - Small, angled, heavily motion-blurred, or obscured logos (especially downscaled to `768px` width) may go undetected or be misidentified. Zero-shot brand recognition without reference logo embeddings is less precise than specialized brand-logo detectors.

5. **OCR & Caption Extraction Limitations**
   - Embedded text subtitles and uploaded `.SRT`/`.VTT` tracks are parsed deterministically. When no subtitle track exists, burned-in caption OCR relies on sending up to 8 evenly spaced representative frames to Gemini — fast-changing or low-contrast captions may be partially missed.
   - Whenever captions cannot be reliably extracted or verified, the system explicitly marks `captionVerificationStatus` as `not_verifiable` or `partially_verifiable` instead of inventing caption violations.

6. **Audio Ambiguity & Missing Speech-to-Text Alignment**
   - Background music, overlapping speakers, accents, or heavy compression can cause transcription errors. Gemini provides segment-level timestamps rather than forced phoneme/word-level alignment. Unclear segments are flagged `isUnclear: true` rather than fabricating dialogue.

7. **API Costs & Quota Variability**
   - Live Gemini API pricing, rate limits, and promotional tiers change over time. Cost estimates shown prior to execution are **heuristics**; actual billed usage depends on exact image/audio tokenization reported by Google's `usageMetadata`.

8. **Unsupported Formats & Codecs**
   - Only MP4, MOV, and WebM uploads are accepted. DRM-protected streams, proprietary NLE formats (ProRes RAW/R3D), or corrupted containers are rejected during FFprobe inspection. Browser `<video>` preview compatibility also depends on the client browser's codec support (H.264/AAC MP4 is universally supported).

9. **Local Storage & Single-Node Queue**
   - The default MVP uses an atomic JSON file store and an in-process job queue suitable for evaluation and low-volume team usage. Multi-user enterprise deployment requires PostgreSQL, Redis/BullMQ, S3/GCS, authentication, and RBAC.

10. **Privacy & Third-Party API Data Processing**
    - When using the real Gemini API, extracted audio clips and compressed video frames are transmitted to Google's API endpoints for inference. Review your Google Cloud / AI Studio data-processing tier terms (paid tier vs. free tier) before analyzing confidential, unreleased, or regulated client media.

11. **Measured Ground-Truth Benchmark (Initial Run — 2026-12-30)**
    - On the synthetic `samples/auraspark_demo_qc.mp4` clip (`24s`, `960×540`), the live Gemini + FFmpeg pipeline (`rpt-1b15329f-7`) detected **all 7/7 intentional test violations** (`VOLTMAX` competitor card, `100% GUARANTEED TO CURE FATIGUE` claim, 10s SRT caption gap, harsh text, missing end CTA, black frames, and silence). However, synthetic title-card video is far easier than real-world UGC/broadcast footage; this single smoke test is **not** a general accuracy benchmark.
