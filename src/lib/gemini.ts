import { supabase } from './supabase';
import type { SearchResult } from './types';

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
    const message = json && typeof json.error === 'string' ? json.error : `Request failed (${res.status})`;
    const err = new Error(message) as Error & { configured?: boolean; status?: number };
    err.configured = json?.configured === true;
    err.status = res.status;
    throw err;
  }
  return json as T;
}

export async function isGeminiConfigured(): Promise<boolean> {
  try {
    const res = await callFunction<{ configured: boolean }>('gemini-chat', { probe: true });
    return res.configured === true;
  } catch {
    return false;
  }
}

export async function isVeoConfigured(): Promise<boolean> {
  try {
    const res = await callFunction<{ configured: boolean }>('gemini-veo', { probe: true });
    return res.configured === true;
  } catch {
    return false;
  }
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export async function geminiChat(opts: {
  messages: ChatTurn[];
  mode?: 'chat' | 'search';
  imageUrl?: string;
}): Promise<{ text: string; results?: SearchResult[]; imageUrl?: string }> {
  return callFunction('gemini-chat', opts);
}

export async function geminiChatStream(
  opts: { messages: ChatTurn[]; imageUrl?: string; onDelta: (piece: string) => void }
): Promise<{ text: string; imageUrl?: string }> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('You must be signed in to use AI features.');

  const res = await fetch(`${FN_BASE}/gemini-chat`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: opts.messages, imageUrl: opts.imageUrl, stream: true }),
  });

  if (!res.ok || !res.body) {
    const json = await res.json().catch(() => null);
    const message =
      json && typeof json.error === 'string' ? json.error : `Request failed (${res.status})`;
    throw new Error(message);
  }

  const contentType = res.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const json = await res.json();
    if (typeof json.imageUrl === 'string' && json.imageUrl) {
      return { text: typeof json.reply === 'string' ? json.reply : '', imageUrl: json.imageUrl };
    }
    if (typeof json.reply === 'string') return { text: json.reply };
    throw new Error(typeof json.error === 'string' ? json.error : 'Unexpected response');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let full = '';
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const evt = JSON.parse(trimmed);
        if (typeof evt.delta === 'string' && evt.delta) {
          full += evt.delta;
          opts.onDelta(evt.delta);
        }
        if (evt.error) throw new Error(String(evt.error));
      } catch (e) {
        if (e instanceof SyntaxError) continue;
        throw e;
      }
    }
  }

  return { text: full };
}

export async function geminiGenerateImage(
  prompt: string,
  imageUrl?: string
): Promise<{ url: string }> {
  return callFunction('gemini-image', imageUrl ? { imageUrl, prompt } : { prompt });
}

export async function geminiGenerateVideo(opts: {
  imageUrl?: string;
  prompt: string;
  aspectRatio: string;
  durationSec: number;
}): Promise<{ videoBase64: string; mimeType: string }> {
  return callFunction('gemini-veo', opts);
}

export async function searchWeb(query: string): Promise<SearchResult[] | null> {
  try {
    const res = await callFunction<{ results: SearchResult[] }>('gemini-chat', {
      messages: [{ role: 'user', content: query }],
      mode: 'search',
    });
    return Array.isArray(res.results) ? res.results : [];
  } catch {
    return null;
  }
}
