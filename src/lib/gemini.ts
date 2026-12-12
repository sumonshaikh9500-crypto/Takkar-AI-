import { supabase } from './supabase';
import type { SearchResult } from './types';

// आपकी नई Google Gemini API Key (...Hd3A) सेट कर दी गई है
const GEMINI_API_KEY =
  import.meta.env.VITE_GEMINI_API_KEY ||
  'AQ.Ab8RN6L7B1uGVzUZwGGhOPeNDJoFiytV1EWwoypCPQTVF7Hd3A';

// सबसे नया Gemini 3 मॉडल (और बैकअप के लिए 2.5 Flash)
const PRIMARY_MODEL = 'gemini-3-flash-preview';
const FALLBACK_MODEL = 'gemini-2.5-flash';

function getEndpoint(model: string) {
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
}

function getHeaders(apiKey: string): Record<string, string> {
  const trimmed = apiKey.trim();
  // यदि चाबी 'AQ.' से शुरू होती है तो Bearer टोकन के रूप में भेजें, वरना x-goog-api-key से
  if (trimmed.startsWith('AQ.')) {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${trimmed}`,
    };
  }
  return {
    'Content-Type': 'application/json',
    'x-goog-api-key': trimmed,
  };
}

// TAKKAR AI को हर भाषा और Hinglish / Banglish समझकर उसी भाषा में जवाब देने का निर्देश
const TAKKAR_SYSTEM_INSTRUCTION = `You are TAKKAR AI, a helpful, intelligent, and friendly AI assistant.
CRITICAL LANGUAGE RULE:
1. Always detect the exact language and script/style the user is using and reply in that EXACT same language and style.
2. If the user writes in Bengali script (বাংলা), reply in natural Bengali script.
3. If the user writes Banglish (Bengali typed using English/Roman letters, e.g., "tumi kemon acho", "amar ekta chobi baniye dao"), understand it naturally and reply in friendly Banglish (Bengali in Roman letters) unless they ask for Bengali script.
4. If the user writes in Hindi Devanagari script (हिंदी), reply in Hindi Devanagari script.
5. If the user writes Hinglish (Hindi typed using English/Roman letters, e.g., "kya haal hai", "mujhe ek video bana do"), reply in natural Hinglish.
6. If the user writes in English, Arabic, Urdu, Spanish, French, Tamil, or ANY other language in the world, reply fluently in that exact same language and script.`;

const FN_BASE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;

async function callFunction<T>(name: string, body: unknown): Promise<T> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('You must be signed in to use AI features.');

  const res = await fetch(`${FN_BASE}/${name}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      json && typeof json.error === 'string'
        ? json.error
        : `Request failed (${res.status})`;
    const err = new Error(message) as Error & {
      configured?: boolean;
      status?: number;
    };
    err.configured = json?.configured === true;
    err.status = res.status;
    throw err;
  }
  return json as T;
}

export async function isGeminiConfigured(): Promise<boolean> {
  return Boolean(GEMINI_API_KEY);
}

export async function isVeoConfigured(): Promise<boolean> {
  try {
    const res = await callFunction<{ configured: boolean }>('gemini-veo', {
      probe: true,
    });
    return res.configured === true;
  } catch {
    return false;
  }
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

async function buildImagePart(imageUrl?: string) {
  if (!imageUrl) return null;
  try {
    if (imageUrl.startsWith('data:')) {
      const match = imageUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        return {
          inlineData: {
            mimeType: match[1],
            data: match[2],
          },
        };
      }
    }
    const resp = await fetch(imageUrl);
    const blob = await resp.blob();
    const base64: string = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = String(reader.result || '');
        resolve(res.split(',')[1] || '');
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    if (!base64) return null;
    return {
      inlineData: {
        mimeType: blob.type || 'image/jpeg',
        data: base64,
      },
    };
  } catch {
    return null;
  }
}

async function postGeminiWithModels(
  payload: Record<string, unknown>,
  headers: Record<string, string>
) {
  let res = await fetch(getEndpoint(PRIMARY_MODEL), {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    res = await fetch(getEndpoint(FALLBACK_MODEL), {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  }

  return res;
}

async function callDirectGemini(
  messages: ChatTurn[],
  imageUrl?: string,
  useSearch = false
): Promise<{ text: string; results?: SearchResult[] }> {
  const contents = await Promise.all(
    messages.map(async (m, idx) => {
      const parts: Array<Record<string, unknown>> = [{ text: m.content }];
      if (idx === messages.length - 1 && m.role === 'user' && imageUrl) {
        const imgPart = await buildImagePart(imageUrl);
        if (imgPart) parts.push(imgPart);
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    })
  );

  const payload: Record<string, unknown> = {
    systemInstruction: {
      parts: [{ text: TAKKAR_SYSTEM_INSTRUCTION }],
    },
    contents,
  };
  if (useSearch) {
    payload.tools = [{ google_search: {} }];
  }

  const trimmedKey = GEMINI_API_KEY.trim();
  let res = await postGeminiWithModels(payload, getHeaders(trimmedKey));

  // यदि 'AQ.' वाली चाबी Bearer हेडर में अस्वीकृत हो, तो x-goog-api-key से भी एक बार आज़माएं
  if (!res.ok && trimmedKey.startsWith('AQ.')) {
    const fallbackRes = await postGeminiWithModels(payload, {
      'Content-Type': 'application/json',
      'x-goog-api-key': trimmedKey,
    });
    if (fallbackRes.ok) {
      res = fallbackRes;
    }
  }

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const errMsg =
      json?.error?.message || `Gemini API Error (${res.status})`;
    throw new Error(errMsg);
  }

  const candidate = json?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const text = parts
    .map((p: { text?: string }) => p.text || '')
    .join('')
    .trim();

  const chunks = candidate?.groundingMetadata?.groundingChunks || [];
  const results: SearchResult[] = chunks
    .filter((c: { web?: { uri?: string; title?: string } }) => c.web?.uri)
    .map((c: { web: { uri: string; title?: string } }) => ({
      title: c.web.title || c.web.uri,
      url: c.web.uri,
      snippet: '',
    }));

  return {
    text: text || 'कोई जवाब प्राप्त नहीं हुआ।',
    results: results.length > 0 ? results : undefined,
  };
}

export async function geminiChat(opts: {
  messages: ChatTurn[];
  mode?: 'chat' | 'search';
  imageUrl?: string;
}): Promise<{ text: string; results?: SearchResult[]; imageUrl?: string }> {
  return callDirectGemini(
    opts.messages,
    opts.imageUrl,
    opts.mode === 'search'
  );
}

export async function geminiChatStream(opts: {
  messages: ChatTurn[];
  imageUrl?: string;
  onDelta: (piece: string) => void;
}): Promise<{ text: string; imageUrl?: string }> {
  const result = await callDirectGemini(opts.messages, opts.imageUrl, false);
  const words = result.text.split(/(\s+)/);
  let built = '';
  for (const w of words) {
    if (!w) continue;
    built += w;
    opts.onDelta(w);
  }
  return { text: built };
}

export async function geminiGenerateImage(
  prompt: string,
  imageUrl?: string
): Promise<{ url: string }> {
  const imgEndpoint = getEndpoint('gemini-2.5-flash-image');
  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (imageUrl) {
    const imgPart = await buildImagePart(imageUrl);
    if (imgPart) parts.push(imgPart);
  }

  const trimmedKey = GEMINI_API_KEY.trim();
  const res = await fetch(imgEndpoint, {
    method: 'POST',
    headers: getHeaders(trimmedKey),
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    }),
  });

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(json?.error?.message || `Image Error (${res.status})`);
  }

  const outParts = json?.candidates?.[0]?.content?.parts || [];
  const imgData = outParts.find(
    (p: { inlineData?: { mimeType?: string; data?: string } }) =>
      p.inlineData?.data
  )?.inlineData;

  if (!imgData?.data) {
    throw new Error('फोटो नहीं बन पाई, कृपया दोबारा कोशिश करें।');
  }

  return {
    url: `data:${imgData.mimeType || 'image/png'};base64,${imgData.data}`,
  };
}

export async function geminiGenerateVideo(opts: {
  imageUrl?: string;
  prompt: string;
  aspectRatio: string;
  durationSec: number;
}): Promise<{ videoBase64: string; mimeType: string }> {
  return callFunction('gemini-veo', opts);
}

export async function searchWeb(
  query: string
): Promise<SearchResult[] | null> {
  try {
    const res = await callDirectGemini(
      [{ role: 'user', content: query }],
      undefined,
      true
    );
    return res.results ?? [];
  } catch {
    return null;
  }
}
