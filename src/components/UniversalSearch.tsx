import { useEffect, useState } from 'react';
import { Search, Loader2, Globe, ExternalLink, Sparkles, Users, Video, BookOpen } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { geminiChat, isGeminiConfigured } from '@/lib/gemini';
import type { SearchResult, VideoRow, Profile } from '@/lib/types';

type Filter = 'all' | 'web' | 'videos' | 'creators';

export default function UniversalSearch() {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [searching, setSearching] = useState(false);
  const [geminiReady, setGeminiReady] = useState<boolean | null>(null);
  const [webResults, setWebResults] = useState<SearchResult[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [videos, setVideos] = useState<VideoRow[]>([]);
  const [creators, setCreators] = useState<Profile[]>([]);

  useEffect(() => {
    isGeminiConfigured().then(setGeminiReady);
  }, []);

  async function runSearch(q?: string) {
    const term = (q ?? query).trim();
    if (!term) return;
    setQuery(term);
    setSearching(true);
    setSearchError(null);

    const like = `%${term}%`;
    const [vidRes, creatorRes] = await Promise.all([
      supabase
        .from('videos')
        .select('*, profiles(username, display_name, avatar_url)')
        .eq('visibility', 'public')
        .or(`title.ilike.${like},description.ilike.${like}`)
        .limit(12),
      supabase
        .from('profiles')
        .select('*')
        .or(`username.ilike.${like},display_name.ilike.${like}`)
        .limit(12),
    ]);

    setVideos((vidRes.data as VideoRow[]) ?? []);
    setCreators((creatorRes.data as Profile[]) ?? []);

    if (geminiReady === false) {
      setSearchError(
        'Web search activates when the Gemini API key is added as GEMINI_API_KEY in the database Secrets. Until then, only TAKKAR AI videos and creators are searched - I will never show fake results.'
      );
      setWebResults(null);
    } else {
      try {
        const grounded = await geminiChat({ messages: [{ role: 'user', content: term }], mode: 'search' });
        setWebResults(grounded.results ?? []);
      } catch {
        setSearchError('Web search failed just now. Please try again in a moment.');
        setWebResults(null);
      }
    }
    setSearching(false);
  }

  const filters: { id: Filter; label: string; icon: any }[] = [
    { id: 'all', label: 'All', icon: Sparkles },
    { id: 'web', label: 'Web', icon: Globe },
    { id: 'videos', label: 'Videos', icon: Video },
    { id: 'creators', label: 'Creators', icon: Users },
  ];

  const showWeb = filter === 'all' || filter === 'web';
  const showVideos = filter === 'all' || filter === 'videos';
  const showCreators = filter === 'all' || filter === 'creators';

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold text-white flex items-center gap-3 mb-6">
        <Search className="w-7 h-7 text-cyan-400" /> Search
      </h1>

      <div className="glass rounded-2xl p-2 flex gap-2 mb-4">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && runSearch()}
          placeholder="Search topics, videos, creators..."
          className="input-base border-0 bg-transparent"
        />
        <button onClick={() => runSearch()} disabled={searching} className="btn-primary shrink-0">
          {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
        </button>
      </div>

      <div className="flex gap-2 mb-6">
        {filters.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-all ${
              filter === id ? 'border-cyan-400 bg-cyan-400/10 text-cyan-200' : 'border-white/15 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      <div className="space-y-8">
        {showVideos && videos.length > 0 && (
          <section>
            <h2 className="text-sm font-medium text-slate-300 mb-3">Videos on TAKKAR AI</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {videos.map((v) => (
                <div key={v.id} className="rounded-xl overflow-hidden border border-white/10 bg-slate-800/50">
                  <video src={v.video_url} muted playsInline preload="metadata" className="w-full aspect-video object-cover bg-black" />
                  <p className="text-xs text-slate-300 p-2 truncate">{v.title}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {showCreators && creators.length > 0 && (
          <section>
            <h2 className="text-sm font-medium text-slate-300 mb-3">Creators</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {creators.map((c) => (
                <div key={c.id} className="glass rounded-2xl p-4 flex items-center gap-3">
                  <img
                    src={c.avatar_url || `https://api.dicebear.com/9.x/thumbs/svg?seed=${c.id}`}
                    alt=""
                    className="w-10 h-10 rounded-full bg-slate-700"
                  />
                  <div className="min-w-0">
                    <p className="text-white text-sm font-medium truncate">{c.display_name || c.username}</p>
                    <p className="text-slate-500 text-xs">@{c.username}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {showWeb && webResults && webResults.length > 0 && (
          <section>
            <h2 className="text-sm font-medium text-slate-300 mb-3">From the web</h2>
            <div className="space-y-3">
              {webResults.map((r, i) => (
                <a key={i} href={r.url} target="_blank" rel="noopener noreferrer" className="block glass rounded-2xl p-4 hover:border-cyan-400/40 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-white text-sm font-medium">{r.title}</p>
                      <p className="text-slate-400 text-sm mt-1">{r.snippet}</p>
                      <p className="text-cyan-400 text-xs mt-2 flex items-center gap-1">
                        <ExternalLink className="w-3 h-3" /> {r.source}
                      </p>
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </section>
        )}

        {searchError && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
            <p className="text-sm text-amber-200 flex items-start gap-2">
              <BookOpen className="w-4 h-4 mt-0.5 shrink-0" /> {searchError}
            </p>
          </div>
        )}

        {!searching && query && !webResults && videos.length === 0 && creators.length === 0 && !searchError && (
          <p className="text-slate-500 text-center py-10">No results found for "{query}".</p>
        )}

        {!query && (
          <div className="text-center py-16">
            <Sparkles className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            <p className="text-slate-400">Search across videos, creators and the web.</p>
            <p className="text-xs text-slate-600 mt-2">
              Web results come from a real search API once connected; community results come from TAKKAR AI.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
