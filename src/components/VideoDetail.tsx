import { useEffect, useRef, useState } from 'react';
import {
  Heart, MessageCircle, Share2, Bookmark, MoreHorizontal, Eye, Flag, Trash2, Scissors,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import VideoEditor from './VideoEditor';
import { PLANS } from '@/lib/plans';
import type { VideoRow, CommentRow } from '@/lib/types';

export default function VideoDetail({
  video,
  onClose,
  onChanged,
}: {
  video: VideoRow;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { profile } = useAuth();
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [likes, setLikes] = useState(video.likes_count);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [commentText, setCommentText] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const viewedRef = useRef(false);

  useEffect(() => {
    if (viewedRef.current) return;
    viewedRef.current = true;
    supabase.rpc('record_video_view', { p_video_id: video.id }).then(() => {});

    supabase
      .from('video_likes')
      .select('user_id')
      .eq('video_id', video.id)
      .eq('user_id', profile!.id)
      .maybeSingle()
      .then(({ data }) => setLiked(!!data));

    supabase
      .from('saved_videos')
      .select('user_id')
      .eq('video_id', video.id)
      .eq('user_id', profile!.id)
      .maybeSingle()
      .then(({ data }) => setSaved(!!data));

    loadComments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video.id]);

  async function loadComments() {
    const { data } = await supabase
      .from('comments')
      .select('*, profiles(username, display_name, avatar_url)')
      .eq('video_id', video.id)
      .order('created_at', { ascending: true });
    if (data) setComments(data as CommentRow[]);
  }

  async function toggleLike() {
    if (liked) {
      setLiked(false);
      setLikes((n) => Math.max(0, n - 1));
      await supabase.from('video_likes').delete().eq('video_id', video.id).eq('user_id', profile!.id);
    } else {
      setLiked(true);
      setLikes((n) => n + 1);
      await supabase.from('video_likes').insert({ video_id: video.id }).then(() => {});
    }
  }

  async function toggleSave() {
    if (saved) {
      setSaved(false);
      await supabase.from('saved_videos').delete().eq('video_id', video.id).eq('user_id', profile!.id);
    } else {
      setSaved(true);
      await supabase.from('saved_videos').insert({ video_id: video.id }).then(() => {});
      setMessage('Saved to your profile.');
    }
  }

  async function sendComment() {
    const text = commentText.trim();
    if (!text) return;
    setCommentText('');
    const { error } = await supabase.from('comments').insert({ video_id: video.id, content: text });
    if (!error) loadComments();
  }

  async function share() {
    const url = `${window.location.origin}/?video=${video.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: video.title, url });
        return;
      } catch {
        // fall through to clipboard
      }
    }
    await navigator.clipboard.writeText(url).catch(() => {});
    setMessage('Link copied to clipboard.');
  }

  async function report() {
    await supabase.from('reports').insert({ video_id: video.id, reason: 'Reported from video menu' });
    setMenuOpen(false);
    setMessage('Report submitted. Our team will review it.');
  }

  async function deleteVideo() {
    await supabase.from('videos').delete().eq('id', video.id);
    setMenuOpen(false);
    onChanged();
    onClose();
  }

  async function publishToggle() {
    const next = video.visibility === 'public' ? 'private' : 'public';
    await supabase.from('videos').update({ visibility: next }).eq('id', video.id);
    onChanged();
    onClose();
  }

  const isOwner = profile?.id === video.user_id;
  const creator = video.profiles?.display_name || video.profiles?.username || 'Creator';
  const plan = PLANS[profile?.plan ?? 'free'];

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="glass rounded-3xl w-full max-w-5xl max-h-[92vh] overflow-y-auto p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-xl font-semibold text-white">{video.title}</h2>
            <p className="text-sm text-slate-400 mt-0.5">
              by {creator} &middot; <Eye className="w-3.5 h-3.5 inline" /> {video.views} views
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <button onClick={() => setMenuOpen((v) => !v)} className="btn-ghost p-2">
                <MoreHorizontal className="w-5 h-5" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-11 w-56 glass rounded-xl overflow-hidden z-10">
                  <button onClick={share} className="menu-item"><Share2 className="w-4 h-4" /> Share</button>
                  <button onClick={report} className="menu-item text-amber-300"><Flag className="w-4 h-4" /> Report</button>
                  {isOwner && (
                    <>
                      <button onClick={publishToggle} className="menu-item">
                        {video.visibility === 'public' ? 'Make private' : 'Publish publicly'}
                      </button>
                      <button onClick={() => { setShowEditor(true); setMenuOpen(false); }} className="menu-item">
                        <Scissors className="w-4 h-4" /> Open editor
                      </button>
                      <button onClick={deleteVideo} className="menu-item text-rose-300">
                        <Trash2 className="w-4 h-4" /> Delete
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
            <button onClick={onClose} className="btn-ghost p-2 text-lg">✕</button>
          </div>
        </div>

        {showEditor ? (
          <VideoEditor video={video} onUpdated={onChanged} />
        ) : (
          <div className="grid md:grid-cols-[1.4fr_1fr] gap-5">
            <div>
              <video
                src={video.video_url}
                controls
                autoPlay
                playsInline
                className={`w-full rounded-2xl bg-black max-h-[70vh] ${
                  video.aspect_ratio === '9:16' ? 'aspect-[9/16] mx-auto' : video.aspect_ratio === '1:1' ? 'aspect-square mx-auto' : 'aspect-video'
                }`}
              />
              <div className="flex items-center gap-2 mt-3">
                <button onClick={toggleLike} className={`btn-ghost ${liked ? 'text-rose-400' : ''}`}>
                  <Heart className={`w-5 h-5 ${liked ? 'fill-current' : ''}`} /> {likes}
                </button>
                <button onClick={() => document.getElementById('comment-input')?.focus()} className="btn-ghost">
                  <MessageCircle className="w-5 h-5" /> {comments.length}
                </button>
                <button onClick={share} className="btn-ghost"><Share2 className="w-5 h-5" /></button>
                <button onClick={toggleSave} className={`btn-ghost ${saved ? 'text-cyan-300' : ''}`}>
                  <Bookmark className={`w-5 h-5 ${saved ? 'fill-current' : ''}`} />
                </button>
                <a href={video.video_url} download className="btn-ghost ml-auto text-sm">
                  Download
                </a>
              </div>
              {video.description && (
                <p className="text-sm text-slate-300 mt-3 whitespace-pre-wrap">{video.description}</p>
              )}
              <p className="text-xs text-slate-500 mt-3">
                Exports are watermark-free on the {plan.name} plan. You keep the
                rights to your original creations, subject to provider terms.
              </p>
            </div>

            <div className="flex flex-col max-h-[70vh]">
              <h3 className="text-sm font-medium text-slate-300 mb-3">Comments ({comments.length})</h3>
              <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                {comments.length === 0 && (
                  <p className="text-sm text-slate-500">Be the first to comment.</p>
                )}
                {comments.map((c) => (
                  <div key={c.id} className="flex gap-2">
                    <img
                      src={c.profiles?.avatar_url || `https://api.dicebear.com/9.x/thumbs/svg?seed=${c.user_id}`}
                      alt=""
                      className="w-7 h-7 rounded-full bg-slate-700 shrink-0"
                    />
                    <div className="text-sm">
                      <p className="text-slate-400 text-xs">
                        {c.profiles?.display_name || c.profiles?.username || 'User'}
                      </p>
                      <p className="text-slate-200">{c.content}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 mt-3">
                <input
                  id="comment-input"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendComment()}
                  placeholder="Add a comment..."
                  className="input-base text-sm"
                />
                <button onClick={sendComment} className="btn-primary text-sm px-4">Send</button>
              </div>
            </div>
          </div>
        )}

        {message && (
          <p className="text-sm text-cyan-300 mt-4">{message}</p>
        )}
      </div>
    </div>
  );
}
