import { useState } from 'react';
import {
  MessageSquare, Clapperboard, Wand2, Scissors, Flame,
  Search, User, CreditCard, Shield, Menu, X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { getVoiceGender, setVoiceGender } from '@/lib/voicePref';
import type { VoiceGender } from '@/lib/voice';
import AssistantChat from '@/components/AssistantChat';
import VideoStudio from '@/components/VideoStudio';
import ImageStudio from '@/components/ImageStudio';
import VideoEditorPage from '@/components/VideoEditorPage';
import ExploreFeed from '@/components/ExploreFeed';
import UniversalSearch from '@/components/UniversalSearch';
import ProfilePage from '@/components/ProfilePage';
import PlansPage from '@/components/PlansPage';
import AdminPanel from '@/components/AdminPanel';

type PageId =
  | 'chat' | 'video' | 'image' | 'editor' | 'explore'
  | 'search' | 'profile' | 'plans' | 'admin';

const NAV: { id: PageId; label: string; icon: any; tag?: string }[] = [
  { id: 'chat', label: 'Ask AI', icon: MessageSquare },
  { id: 'video', label: 'Create Video', icon: Clapperboard, tag: 'New' },
  { id: 'image', label: 'Create Image', icon: Wand2 },
  { id: 'editor', label: 'Edit Video', icon: Scissors },
  { id: 'explore', label: 'Explore', icon: Flame },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'plans', label: 'Plans', icon: CreditCard },
  { id: 'admin', label: 'Admin', icon: Shield },
];

export default function Shell() {
  const { profile } = useAuth();
  const [page, setPage] = useState<PageId>('chat');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [voiceGender, setVoiceGenderState] = useState<VoiceGender>(() => getVoiceGender());

  function pickVoice(g: VoiceGender) {
    setVoiceGender(g);
    setVoiceGenderState(g);
    window.speechSynthesis?.cancel();
  }

  function go(p: PageId) {
    setPage(p);
    setMobileOpen(false);
  }

  const navItems = NAV.filter((n) => n.id !== 'admin' || profile?.role === 'admin');

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 z-40 h-screen w-64 shrink-0 border-r border-white/5 bg-[#0a0a14]/95 backdrop-blur-xl flex flex-col transition-transform duration-300 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5">
          <button onClick={() => go('chat')} className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-fuchsia-500 via-violet-500 to-cyan-400 flex items-center justify-center shadow-[0_0_18px_rgba(217,70,239,0.45)]">
              <span className="text-white font-black text-lg leading-none">T</span>
            </div>
            <div className="text-left">
              <p className="text-white font-bold tracking-tight leading-none">TAKKAR AI</p>
              <p className="text-[10px] text-slate-500 mt-0.5 italic">Think It. Create It.</p>
            </div>
          </button>
          <button onClick={() => setMobileOpen(false)} className="lg:hidden btn-ghost p-1.5">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {navItems.map(({ id, label, icon: Icon, tag }) => (
            <button
              key={id}
              onClick={() => go(id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                page === id
                  ? 'bg-gradient-to-r from-fuchsia-600/25 to-cyan-500/15 text-white border border-fuchsia-400/30'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <Icon className={`w-4.5 h-4.5 w-[18px] h-[18px] ${page === id ? 'text-fuchsia-400' : ''}`} />
              {label}
              {tag && (
                <span className="ml-auto text-[10px] bg-fuchsia-500/20 text-fuchsia-300 px-2 py-0.5 rounded-full">
                  {tag}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-white/5">
          <div className="glass rounded-2xl p-3.5">
            <div className="flex items-center gap-3">
              <img
                src={profile?.avatar_url || `https://api.dicebear.com/9.x/thumbs/svg?seed=${profile?.id}`}
                alt=""
                className="w-9 h-9 rounded-full bg-slate-700"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-white truncate">{profile?.display_name || profile?.username}</p>
                <p className="text-xs text-slate-500">{profile?.credits} credits &middot; {profile?.plan}</p>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 bg-black/60 z-30 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Main */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden sticky top-0 z-20 flex items-center justify-between px-4 py-3 bg-[#0a0a14]/90 backdrop-blur-xl border-b border-white/5">
          <button onClick={() => setMobileOpen(true)} className="btn-ghost p-2">
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-fuchsia-500 via-violet-500 to-cyan-400 flex items-center justify-center shadow-[0_0_14px_rgba(217,70,239,0.45)]">
              <span className="text-white font-black text-sm leading-none">T</span>
            </div>
            <span className="text-white font-bold">TAKKAR AI</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex rounded-full border border-white/15 overflow-hidden">
              <button
                onClick={() => pickVoice('female')}
                title="Female voice"
                className={`px-2.5 py-1 text-xs transition-colors ${
                  voiceGender === 'female' ? 'bg-fuchsia-500/30 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                👩 Female
              </button>
              <button
                onClick={() => pickVoice('male')}
                title="Male voice"
                className={`px-2.5 py-1 text-xs transition-colors border-l border-white/15 ${
                  voiceGender === 'male' ? 'bg-cyan-500/30 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                👨 Male
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="hidden lg:flex justify-end mb-2">
            <div className="flex rounded-full border border-white/15 overflow-hidden">
              <button
                onClick={() => pickVoice('female')}
                title="Female voice"
                className={`px-3 py-1.5 text-xs transition-colors ${
                  voiceGender === 'female' ? 'bg-fuchsia-500/30 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                👩 Female
              </button>
              <button
                onClick={() => pickVoice('male')}
                title="Male voice"
                className={`px-3 py-1.5 text-xs transition-colors border-l border-white/15 ${
                  voiceGender === 'male' ? 'bg-cyan-500/30 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                👨 Male
              </button>
            </div>
          </div>
          {page === 'chat' && <AssistantChat voiceGender={voiceGender} onVoiceChange={pickVoice} />}
          {page === 'video' && <VideoStudio onPublished={() => go('explore')} />}
          {page === 'image' && <ImageStudio onGoVideo={() => go('video')} />}
          {page === 'editor' && <VideoEditorPage />}
          {page === 'explore' && <ExploreFeed />}
          {page === 'search' && <UniversalSearch />}
          {page === 'profile' && <ProfilePage />}
          {page === 'plans' && <PlansPage />}
          {page === 'admin' && <AdminPanel />}
        </main>
      </div>
    </div>
  );
}
