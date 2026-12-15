import { env, hasRealSarvamKey } from '../config/env.js';

export class SarvamApiError extends Error {
  constructor(message, statusCode = 502, code = 'SARVAM_API_ERROR', details = null) {
    super(message);
    this.name = 'SarvamApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

let customFetch = null;
export function setSarvamFetch(fn) {
  customFetch = fn;
}

function getFetch() {
  return customFetch || globalThis.fetch;
}

const SUPPORTED_LANGUAGES = new Set(['mr-IN', 'hi-IN', 'en-IN']);

export function validateLanguageCode(languageCode) {
  if (!SUPPORTED_LANGUAGES.has(languageCode)) {
    throw new SarvamApiError(
      `Unsupported language code "${languageCode}". Supported: mr-IN, hi-IN, en-IN.`,
      400,
      'UNSUPPORTED_LANGUAGE'
    );
  }
}

function ensureApiKeyOrFallback() {
  if (hasRealSarvamKey()) {
    return { live: true };
  }
  if (env.sarvamDemoFallback) {
    return { live: false };
  }
  throw new SarvamApiError(
    'SARVAM_API_KEY is not configured in backend/.env. Live Sarvam AI processing requires a valid API key.',
    503,
    'SARVAM_KEY_MISSING'
  );
}

function assessTranscriptionUncertainty({ transcript, languageProbability, audioByteLength }) {
  const trimmed = (transcript || '').trim();
  const reasons = [];

  if (!trimmed) {
    reasons.push('Empty or inaudible speech segment returned by STT.');
  } else if (trimmed.length < 4) {
    reasons.push('Very short utterance; verify word accuracy.');
  }

  if (typeof languageProbability === 'number' && languageProbability < 0.72) {
    reasons.push(`Low language/audio confidence score (${Math.round(languageProbability * 100)}%).`);
  }

  if (typeof audioByteLength === 'number' && audioByteLength < 2500) {
    reasons.push('Short audio clip (<2.5 KB); check for clipping.');
  }

  if (/\[inaudible\]|\?\?\?|unclear/i.test(trimmed)) {
    reasons.push('Transcript contains uncertainty markers.');
  }

  return {
    needsVerification: reasons.length > 0,
    uncertaintyReason: reasons.length > 0 ? reasons.join(' ') : null,
  };
}

function chunkTextForTranslation(text, maxLen = 1800) {
  if (text.length <= maxLen) return [text];
  const sentences = text.split(/(?<=[.!?।])\s+/);
  const chunks = [];
  let current = '';

  for (const sentence of sentences) {
    if ((current + ' ' + sentence).trim().length > maxLen) {
      if (current) chunks.push(current.trim());
      if (sentence.length > maxLen) {
        for (let i = 0; i < sentence.length; i += maxLen) {
          chunks.push(sentence.slice(i, i + maxLen));
        }
        current = '';
      } else {
        current = sentence;
      }
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

/**
 * Speech-to-Text via Sarvam AI Saaras v4 (saaras:v4).
 * Preserves the original spoken language (mode='transcribe').
 */
export async function transcribeSpeech({
  audioBuffer,
  mimeType = 'audio/wav',
  originalName = 'recording.wav',
  languageCode = 'mr-IN',
}) {
  validateLanguageCode(languageCode);

  if (!audioBuffer || audioBuffer.length === 0) {
    throw new SarvamApiError('Audio file is empty.', 400, 'EMPTY_AUDIO');
  }

  const keyState = ensureApiKeyOrFallback();
  if (!keyState.live) {
    const demoTranscripts = {
      'mr-IN': 'मला मदत हवी आहे. काल संध्याकाळी मला धमकी देण्यात आली होती आणि मी सध्या सुरक्षित ठिकाणी आहे.',
      'hi-IN': 'मुझे मदद चाहिए। कल शाम मुझे धमकी दी गई थी और मैं अभी एक सुरक्षित स्थान पर हूँ।',
      'en-IN': 'I need support. I received a threat yesterday evening and I am currently in a safe place.',
    };
    const transcript = demoTranscripts[languageCode];
    return {
      requestId: `demo-stt-${Date.now()}`,
      transcript,
      detectedLanguage: languageCode,
      confidenceScore: 0.89,
      words: [],
      model: `${env.sarvamSttModel} (demo-fallback)`,
      needsVerification: true,
      uncertaintyReason: 'Generated in SARVAM_DEMO_FALLBACK mode; verify with live Sarvam AI key in production.',
      isDemoFallback: true,
    };
  }

  const form = new FormData();
  const blob = new Blob([audioBuffer], { type: mimeType || 'audio/wav' });
  form.append('file', blob, originalName || 'recording.wav');
  form.append('model', env.sarvamSttModel);
  form.append('mode', 'transcribe');
  form.append('language_code', languageCode);
  form.append('timestamp_granularity', 'word');

  const fetchFn = getFetch();
  let response;
  try {
    response = await fetchFn(`${env.sarvamBaseUrl}/speech-to-text`, {
      method: 'POST',
      headers: {
        'api-subscription-key': env.sarvamApiKey,
      },
      body: form,
      signal: AbortSignal.timeout(30000),
    });
  } catch (err) {
    throw new SarvamApiError(
      `Failed to reach Sarvam Speech-to-Text service: ${err.message}`,
      504,
      'SARVAM_NETWORK_ERROR'
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new SarvamApiError(
      payload?.error?.message || payload?.message || `Sarvam STT returned HTTP ${response.status}`,
      response.status >= 400 && response.status < 500 ? 400 : 502,
      'SARVAM_STT_FAILED',
      payload
    );
  }

  const transcript = payload?.transcript || '';
  const confidenceScore =
    typeof payload?.language_probability === 'number' ? Number(payload.language_probability) : null;
  const uncertainty = assessTranscriptionUncertainty({
    transcript,
    languageProbability: confidenceScore,
    audioByteLength: audioBuffer.length,
  });

  return {
    requestId: payload?.request_id || null,
    transcript,
    detectedLanguage: payload?.language_code || languageCode,
    confidenceScore,
    words: Array.isArray(payload?.words) ? payload.words : [],
    model: env.sarvamSttModel,
    needsVerification: uncertainty.needsVerification,
    uncertaintyReason: uncertainty.uncertaintyReason,
    isDemoFallback: false,
  };
}

/**
 * Text Translation via Sarvam Translate (sarvam-translate:v1).
 * Preserves source text separately and translates to English when requested.
 */
export async function translateText({
  text,
  sourceLanguageCode,
  targetLanguageCode = 'en-IN',
}) {
  if (!text || !text.trim()) {
    return {
      translatedText: '',
      model: env.sarvamTranslateModel,
      skippedTranslation: true,
      requestId: null,
      isDemoFallback: false,
    };
  }

  if (sourceLanguageCode === targetLanguageCode) {
    return {
      translatedText: text,
      model: 'none (source already target language)',
      skippedTranslation: true,
      requestId: null,
      isDemoFallback: false,
    };
  }

  const keyState = ensureApiKeyOrFallback();
  if (!keyState.live) {
    return {
      translatedText: `[Demo Translation from ${sourceLanguageCode}] I need support. I received a threat yesterday evening and I am currently in a safe place.`,
      model: `${env.sarvamTranslateModel} (demo-fallback)`,
      skippedTranslation: false,
      requestId: `demo-tr-${Date.now()}`,
      isDemoFallback: true,
    };
  }

  const chunks = chunkTextForTranslation(text.trim(), 1800);
  const translatedChunks = [];
  let lastRequestId = null;
  const fetchFn = getFetch();

  for (const chunk of chunks) {
    let response;
    try {
      response = await fetchFn(`${env.sarvamBaseUrl}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': env.sarvamApiKey,
        },
        body: JSON.stringify({
          input: chunk,
          source_language_code: sourceLanguageCode || 'auto',
          target_language_code: targetLanguageCode,
          model: env.sarvamTranslateModel,
          mode: 'formal',
        }),
        signal: AbortSignal.timeout(25000),
      });
    } catch (err) {
      throw new SarvamApiError(
        `Failed to reach Sarvam Translate service: ${err.message}`,
        504,
        'SARVAM_NETWORK_ERROR'
      );
    }

    let payload;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok) {
      throw new SarvamApiError(
        payload?.error?.message || payload?.message || `Sarvam Translate returned HTTP ${response.status}`,
        response.status >= 400 && response.status < 500 ? 400 : 502,
        'SARVAM_TRANSLATE_FAILED',
        payload
      );
    }

    lastRequestId = payload?.request_id || lastRequestId;
    translatedChunks.push(payload?.translated_text || '');
  }

  return {
    translatedText: translatedChunks.join(' ').trim(),
    model: env.sarvamTranslateModel,
    skippedTranslation: false,
    requestId: lastRequestId,
    isDemoFallback: false,
  };
}

/**
 * Voice Synthesis via Sarvam AI Bulbul v4 (bulbul:v4-flash).
 * Speaks therapist-approved guidance prompts in victim's chosen language.
 */
export async function synthesizeSpeech({ text, languageCode = 'mr-IN', speakerOverride = null }) {
  validateLanguageCode(languageCode);

  if (!text || !text.trim()) {
    throw new SarvamApiError('Text for speech synthesis cannot be empty.', 400, 'EMPTY_TTS_TEXT');
  }

  const keyState = ensureApiKeyOrFallback();
  const speaker = speakerOverride || env.sarvamSpeakers[languageCode] || 'simran_en_customer';

  if (!keyState.live) {
    return {
      requestId: `demo-tts-${Date.now()}`,
      audioBase64: null,
      mimeType: 'audio/wav',
      model: `${env.sarvamTtsModel} (demo-fallback)`,
      speaker,
      isDemoFallback: true,
      message: 'SARVAM_DEMO_FALLBACK active: configure SARVAM_API_KEY for live Bulbul v4 audio playback.',
    };
  }

  const clippedText = text.trim().slice(0, 2400);
  const fetchFn = getFetch();
  let response;

  try {
    response = await fetchFn(`${env.sarvamBaseUrl}/text-to-speech`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': env.sarvamApiKey,
      },
      body: JSON.stringify({
        text: clippedText,
        target_language_code: languageCode,
        model: env.sarvamTtsModel,
        speaker,
        pace: 0.95,
      }),
      signal: AbortSignal.timeout(25000),
    });
  } catch (err) {
    throw new SarvamApiError(
      `Failed to reach Sarvam Text-to-Speech service: ${err.message}`,
      504,
      'SARVAM_NETWORK_ERROR'
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new SarvamApiError(
      payload?.error?.message || payload?.message || `Sarvam TTS returned HTTP ${response.status}`,
      response.status >= 400 && response.status < 500 ? 400 : 502,
      'SARVAM_TTS_FAILED',
      payload
    );
  }

  const audioBase64 = Array.isArray(payload?.audios) ? payload.audios[0] : null;
  if (!audioBase64) {
    throw new SarvamApiError('Sarvam TTS returned no audio output.', 502, 'SARVAM_TTS_EMPTY');
  }

  return {
    requestId: payload?.request_id || null,
    audioBase64,
    mimeType: 'audio/wav',
    model: env.sarvamTtsModel,
    speaker,
    isDemoFallback: false,
  };
}

export function getSarvamHealthStatus() {
  return {
    configured: hasRealSarvamKey(),
    demoFallbackEnabled: env.sarvamDemoFallback,
    baseUrl: env.sarvamBaseUrl,
    models: {
      stt: env.sarvamSttModel,
      translate: env.sarvamTranslateModel,
      tts: env.sarvamTtsModel,
    },
    supportedLanguages: ['mr-IN', 'hi-IN', 'en-IN'],
  };
}
