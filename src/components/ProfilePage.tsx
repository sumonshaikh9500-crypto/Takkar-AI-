import { useEffect, useState, useRef } from 'react';
import {
  LogOut, Video as VideoIcon, Bookmark, Plus, Loader2, Lock, Globe, Trash2, Edit3,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { uploadToBucket, updateProfile } from '@/lib/data';
import VideoDetail from './VideoDetail';
import type { VideoRow } from '@/lib/types';

export default function ProfilePage() {
  const { profile, refreshProfile } = useAuth();
  const [myVideos, setMyVideos] = useState<VideoRow[]>([]);
  const [savedVideos, setSavedVideos] = useState<VideoRow[]>([]);
  const [tab, setTab] = useState<'videos' | 'saved'>('videos');
  const [active, setActive] = useState<VideoRow | null>(null);
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const avatarRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  async function load() {
    const [{ data: mine }, { data: saved }] = await Promise.all([
      supabase
        .from('videos')
        .select('*, profiles(username, display_name, avatar_url)')
        .eq('user_id', profile!.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('saved_videos')
        .select('video_id')
        .eq('user_id', profile!.id),
    ]);
    setMyVideos((mine as VideoRow[]) ?? []);
    const savedIds = (saved ?? []).map((s) => s.video_id as string);
    if (savedIds.length > 0) {
      const { data } = await supabase
        .from('videos')
        .select('*, profiles(username, display_name, avatar_url)')
        .in('id', savedIds);
      setSavedVideos((data as VideoRow[]) ?? []);
    } else {
      setSavedVideos([]);
    }
  }

  async function handleAvatar(file: File) {
    if (!file.type.startsWith('image/')) return;
    setSaving(true);
    const url = await uploadToBucket('avatars', profile!.id, file, file.type.split('/')[1] || 'jpg');
    if (url) {
      await updateProfile(profile!.id, { avatar_url: url });
      await refreshProfile();
    }
    setSaving(false);
  }

  async function saveProfile() {
    setSaving(true);
    setSaveError(null);
    const { error } = await updateProfile(profile!.id, {
      display_name: displayName.trim(),
      bio: bio.trim(),
      username: username.trim().toLowerCase(),
    });
    setSaving(false);
    if (error) {
      setSaveError(error.includes('duplicate') || error.includes('unique')
        ? 'That username is taken.'
        : error);
      return;
    }
    await refreshProfile();
    setEditing(false);
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  if (!profile) return null;

  const totalViews = myVideos.reduce((s, v) => s + v.views, 0);
  const totalLikes = myVideos.reduce((s, v) => s + v.likes_count, 0);
  const shown = tab === 'videos' ? myVideos : savedVideos;

  return (
    <div className="max-w-5xl mx-auto">
      <div className="glass rounded-3xl p-6 sm:p-8 mb-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          <button onClick={() => avatarRef.current?.click()} className="relative group shrink-0" title="Change photo">
            <img
              src={profile.avatar_url || `https://api.dicebear.com/9.x/thumbs/svg?seed=${profile.id}`}
              alt="Avatar"
              className="w-20 h-20 rounded-2xl object-cover border border-white/15"
            />
            <span className="absolute inset-0 rounded-2xl bg-black/50 items-center justify-center hidden group-hover:flex text-xs text-white">
              {saving ? '...' : 'Change'}
            </span>
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold text-white">{profile.display_name || profile.username}</h1>
            <p className="text-slate-400 text-sm">@{profile.username}</p>
            {profile.bio && <p className="text-slate-300 text-sm mt-2">{profile.bio}</p>}
            <div className="flex gap-5 mt-3 text-sm">
              <span><strong className="text-white">{myVideos.length}</strong> <span className="text-slate-400">videos</span></span>
              <span><strong className="text-white">{totalViews}</strong> <span className="text-slate-400">views</span></span>
              <span><strong className="text-white">{totalLikes}</strong> <span className="text-slate-400">likes</span></span>
              <span><strong className="text-white">{profile.credits}</strong> <span className="text-slate-400">credits</span></span>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setEditing((v) => !v)} className="btn-secondary text-sm">
              <Edit3 className="w-4 h-4" /> Edit profile
            </button>
            <button onClick={signOut} className="btn-secondary text-sm text-rose-300">
              <LogOut className="w-4 h-4" /> Sign out
            </button>
          </div>
        </div>

        {editing && (
          <div className="mt-6 pt-6 border-t border-white/10 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Display name" className="input-base" />
              <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" className="input-base" />
            </div>
            <textarea value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Tell people about your channel..." rows={2} className="input-base resize-none" />
            {saveError && <p className="text-sm text-rose-300">{saveError}</p>}
            <button onClick={saveProfile} disabled={saving} className="btn-primary text-sm">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save profile'}
            </button>
          </div>
        )}

        <input ref={avatarRef} type="file" accept="image/*" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleAvatar(f); e.target.value = ''; }} />
      </div>

      <div className="flex gap-1 bg-slate-800/60 rounded-xl p-1 w-fit mb-5">
        {([['videos', 'My videos', VideoIcon], ['saved', 'Saved', Bookmark]] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === id ? 'bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="text-center py-20">
          <Plus className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400">
            {tab === 'videos' ? 'Create your first video in the studio.' : 'Save videos from Explore to find them here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {shown.map((v) => (
            <button key={v.id} onClick={() => setActive(v)} className="text-left group">
              <div className="relative rounded-2xl overflow-hidden bg-slate-800 border border-white/10 aspect-[9/16] group-hover:border-fuchsia-400/50 transition-colors">
                {v.thumbnail_url ? (
                  <img src={v.thumbnail_url} alt={v.title} className="w-full h-full object-cover" />
                ) : (
                  <video src={v.video_url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                )}
                <span className="absolute top-2 right-2 text-xs">
                  {v.visibility === 'public' ? (
                    <span className="flex items-center gap-1 bg-black/60 text-emerald-300 px-2 py-0.5 rounded-full"><Globe className="w-3 h-3" /> Public</span>
                  ) : (
                    <span className="flex items-center gap-1 bg-black/60 text-amber-300 px-2 py-0.5 rounded-full"><Lock className="w-3 h-3" /> Private</span>
                  )}
                </span>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-3 pt-8">
                  <p className="text-sm text-white font-medium truncate">{v.title}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{v.views} views &middot; {v.likes_count} likes</p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {active && (
        <VideoDetail video={active} onClose={() => setActive(null)} onChanged={load} />
      )}
    </div>
  );
}
