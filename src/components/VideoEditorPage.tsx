import { useEffect, useState } from 'react';
import { Scissors, Loader2, Video } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import VideoEditor from '@/components/VideoEditor';
import type { VideoRow } from '@/lib/types';

export default function VideoEditorPage() {
  const { profile } = useAuth();
  const [videos, setVideos] = useState<VideoRow[] | null>(null);
  const [selected, setSelected] = useState<VideoRow | null>(null);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  async function load() {
    const { data } = await supabase
      .from('videos')
      .select('*, profiles(username, display_name, avatar_url)')
      .eq('user_id', profile!.id)
      .order('created_at', { ascending: false });
    const list = (data as VideoRow[]) ?? [];
    setVideos(list);
    setSelected((s) => (s ? list.find((v) => v.id === s.id) ?? list[0] ?? null : list[0] ?? null));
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
        <Video className="w-12 h-12 text-slate-600 mx-auto mb-4" />
        <h2 className="text-xl font-semibold text-white">Nothing to edit yet</h2>
        <p className="text-slate-400 mt-2">Create a video first, then bring it here to edit and export.</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Scissors className="w-7 h-7 text-amber-400" /> Edit Video
          </h1>
          <p className="text-slate-400 mt-1">Trim, add subtitles, adjust speed and export.</p>
        </div>
      </header>

      <div className="flex gap-2 overflow-x-auto pb-3 mb-4">
        {videos.map((v) => (
          <button
            key={v.id}
            onClick={() => setSelected(v)}
            className={`shrink-0 rounded-xl overflow-hidden border transition-colors ${
              selected?.id === v.id ? 'border-fuchsia-400' : 'border-white/10 hover:border-white/25'
            }`}
          >
            <video src={v.video_url} muted preload="metadata" className="w-28 h-16 object-cover bg-black" />
          </button>
        ))}
      </div>

      {selected && <VideoEditor video={selected} onUpdated={load} />}
    </div>
  );
}
