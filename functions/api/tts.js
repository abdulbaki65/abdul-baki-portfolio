const GEMINI_TTS_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts:generateContent';

const MAX_TTS_TEXT_LENGTH = 1000;
const FETCH_TIMEOUT_MS = 15000;

/**
 * Helper to create a JSON Response with safe no-store headers.
 * @param {Record<string, unknown>} payload
 * @param {number} status
 */
function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * Redact the API key from any diagnostic error text before returning or logging.
 * @param {string} text
 * @param {string} apiKey
 */
function sanitizeErrorText(text, apiKey) {
  if (!apiKey) return text;
  return text.split(apiKey).join('[REDACTED]');
}

/**
 * Strip Markdown symbols (**, *, #, `) so Gemini TTS reads naturally.
 * @param {string} raw
 * @returns {string}
 */
function cleanTextForTts(raw) {
  return raw
    .replace(/`+/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*+/g, '')
    .replace(/#+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, MAX_TTS_TEXT_LENGTH);
}

/**
 * Cloudflare Pages Function handler for POST /api/tts
 * Synthesizes natural Bengali & English speech via Gemini TTS ("Kore").
 * @param {{ request: Request, env: Record<string, any> }} context
 */
export async function onRequestPost(context) {
  const apiKey =
    typeof context?.env?.GEMINI_API_KEY === 'string'
      ? context.env.GEMINI_API_KEY.trim()
      : '';

  if (!apiKey) {
    const missingMessage =
      'Missing GEMINI_API_KEY environment variable in Cloudflare Pages settings.';
    console.error('[KHIORA /api/tts] Status 500:', missingMessage);
    return jsonResponse({ status: 500, error: missingMessage }, 500);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    let body;
    try {
      body = await context.request.json();
    } catch {
      return jsonResponse({ status: 400, error: 'Invalid JSON request body.' }, 400);
    }

    const rawText = typeof body?.text === 'string' ? body.text : '';
    const cleanText = cleanTextForTts(rawText);

    if (!cleanText) {
      return jsonResponse({ status: 400, error: 'Text is required for TTS.' }, 400);
    }

    const endpointUrl = `${GEMINI_TTS_ENDPOINT}?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: cleanText }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      }),
      signal: controller.signal,
    });

    const rawResponseText = await response.text();
    let data = null;
    try {
      data = rawResponseText ? JSON.parse(rawResponseText) : null;
    } catch {
      data = null;
    }

    if (!response.ok) {
      const upstreamError =
        data?.error?.message ||
        data?.message ||
        rawResponseText ||
        response.statusText ||
        'Gemini TTS request failed.';
      const safeError = sanitizeErrorText(String(upstreamError), apiKey);
      console.error(
        `[KHIORA /api/tts] Upstream failed (${response.status}):`,
        safeError
      );
      return jsonResponse(
        { status: response.status, error: safeError },
        response.status
      );
    }

    const parts = data?.candidates?.[0]?.content?.parts;
    const audioPart = Array.isArray(parts)
      ? parts.find(
          (part) =>
            part?.inlineData &&
            typeof part.inlineData.data === 'string' &&
            part.inlineData.data.length > 0
        )
      : null;

    if (!audioPart) {
      const emptyErr = 'Gemini TTS returned no audio data.';
      console.error('[KHIORA /api/tts] Status 502:', emptyErr);
      return jsonResponse({ status: 502, error: emptyErr }, 502);
    }

    const audioBase64 = audioPart.inlineData.data;
    const mimeType =
      typeof audioPart.inlineData.mimeType === 'string' &&
      audioPart.inlineData.mimeType.trim()
        ? audioPart.inlineData.mimeType.trim()
        : 'audio/L16;codec=pcm;rate=24000';

    return jsonResponse({ audioBase64, mimeType }, 200);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const status = isAbort ? 504 : 500;
    const errMsg = sanitizeErrorText(
      isAbort
        ? 'Gemini TTS request timed out.'
        : err instanceof Error
          ? err.message
          : 'Unexpected TTS server error.',
      apiKey
    );
    console.error(`[KHIORA /api/tts] Error (${status}):`, errMsg);
    return jsonResponse({ status, error: errMsg }, status);
  } finally {
    clearTimeout(timeoutId);
  }
}
