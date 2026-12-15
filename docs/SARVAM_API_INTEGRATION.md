# Sarvam AI Integration Guide — NHAA

All Sarvam AI requests originate strictly from the Node.js/Express backend via [`backend/src/services/sarvamService.js`](../backend/src/services/sarvamService.js). The API key is stored only in `backend/.env` (`SARVAM_API_KEY`) and is never exposed to the React frontend.

## 1. Authentication

Every outbound call attaches:
```http
api-subscription-key: <SARVAM_API_KEY>
```

## 2. Speech-to-Text (`saaras:v4`)

- **Endpoint:** `POST https://api.sarvam.ai/speech-to-text` (`multipart/form-data`)
- **Fields:**
  - `file`: Audio blob (16 kHz mono WAV produced by the browser recorder, or WebM/OGG fallback)
  - `model`: `saaras:v4`
  - `mode`: `transcribe` (preserves the victim's original spoken language script)
  - `language_code`: `mr-IN` (Marathi), `hi-IN` (Hindi), or `en-IN` (English)
  - `timestamp_granularity`: `word`
- **Uncertainty Flagging:**
  - If `language_probability < 0.72`, transcript length < 4 characters, or audio payload < 2.5 KB, NHAA automatically marks `needs_verification = true` with an `uncertainty_reason` for human therapist review.

## 3. Translation (`sarvam-translate:v1`)

- **Endpoint:** `POST https://api.sarvam.ai/translate` (`application/json`)
- **Payload:**
  ```json
  {
    "input": "<victim statement in Marathi or Hindi>",
    "source_language_code": "mr-IN",
    "target_language_code": "en-IN",
    "model": "sarvam-translate:v1",
    "mode": "formal"
  }
  ```
- **Data Separation:**
  - Original text is saved immutably in `transcript_segments.original_text`.
  - Translated text is stored separately in `transcript_segments.english_translation` with `translation_model = 'sarvam-translate:v1'`.
  - Long text (> 1,800 characters) is automatically chunked on sentence boundaries.

## 4. Text-to-Speech (`bulbul:v4-flash`)

- **Endpoint:** `POST https://api.sarvam.ai/text-to-speech` (`application/json`)
- **Payload:**
  ```json
  {
    "text": "<therapist-approved guidance prompt>",
    "target_language_code": "mr-IN",
    "model": "bulbul:v4-flash",
    "speaker": "anushka_mr_companion",
    "pace": 0.95
  }
  ```
- **Usage:** Speaks therapist-approved guidance prompts in the victim's chosen language when requested on the Victim Support Portal.

## 5. Error Handling & Fallback Policy

- Missing `SARVAM_API_KEY` throws HTTP `503` (`SARVAM_KEY_MISSING`) by default so production deployments fail safely and transparently.
- For offline UI evaluations without a live key, setting `SARVAM_DEMO_FALLBACK=true` returns clearly labeled synthetic fallback responses (`isDemoFallback: true`).
