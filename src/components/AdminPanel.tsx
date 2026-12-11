import { useEffect, useState } from 'react';
import {
  Loader2, ShieldCheck, ShieldAlert, Users, Video, Flag, KeyRound, ServerCog, AlertTriangle, CheckCircle2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { AI_CAPABILITIES } from '@/lib/ai';
import { PLANS } from '@/lib/plans';
import { isGeminiConfigured } from '@/lib/gemini';
import type { Profile, VideoRow, ReportRow } from '@/lib/types';

interface Stats {
  users: number;
  videos: number;
  openReports: number;
  failedJobs: number;
  credits: number;
  planCounts: Record<string, number>;
}

export default function AdminPanel() {
  const { profile } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [videos, setVideos] = useState<VideoRow[]>([]);
  const [busy, setBusy] = useState(true);
  const [geminiLive, setGeminiLive] = useState(false);

  useEffect(() => {
    if (profile?.role === 'admin') {
      load();
      isGeminiConfigured().then(setGeminiLive);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.role]);

  async function load() {
    setBusy(true);
    const [usersRes, videosRes, reportsRes, jobsRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('videos').select('*, profiles(username, display_name)').order('created_at', { ascending: false }).limit(50),
      supabase.from('reports').select('*, videos(title), profiles(username)').order('created_at', { ascending: false }).limit(50),
      supabase.from('generation_jobs').select('status').eq('status', 'failed'),
    ]);

    const allUsers = (usersRes.data as Profile[]) ?? [];
    const allVideos = (videosRes.data as VideoRow[]) ?? [];
    const allReports = (reportsRes.data as ReportRow[]) ?? [];

    setUsers(allUsers);
    setVideos(allVideos);
    setReports(allReports);
    setStats({
      users: allUsers.length,
      videos: allVideos.length,
      openReports: allReports.filter((r) => r.status === 'open').length,
      failedJobs: (jobsRes.data as { status: string }[] | null)?.length ?? 0,
      credits: allUsers.reduce((s, u) => s + u.credits, 0),
      planCounts: {
        free: allUsers.filter((u) => u.plan === 'free').length,
        pro: allUsers.filter((u) => u.plan === 'pro').length,
        premium: allUsers.filter((u) => u.plan === 'premium').length,
      },
    });
    setBusy(false);
  }

  async function setUserPlan(userId: string, plan: string) {
    await supabase.rpc('admin_update_user', {
      p_user_id: userId,
      p_plan: plan,
      p_credits: PLANS[plan as keyof typeof PLANS].credits,
      p_role: null,
    });
    load();
  }

  async function setUserRole(userId: string, role: string) {
    await supabase.rpc('admin_update_user', {
      p_user_id: userId, p_plan: null, p_credits: null, p_role: role,
    });
    load();
  }

  async function toggleVideoVisibility(v: VideoRow) {
    await supabase.rpc('admin_set_video_visibility', {
      p_video_id: v.id,
      p_visibility: v.visibility === 'public' ? 'private' : 'public',
    });
    load();
  }

  async function resolveReport(id: string, status: string) {
    await supabase.rpc('admin_update_report', { p_report_id: id, p_status: status });
    load();
  }

  if (profile?.role !== 'admin') {
    return (
      <div className="text-center py-24">
        <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto mb-4" />
        <h2 className="text-xl font-semibold text-white">Admin access only</h2>
        <p className="text-slate-400 mt-2">This area is restricted to platform administrators.</p>
      </div>
    );
  }

  if (busy || !stats) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-8 h-8 animate-spin text-fuchsia-400" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto">
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-white flex items-center gap-3">
          <ShieldCheck className="w-7 h-7 text-emerald-400" /> Admin Panel
        </h1>
        <p className="text-slate-400 mt-1">Manage users, content, reports and providers.</p>
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-8">
        {[
          { label: 'Users', value: stats.users, icon: Users },
          { label: 'Videos', value: stats.videos, icon: Video },
          { label: 'Open reports', value: stats.openReports, icon: Flag },
          { label: 'Failed generations', value: stats.failedJobs, icon: AlertTriangle },
          { label: 'Credits in circulation', value: stats.credits, icon: KeyRound },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="glass rounded-2xl p-4">
            <Icon className="w-4 h-4 text-cyan-400 mb-2" />
            <p className="text-2xl font-bold text-white">{value}</p>
            <p className="text-xs text-slate-400">{label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="glass rounded-3xl p-5">
          <h2 className="text-white font-medium mb-1 flex items-center gap-2">
            <ServerCog className="w-4 h-4 text-fuchsia-400" /> AI Providers
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            The app never fakes a provider. Connect keys as Supabase Edge Function
            secrets to activate each capability for real.
          </p>
          <div className="space-y-3">
            {AI_CAPABILITIES.map((c) => (
              <div key={c.id} className="flex items-start justify-between gap-3 rounded-xl border border-white/10 p-3">
                <div>
                  <p className="text-sm text-white">{c.label}</p>
                  <p className="text-xs text-slate-500">{c.description}</p>
                  <p className="text-xs text-slate-600 mt-1">Key: {c.envKey}</p>
                </div>
                <span className={`text-[11px] px-2 py-1 rounded-full border shrink-0 ${
                  (c.gemini && geminiLive) || (c.id === 'video' && geminiLive)
                    ? 'border-emerald-400/40 text-emerald-300 bg-emerald-400/10'
                    : 'border-amber-400/40 text-amber-300 bg-amber-400/10'
                }`}>
                  {(c.gemini && geminiLive)
                    ? 'Connected (Gemini)'
                    : c.id === 'video'
                    ? geminiLive
                      ? 'Key set - needs VEO_ENABLED'
                      : 'Not connected'
                    : 'Not connected'}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="glass rounded-3xl p-5">
          <h2 className="text-white font-medium mb-4 flex items-center gap-2">
            <Flag className="w-4 h-4 text-amber-400" /> Reports ({reports.length})
          </h2>
          {reports.length === 0 ? (
            <p className="text-sm text-slate-500">No reports. The community is behaving.</p>
          ) : (
            <div className="space-y-3 max-h-72 overflow-y-auto">
              {reports.map((r) => (
                <div key={r.id} className="rounded-xl border border-white/10 p-3">
                  <p className="text-sm text-slate-200">{r.videos?.title ?? 'Video'}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    by @{r.profiles?.username ?? 'unknown'} &middot; {r.status}
                  </p>
                  {r.status === 'open' && (
                    <div className="flex gap-2 mt-2">
                      <button onClick={() => resolveReport(r.id, 'resolved')} className="text-xs px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Resolve
                      </button>
                      <button onClick={() => resolveReport(r.id, 'dismissed')} className="text-xs px-3 py-1.5 rounded-lg bg-slate-700/50 text-slate-300 border border-white/10">
                        Dismiss
                      </button>
                      <button
                        onClick={() => {
                          resolveReport(r.id, 'resolved');
                          supabase.rpc('admin_set_video_visibility', {
                            p_video_id: r.video_id, p_visibility: 'private',
                          });
                        }}
                        className="text-xs px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-400/30"
                      >
                        Remove video
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="glass rounded-3xl p-5">
          <h2 className="text-white font-medium mb-4 flex items-center gap-2">
            <Users className="w-4 h-4 text-cyan-400" /> Users ({stats.users})
          </h2>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {users.map((u) => (
              <div key={u.id} className="flex items-center gap-3 rounded-xl border border-white/10 p-2.5">
                <img
                  src={u.avatar_url || `https://api.dicebear.com/9.x/thumbs/svg?seed=${u.id}`}
                  alt=""
                  className="w-8 h-8 rounded-full bg-slate-700"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-white truncate">{u.display_name || u.username}</p>
                  <p className="text-xs text-slate-500">@{u.username} &middot; {u.credits} credits</p>
                </div>
                <select
                  value={u.plan}
                  onChange={(e) => setUserPlan(u.id, e.target.value)}
                  className="input-base text-xs py-1.5 w-24"
                >
                  <option value="free">Free</option>
                  <option value="pro">Pro</option>
                  <option value="premium">Premium</option>
                </select>
                <select
                  value={u.role}
                  onChange={(e) => setUserRole(u.id, e.target.value)}
                  className="input-base text-xs py-1.5 w-20"
                >
                  <option value="user">User</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            ))}
          </div>
        </section>

        <section className="glass rounded-3xl p-5">
          <h2 className="text-white font-medium mb-4 flex items-center gap-2">
            <Video className="w-4 h-4 text-fuchsia-400" /> Videos ({stats.videos})
          </h2>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {videos.map((v) => (
              <div key={v.id} className="flex items-center gap-3 rounded-xl border border-white/10 p-2.5">
                <video src={v.video_url} muted className="w-16 h-10 rounded object-cover bg-black" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-white truncate">{v.title}</p>
                  <p className="text-xs text-slate-500">
                    {v.profiles?.display_name || v.profiles?.username} &middot; {v.views} views
                  </p>
                </div>
                <button
                  onClick={() => toggleVideoVisibility(v)}
                  className={`text-xs px-3 py-1.5 rounded-lg border ${
                    v.visibility === 'public'
                      ? 'bg-emerald-500/10 text-emerald-300 border-emerald-400/30'
                      : 'bg-slate-700/50 text-slate-400 border-white/10'
                  }`}
                >
                  {v.visibility}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
