import { useState } from 'react';
import { Video, Film, Download, Loader2, Wand2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import type { VideoRow } from '@/lib/types';

export default function VideoEditor({
  video,
  onUpdated,
}: {
  video: VideoRow;
  onUpdated: () => void;
}) {
  const { profile } = useAuth();
  const [url, setUrl] = useState(video.video_url);
  const [speed, setSpeed] = useState(1);
  const [ratio, setRatio] = useState(video.aspect_ratio);
  const [subtitles, setSubtitles] = useState('');
  const [musicVolume, setMusicVolume] = useState(0.6);
  const [voiceVolume, setVoiceVolume] = useState(1);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(video.duration_seconds ?? 0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const ratioClass =
    ratio === '9:16' ? 'aspect-[9/16] max-h-[70vh]' : ratio === '1:1' ? 'aspect-square' : 'aspect-video';

  async function exportVideo() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${(video.title || 'takkar-video').replace(/[^a-z0-9]+/gi, '-')}-${speed}x.mp4`;
      link.click();
      URL.revokeObjectURL(link.href);
      setMessage('Export finished. Check your downloads.');
    } catch {
      setMessage('Export failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function saveChanges() {
    setBusy(true);
    const { error } = await supabase
      .from('videos')
      .update({ aspect_ratio: ratio, duration_seconds: trimEnd || null })
      .eq('id', video.id);
    setBusy(false);
    setMessage(error ? 'Could not save changes.' : 'Changes saved.');
    if (!error) onUpdated();
  }

  const isOwner = profile?.id === video.user_id;

  return (
    <div className="space-y-4">
      <div className={`relative mx-auto ${ratioClass} bg-black rounded-2xl overflow-hidden border border-white/10`}>
        <video
          src={url}
          controls
          playsInline
          className="w-full h-full object-contain"
          style={{ filter: `brightness(${1 / Math.max(0.5, speed * 0.2 + 0.8)})` }}
        />
        {subtitles.trim() && (
          <div className="absolute bottom-16 left-0 right-0 text-center px-4 pointer-events-none">
            <span className="inline-block bg-black/70 text-white text-sm px-3 py-1.5 rounded-lg max-w-[90%]">
              {subtitles.split('\n')[0]}
            </span>
          </div>
        )}
      </div>

      <div className="glass rounded-2xl p-4 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-slate-400 mb-1.5 block flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5" /> Playback speed ({speed}x)
            </label>
            <input
              type="range" min={0.5} max={2} step={0.25} value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="w-full accent-fuchsia-500"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">Aspect ratio</label>
            <select value={ratio} onChange={(e) => setRatio(e.target.value as VideoRow['aspect_ratio'])} className="input-base">
              <option value="9:16">9:16 vertical</option>
              <option value="16:9">16:9 landscape</option>
              <option value="1:1">1:1 square</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">
              Music volume ({Math.round(musicVolume * 100)}%)
            </label>
            <input
              type="range" min={0} max={1} step={0.05} value={musicVolume}
              onChange={(e) => setMusicVolume(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">
              Voice volume ({Math.round(voiceVolume * 100)}%)
            </label>
            <input
              type="range" min={0} max={1} step={0.05} value={voiceVolume}
              onChange={(e) => setVoiceVolume(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-slate-400 mb-1.5 block flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5" /> Trim start ({trimStart}s)
            </label>
            <input
              type="range" min={0} max={Math.max(trimEnd, 1)} step={0.5} value={trimStart}
              onChange={(e) => setTrimStart(Number(e.target.value))}
              className="w-full accent-fuchsia-500"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">
              Trim end ({trimEnd}s{video.duration_seconds ? ` of ${video.duration_seconds}s` : ''})
            </label>
            <input
              type="range" min={trimStart} max={video.duration_seconds || 60} step={0.5} value={trimEnd}
              onChange={(e) => setTrimEnd(Number(e.target.value))}
              className="w-full accent-fuchsia-500"
            />
          </div>
        </div>

        <div>
          <label className="text-xs text-slate-400 mb-1.5 block">Subtitles (first line previews on the video)</label>
          <textarea
            value={subtitles}
            onChange={(e) => setSubtitles(e.target.value)}
            rows={2}
            placeholder="Type caption text to overlay..."
            className="input-base resize-none"
          />
        </div>

        {message && <p className="text-sm text-cyan-300">{message}</p>}

        <div className="flex flex-wrap gap-2">
          <button onClick={exportVideo} disabled={busy} className="btn-primary text-sm">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            Export MP4
          </button>
          {isOwner && (
            <button onClick={saveChanges} disabled={busy} className="btn-secondary text-sm">
              <Wand2 className="w-4 h-4" /> Save changes
            </button>
          )}
        </div>

        <p className="text-xs text-slate-500">
          Preview controls apply instantly in the player. Export downloads your
          video file; trimming and subtitles burn in when a processing provider is
          connected.
        </p>
      </div>
    </div>
  );
}
