import { useEffect, useRef, useState } from 'react';
import {
  Send, Loader2, Plus, MessageSquare, Bot, User, Paperclip, Mic,
  Volume2, Search, Sparkles, X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { uploadToBucket } from '@/lib/data';
import { geminiChat, geminiChatStream, isGeminiConfigured, type ChatTurn } from '@/lib/gemini';
import {
  buildAssistantReply, socialPackPrompt, SUMMARY_PROMPT, SOCIAL_PACKS, type SocialPlatform,
} from '@/lib/ai';
import { speakCleanText, type VoiceGender } from '@/lib/voice';
import type { Conversation, Message, SearchResult } from '@/lib/types';

export default function AssistantChat({
  voiceGender,
  onVoiceChange,
}: {
  voiceGender: VoiceGender;
  onVoiceChange: (g: VoiceGender) => void;
}) {
  const { profile } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [useSearch, setUseSearch] = useState(false);
  const [attachment, setAttachment] = useState<{ url: string } | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [packLoading, setPackLoading] = useState<SocialPlatform | 'summary' | null>(null);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [geminiReady, setGeminiReady] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    isGeminiConfigured().then(setGeminiReady);
    loadConversations();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking]);

  async function loadConversations() {
    const { data } = await supabase
      .from('conversations')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(50);
    setConversations((data as Conversation[]) ?? []);
  }

  async function openConversation(id: string) {
    setActiveId(id);
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', id)
      .order('created_at', { ascending: true });
    setMessages((data as Message[]) ?? []);
  }

  function newConversation() {
    setActiveId(null);
    setMessages([]);
    setInput('');
    setAttachment(null);
    setError(null);
  }

  async function handleImage(file: File) {
    if (!file.type.startsWith('image/')) return;
    if (file.size > 8 * 1024 * 1024) return;
    const url = await uploadToBucket('uploads', profile!.id, file, file.type.split('/')[1] || 'jpg');
    if (url) setAttachment({ url });
  }

  async function send() {
    const text = input.trim();
    if (!text || thinking) return;

    setInput('');
    setError(null);
    setThinking(true);

    let convId = activeId;
    if (!convId) {
      const { data: conv } = await supabase
        .from('conversations')
        .insert({ title: text.slice(0, 60) })
        .select()
        .maybeSingle();
      if (conv) {
        convId = (conv as Conversation).id;
        setActiveId(convId);
        loadConversations();
      }
    }

    const userMsg: Message = {
      id: `tmp-${Date.now()}`,
      conversation_id: convId ?? '',
      role: 'user',
      content: text,
      attachment_url: attachment?.url ?? null,
      created_at: new Date().toISOString(),
    };
    setMessages((m) => [...m, userMsg]);
    if (convId) {
      await supabase.from('messages').insert({
        conversation_id: convId,
        role: 'user',
        content: text,
        attachment_url: attachment?.url ?? null,
      });
    }

    const history: ChatTurn[] = [...messages, userMsg]
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      if (geminiReady === false) {
        const reply = buildAssistantReply(text);
        const fallback = `${reply.text}\n\n(Full AI answers activate when the Gemini API key is added as GEMINI_API_KEY in the database Secrets.)`;
        setMessages((m) => [...m, {
          id: `tmp-${Date.now()}-a`,
          conversation_id: convId ?? '',
          role: 'assistant',
          content: fallback,
          attachment_url: null,
          created_at: new Date().toISOString(),
        }]);
        if (convId) {
          await supabase.from('messages').insert({
            conversation_id: convId,
            role: 'assistant',
            content: fallback,
          });
        }
        setThinking(false);
        return;
      }

      const streamId = `stream-${Date.now()}`;
      setStreamingText('');
      let full = '';

      if (useSearch) {
        const { text: replyText, results, imageUrl } = await geminiChat({
          messages: history,
          mode: 'search',
          imageUrl: attachment?.url,
        });
        full = replyText;
        setStreamingText(full);
        if (results && results.length > 0) {
          const lines = results
            .slice(0, 5)
            .map((r: SearchResult, i: number) => `${i + 1}. ${r.title} (${r.source})`)
            .join('\n');
          full = `${replyText}\n\nSources:\n${lines}`;
        }
        if (imageUrl) {
          setStreamingText(null);
          await finishAssistantMessage(convId, streamId, '', imageUrl);
          return;
        }
      } else {
        const { text: streamText, imageUrl } = await geminiChatStream({
          messages: history,
          imageUrl: attachment?.url,
          onDelta: (piece) => {
            full += piece;
            setStreamingText(full);
          },
        });
        if (imageUrl) {
          setStreamingText(null);
          await finishAssistantMessage(convId, streamId, streamText || '', imageUrl);
          return;
        }
        full = streamText;
      }

      const finalText = full.trim() || '(Empty response - please try again.)';
      setStreamingText(null);
      await finishAssistantMessage(convId, streamId, finalText, null);
    } catch (err) {
      setStreamingText(null);
      setError(err instanceof Error ? err.message : 'The AI could not answer. Please try again.');
    } finally {
      setThinking(false);
      setAttachment(null);
    }
  }

  async function finishAssistantMessage(
    convId: string | null,
    id: string,
    content: string,
    imageUrl: string | null
  ) {
    setMessages((m) => [...m, {
      id,
      conversation_id: convId ?? '',
      role: 'assistant' as const,
      content,
      attachment_url: imageUrl,
      created_at: new Date().toISOString(),
    }]);
    if (convId) {
      await supabase.from('messages').insert({
        conversation_id: convId,
        role: 'assistant',
        content,
        attachment_url: imageUrl,
      });
      loadConversations();
    }
  }

  function speak(id: string, text: string) {
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(id);
    speakCleanText(text, voiceGender, () => setSpeakingId(id), () => setSpeakingId(null));
  }

  async function runSocialPack(platform: SocialPlatform) {
    if (thinking || packLoading) return;
    setPackLoading(platform);
    setInput('');
    setError(null);

    let convId = activeId;
    if (!convId) {
      const { data: conv } = await supabase
        .from('conversations')
        .insert({ title: SOCIAL_PACKS.find((p) => p.id === platform)?.label ?? platform })
        .select()
        .maybeSingle();
      if (conv) {
        convId = (conv as Conversation).id;
        setActiveId(convId);
        loadConversations();
      }
    }

    const prompt = socialPackPrompt(platform);
    const userMsg: Message = {
      id: `pack-${platform}-${Date.now()}`,
      conversation_id: convId ?? '',
      role: 'user',
      content: prompt,
      attachment_url: null,
      created_at: new Date().toISOString(),
    };
    setMessages((m) => [...m, userMsg]);
    if (convId) {
      await supabase.from('messages').insert({
        conversation_id: convId,
        role: 'user',
        content: prompt,
      });
    }

    try {
      let finalText: string;
      if (geminiReady === false) {
        finalText = `${buildAssistantReply(prompt).text}\n\n(Full AI packs activate when the Gemini API key is added as GEMINI_API_KEY in the database Secrets.)`;
      } else {
        const history: ChatTurn[] = [...messages, userMsg]
          .slice(-20)
          .map((m) => ({ role: m.role, content: m.content }));
        const { text: replyText } = await geminiChat({ messages: history, mode: 'chat' });
        finalText = replyText;
      }
      setMessages((m) => [...m, {
        id: `pack-${platform}-${Date.now()}-a`,
        conversation_id: convId ?? '',
        role: 'assistant',
        content: finalText,
        attachment_url: null,
        created_at: new Date().toISOString(),
      }]);
      if (convId) {
        await supabase.from('messages').insert({
          conversation_id: convId,
          role: 'assistant',
          content: finalText,
        });
        loadConversations();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The content pack could not be generated. Please try again.');
    } finally {
      setPackLoading(null);
    }
  }

  async function runQuickSummary() {
    if (thinking || packLoading) return;
    if (messages.length === 0) {
      setError('Ask something first, then tap Quick Summary.');
      return;
    }
    setPackLoading('summary');
    setError(null);

    let convId = activeId;
    if (!convId) {
      const { data: conv } = await supabase
        .from('conversations')
        .insert({ title: 'Quick Summary' })
        .select()
        .maybeSingle();
      if (conv) {
        convId = (conv as Conversation).id;
        setActiveId(convId);
        loadConversations();
      }
    }

    const prompt = SUMMARY_PROMPT;
    const userMsg: Message = {
      id: `summary-${Date.now()}`,
      conversation_id: convId ?? '',
      role: 'user',
      content: prompt,
      attachment_url: null,
      created_at: new Date().toISOString(),
    };
    setMessages((m) => [...m, userMsg]);
    if (convId) {
      await supabase.from('messages').insert({
        conversation_id: convId,
        role: 'user',
        content: prompt,
      });
    }

    const history: ChatTurn[] = [...messages, userMsg]
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      let finalText: string;
      if (geminiReady === false) {
        finalText = `${buildAssistantReply(prompt).text}\n\n(Full AI summaries activate when the Gemini API key is added as GEMINI_API_KEY in the database Secrets.)`;
      } else {
        setStreamingText('');
        finalText = (await geminiChatStream({
          messages: history,
          onDelta: (piece) => setStreamingText((prev) => (prev ?? '') + piece),
        })).text;
        setStreamingText(null);
      }
      setMessages((m) => [...m, {
        id: `summary-${Date.now()}-a`,
        conversation_id: convId ?? '',
        role: 'assistant',
        content: finalText,
        attachment_url: null,
        created_at: new Date().toISOString(),
      }]);
      if (convId) {
        await supabase.from('messages').insert({
          conversation_id: convId,
          role: 'assistant',
          content: finalText,
        });
        loadConversations();
      }
    } catch (err) {
      setStreamingText(null);
      setError(err instanceof Error ? err.message : 'The quick summary could not be generated. Please try again.');
    } finally {
      setPackLoading(null);
    }
  }

  function toggleListening() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setInput('Voice input is not supported in this browser.');
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new SR();
    recognitionRef.current = rec;
    rec.lang = 'en-US';
    rec.onresult = (e: any) => {
      const transcript = e.results[0][0].transcript;
      setInput((prev: string) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onend = () => setListening(false);
    rec.start();
    setListening(true);
  }

  return (
    <div className="flex h-[calc(100vh-9rem)] max-w-6xl mx-auto gap-4">
      <aside className="hidden lg:flex flex-col w-64 shrink-0 glass rounded-3xl p-3">
        <button onClick={newConversation} className="btn-primary text-sm w-full mb-3">
          <Plus className="w-4 h-4" /> New chat
        </button>
        <div className="flex-1 overflow-y-auto space-y-1">
          {conversations.map((c) => (
            <button
              key={c.id}
              onClick={() => openConversation(c.id)}
              className={`w-full text-left px-3 py-2 rounded-xl text-sm transition-colors flex items-center gap-2 ${
                activeId === c.id ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/5'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{c.title}</span>
            </button>
          ))}
        </div>
        {geminiReady === false && (
          <p className="text-[11px] text-amber-300/80 px-2 pb-1 leading-relaxed">
            Gemini key not connected - basic replies only. Add GEMINI_API_KEY in the
            database Secrets to unlock full AI.
          </p>
        )}
      </aside>

      <div className="flex-1 flex flex-col glass rounded-3xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-sm text-slate-300">
            <Bot className="w-4 h-4 text-fuchsia-400" /> TAKKAR Assistant
            {geminiReady && (
              <span className="text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded-full">
                Gemini live
              </span>
            )}
          </div>
          <button
            onClick={() => setUseSearch((v) => !v)}
            title="Ground answers in real web results"
            className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-all ${
              useSearch
                ? 'border-cyan-400 bg-cyan-400/10 text-cyan-200'
                : 'border-white/15 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Search className="w-3.5 h-3.5" /> Web search {useSearch ? 'on' : 'off'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && !thinking && (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-fuchsia-500 to-cyan-400 flex items-center justify-center mb-4">
                <Sparkles className="w-7 h-7 text-white" />
              </div>
              <h3 className="text-white font-semibold">Ask anything</h3>
              <p className="text-sm text-slate-400 mt-2 max-w-sm">
                Questions, stories, shayari, scripts, translations. Turn web search on
                (top right) for answers grounded in real results. Attach a photo to ask
                about it.
              </p>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : ''}`}>
              {m.role === 'assistant' && (
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-fuchsia-500 to-cyan-400 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-white" />
                </div>
              )}
              <div className={`max-w-[75%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                m.role === 'user' ? 'bg-fuchsia-600/30 border border-fuchsia-400/20 text-white' : 'bg-slate-800/70 text-slate-200'
              }`}>
                {m.attachment_url && (
                  <img src={m.attachment_url} alt="" className="rounded-lg mb-2 max-h-48" />
                )}
                {m.content}
                {m.role === 'assistant' && (
                  <button
                    onClick={() => speak(m.id, m.content)}
                    title={speakingId === m.id ? 'Stop reading' : `Read aloud (${voiceGender} voice)`}
                    className={`ml-2 inline-flex ${speakingId === m.id ? 'text-cyan-300' : 'text-slate-500 hover:text-slate-300'}`}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              {m.role === 'user' && (
                <div className="w-8 h-8 rounded-lg bg-slate-700 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-slate-300" />
                </div>
              )}
            </div>
          ))}

          {streamingText !== null && (
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-fuchsia-500 to-cyan-400 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div className="max-w-[75%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed bg-slate-800/70 text-slate-200">
                {streamingText || <Loader2 className="w-4 h-4 animate-spin text-fuchsia-400" />}
                {streamingText && (
                  <span className="inline-block w-1.5 h-4 ml-0.5 align-text-bottom bg-cyan-300 animate-pulse rounded-sm" />
                )}
              </div>
            </div>
          )}

          {thinking && streamingText === null && (
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-fuchsia-500 to-cyan-400 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div className="bg-slate-800/70 rounded-2xl px-4 py-3">
                <Loader2 className="w-4 h-4 animate-spin text-fuchsia-400" />
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="mx-4 mb-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200 flex items-start justify-between gap-2">
            <span>{error}</span>
            <button onClick={() => setError(null)}><X className="w-4 h-4 shrink-0" /></button>
          </div>
        )}

        {attachment && (
          <div className="px-4 pb-2 flex items-center gap-2 text-xs text-slate-400">
            <img src={attachment.url} alt="" className="w-8 h-8 rounded object-cover" />
            Image attached
            <button onClick={() => setAttachment(null)} className="text-rose-300">remove</button>
          </div>
        )}

        <div className="px-3 pt-3 border-t border-white/10">
          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            <span className="text-[11px] text-slate-500 shrink-0">Shortcuts:</span>
            <button
              onClick={() => runQuickSummary()}
              disabled={!!packLoading || thinking}
              className={`shrink-0 flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-all disabled:opacity-50 ${
                packLoading === 'summary'
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                  : 'border-white/15 text-slate-300 hover:border-cyan-400/50 hover:text-white'
              }`}
            >
              {packLoading === 'summary'
                ? <Loader2 className="w-3 h-3 animate-spin" />
                : <Sparkles className="w-3 h-3" />}
              1-Sec Quick Summary
            </button>
            <span className="text-[11px] text-slate-500 shrink-0">Viral pack:</span>
            {SOCIAL_PACKS.map(({ id, label, emoji }) => (
              <button
                key={id}
                onClick={() => runSocialPack(id)}
                disabled={!!packLoading || thinking}
                className={`shrink-0 flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-all disabled:opacity-50 ${
                  packLoading === id
                    ? 'border-fuchsia-400 bg-fuchsia-500/15 text-fuchsia-200'
                    : 'border-white/15 text-slate-300 hover:border-fuchsia-400/50 hover:text-white'
                }`}
              >
                {packLoading === id
                  ? <Loader2 className="w-3 h-3 animate-spin" />
                  : <span aria-hidden>{emoji}</span>}
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-end gap-2">
            <button onClick={() => fileRef.current?.click()} className="btn-ghost p-2.5" title="Attach image">
              <Paperclip className="w-4 h-4" />
            </button>
            <button
              onClick={toggleListening}
              className={`btn-ghost p-2.5 ${listening ? 'text-rose-400' : ''}`}
              title="Voice input"
            >
              <Mic className="w-4 h-4" />
            </button>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={1}
              placeholder="Ask anything... (Enter to send)"
              className="input-base resize-none max-h-32 py-2.5"
            />
            <button onClick={send} disabled={thinking || !input.trim()} className="btn-primary p-2.5">
              {thinking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImage(f); e.target.value = ''; }} />
        </div>
      </div>
    </div>
  );
}
