# Cost Analysis — FrameGuard AI

## Pricing Source & Verification Date

- **Source**: Official Google Gemini API Pricing documentation — https://ai.google.dev/gemini-api/docs/pricing
- **Verified Date**: `2026-12-30`
- **Important Note**: Pricing changes over time; verify live rates before production budgeting.

| Model | Role | Input ($ / 1M tokens) | Output ($ / 1M tokens) | Cache Read ($ / 1M) | Notes |
|---|---|---|---|---|---|
| `gemini-3.5-flash-lite` | Default primary model (Audio, Visual, Caption, Consolidation, Summary) | **$0.30** | **$2.50** | $0.03 | Unified multimodal token pricing (text/image/video/audio). |
| `gemini-3.8-flash` | Optional complex model (Stage 5 Cross-Modal Context) | **$0.75** *(promo through 2026-12-31)* | **$3.75** *(promo through 2026-12-31)* | $0.075 | **Scheduled standard rate from 2027-01-01**: $1.50 input / $7.50 output. |

---

## Estimation Assumptions (Implemented in `server/src/utils/costEstimator.ts`)

| Assumption | Value | Notes |
|---|---|---|
| Chunk duration | `60s` (`3s` overlap) | Reduces boundary misses |
| Frame sampling interval | `2.0s` (capped at `24` frames/chunk) | Adaptive interval automatically widens for longer chunks |
| Estimated image tokens/frame | `~1,100` tokens | **Calibrated from live `usageMetadata` (2026-12-30)**: 12 frames (`≤768px` JPEG) + prompt overhead consumed `14,909` prompt tokens (~`1,150`/frame). Previously estimated at `258`, which undercounted visual tokens by ~4.5×. |
| Estimated audio tokens/sec | `~32` tokens/sec | Standard Gemini audio tokenization heuristic (`24s` clip + prompt overhead measured `1,995` prompt tokens). |
| Prompt + rubric overhead | `~1,100` tokens/stage | Scales with rubric rule count |
| Output tokens/stage | `~1,000` tokens/stage | Includes JSON response & thinking tokens if enabled |

> **Formula**:  
> `Estimated Cost = (InputTokens / 1,000,000 × InputRate) + (OutputTokens / 1,000,000 × OutputRate)`

---

## Estimated Per-Video Cost (`gemini-3.5-flash-lite` Primary, All Stages Enabled)

| Video Length | Chunks | Frames (at 2s interval, cap 24/chunk) | Est. Input Tokens | Est. Output Tokens | Est. Cost (`gemini-3.5-flash-lite`) | Est. Cost (`gemini-3.8-flash` Promo) |
|---|---|---|---|---|---|---|
| **30 seconds** | 1 | 15 | ~8,430 | ~3,600 | **~$0.0115** | ~$0.0198 |
| **1 minute** | 1 | 24 *(capped)* | ~11,712 | ~3,600 | **~$0.0125** | ~$0.0223 |
| **5 minutes** | 6 *(57s step)* | ~144 | ~58,352 | ~21,600 | **~$0.0715** | ~$0.1248 |

*Note: Figures above are **analytical estimates** computed from our documented token assumptions. Because Stage 5 uses `gemini-3.8-flash` only for compact text observations (no frames/audio), adding it changes 5-minute totals by less than ~$0.006 under promo rates (or ~$0.012 at 2027-01-01 standard rates). Exact per-run costs must be read from the report's **Run Telemetry & Cost** panel, which uses real `response.usageMetadata` values.*

---

## Actual Measured Usage (Live Gemini API Run — 2026-12-30)

Measured against `samples/auraspark_demo_qc.mp4` (`24s`, `12` frames @ `2s` interval, `1` chunk, `samples/aura_brand_rubric.json`, `samples/sample_captions_with_gaps.srt`) in report `rpt-1b15329f-7`:

| Stage | Model | Calls | Input Tokens | Output Tokens | Measured Cost (USD) |
|---|---|---:|---:|---:|---:|
| `audio_analysis` | `gemini-3.5-flash-lite` | 1 | 1,995 | 292 | $0.00133 |
| `visual_analysis` | `gemini-3.5-flash-lite` | 1 | 14,909 | 1,699 | $0.00872 |
| `caption_analysis` | `gemini-3.5-flash-lite` | 1 | 1,515 | 508 | $0.00172 |
| `contextual_analysis` | `gemini-3.8-flash` | *(failed: 503 UNAVAILABLE)* | — | — | — |
| `consolidation` | `gemini-3.5-flash-lite` | 1 | 2,848 | 1,350 | $0.00423 |
| `report_summary` | `gemini-3.5-flash-lite` | 1 | 1,105 | 275 | $0.00102 |
| **Total Measured** | | **5** | **22,372** | **4,124** | **$0.01702** |

### Estimated vs. Actual Variance Discovery
- Our initial pre-calibration heuristic (`258` tok/frame) estimated `~$0.0115` for a 30s video, whereas the actual 24s run billed **`$0.01702`** (`+48%` higher) because high-resolution frames (`≤768px`) tokenized at `~1,150` tokens/frame instead of `258`.
- Based on this real measurement, `server/src/config/pricing.ts` was recalibrated to `1,100` tokens/frame and `1,100` overhead tokens/stage.
- **Note**: Updated estimates for `30s` / `1m` / `5m` videos scale upward accordingly (~`$0.018–0.022` for 30s, ~`$0.029–0.035` for 1m, ~`$0.14–0.18` for 5m on `gemini-3.5-flash-lite`). On a second full 7/7-stage live run (`rpt-1724fe64-6`, where Stage 5 `gemini-3.8-flash` succeeded and 2 malformed-JSON repair retries fired), total measured usage was **8 calls, `35,269` tokens, `$0.035996`** — showing that `gemini-3.8-flash` output/thinking tokens (`4,003` output tokens across Stage 5 + repair) account for nearly half of total cost when enabled. Always confirm real billed usage via `response.usageMetadata` and your Google AI Studio billing dashboard.

---

## Practical Cost-Reduction Strategies

### Already Implemented
1. **Deterministic Pre-Screening**: FFmpeg `blackdetect`, `freezedetect`, `silencedetect`, and SRT/VTT gap detection run locally at **$0 API cost**.
2. **Adaptive Frame Sampling & Hard Caps**: `FRAME_INTERVAL_SEC` + `MAX_FRAMES_PER_CHUNK` prevent token explosions on long videos.
3. **Aggressive Media Compression**: Frames resized to `≤768px` JPEG (`-q:v 5`) and audio compressed to mono `16kHz` `48kbps` MP3 before upload.
4. **Tiered Model Routing**: Cost-effective `gemini-3.5-flash-lite` for heavy multimodal stages; stronger model reserved only for text-only Stage 5 synthesis.
5. **No Duplicate Media Resends**: Audio and frame chunks are sent only once per modality stage; Stage 5 & 6 operate exclusively on compact text summaries.

### Proposed Future Optimizations
1. **Scene-Change Keyframe Filtering**: Skip nearly identical static slides/talking-head frames while guaranteeing baseline coverage.
2. **Gemini Context Caching**: Cache large recurring client brand manuals (90% cache-read discount: `$0.03/1M` on `gemini-3.5-flash-lite`).
3. **Batch API Mode**: For non-urgent overnight archive audits, Google's Batch API typically offers ~50% lower input/output rates.
4. **Skip Audio/Caption AI Stages Dynamically**: Auto-skip Stage 2 when FFprobe detects no audio stream *(already implemented!)* and skip OCR frames when a verified SRT/VTT track covers the full timeline *(already implemented!)*.
