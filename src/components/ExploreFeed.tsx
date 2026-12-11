import { useEffect, useState } from 'react';
import { Flame, Loader2, Plus, Users } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import VideoDetail from './VideoDetail';
import type { VideoRow } from '@/lib/types';

export default function ExploreFeed() {
  const [videos, setVideos] = useState<VideoRow[] | null>(null);
  const [active, setActive] = useState<VideoRow | null>(null);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    const { data } = await supabase
      .from('videos')
      .select('*, profiles(username, display_name, avatar_url)')
      .eq('visibility', 'public')
      .order('created_at', { ascending: false })
      .limit(50);
    setVideos((data as VideoRow[]) ?? []);
  }

  if (videos === null) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-8 h-8 animate-spin text-fuchsia-400" />
      </div>
    );
  }

  if (videos.length === 0) {
    return (
      <div className="text-center py-24">
        <Flame className="w-12 h-12 text-slate-600 mx-auto mb-4" />
        <h2 className="text-xl font-semibold text-white">No videos yet</h2>
        <p className="text-slate-400 mt-2">Be the first to publish an AI creation.</p>
      </div>
    );
  }

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-white flex items-center gap-3">
          <Flame className="w-7 h-7 text-amber-400" /> Explore
        </h1>
        <p className="text-slate-400 mt-1">Watch what the community is creating.</p>
      </header>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
        {videos.map((v) => (
          <button
            key={v.id}
            onClick={() => setActive(v)}
            className="group text-left"
          >
            <div className="relative rounded-2xl overflow-hidden bg-slate-800 border border-white/10 aspect-[9/16] group-hover:border-fuchsia-400/50 transition-colors">
              {v.thumbnail_url ? (
                <img src={v.thumbnail_url} alt={v.title} className="w-full h-full object-cover" />
              ) : (
                <video
                  src={v.video_url}
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-cover"
                  onMouseEnter={(e) => e.currentTarget.play().catch(() => {})}
                  onMouseLeave={(e) => { e.currentTarget.pause(); e.currentTarget.currentTime = 0; }}
                />
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-3 pt-8">
                <p className="text-sm text-white font-medium truncate">{v.title}</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {v.profiles?.display_name || v.profiles?.username || 'Creator'} &middot; {v.views} views
                </p>
              </div>
            </div>
          </button>
        ))}
      </div>

      {active && (
        <VideoDetail
          video={active}
          onClose={() => setActive(null)}
          onChanged={load}
        />
      )}
    </div>
  );
}
