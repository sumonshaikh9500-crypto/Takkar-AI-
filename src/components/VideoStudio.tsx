import { useState, useRef, useEffect } from 'react';
import {
  Clapperboard, Type, ImageIcon, Loader2, Settings2, ShieldCheck,
  Download, CheckCircle2, XCircle, AlertTriangle, Sparkles, Globe, Lock,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { uploadToBucket, spendCredits, refundCredits } from '@/lib/data';
import { geminiGenerateVideo, isVeoConfigured } from '@/lib/gemini';
import { PLANS, CREDIT_COSTS, hasUnlimited } from '@/lib/plans';
import type { AspectRatio, VideoStyle, GenerationJob } from '@/lib/types';

const DURATIONS = [4, 8];

const STYLE_OPTIONS: { id: VideoStyle; label: string }[] = [
  { id: 'realistic', label: 'Realistic' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'animation', label: 'Animation' },
  { id: 'cartoon', label: 'Cartoon' },
  { id: '3d', label: '3D' },
];

const ASPECT_OPTIONS: { id: AspectRatio; label: string; cls: string }[] = [
  { id: '9:16', label: '9:16 vertical', cls: 'w-4 h-7' },
  { id: '16:9', label: '16:9 landscape', cls: 'w-7 h-4' },
  { id: '1:1', label: '1:1 square', cls: 'w-5 h-5' },
];

const STYLE_HINTS: Record<VideoStyle, string> = {
  realistic: 'Photorealistic, natural lighting, true-to-life detail.',
  cinematic: 'Cinematic film look, dramatic lighting, shallow depth of field.',
  animation: 'High-quality 3D animation style, smooth motion.',
  cartoon: 'Playful cartoon style, bold colors, exaggerated motion.',
  '3d': 'Polished 3D render, soft studio lighting.',
};

export default function VideoStudio({ onPublished }: { onPublished: () => void }) {
  const { profile, refreshProfile } = useAuth();
  const [mode, setMode] = useState<'text' | 'image'>('text');
  const [prompt, setPrompt] = useState('');
  const [title, setTitle] = useState('');
  const [aspect, setAspect] = useState<AspectRatio>('9:16');
  const [style, setStyle] = useState<VideoStyle>('cinematic');
  const [duration, setDuration] = useState(8);
  const [makePublic, setMakePublic] = useState(true);
  const [sourceImage, setSourceImage] = useState<{ url: string } | null>(null);
  const [status, setStatus] = useState<'idle' | 'working' | 'done' | 'failed'>('idle');
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [veoReady, setVeoReady] = useState<boolean | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | null>(null);

  const plan = PLANS[profile?.plan ?? 'free'];

  useEffect(() => {
    isVeoConfigured().then(setVeoReady);
    return () => { if (timerRef.current) window.clearInterval(timerRef.current); };
  }, []);

  const canRender = veoReady === true;

  async function handleImage(file: File) {
    if (!file.type.startsWith('image/')) {
      setFeedback('Please choose an image file.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setFeedback('That image is larger than 8 MB. Please pick a smaller one.');
      return;
    }
    const url = await uploadToBucket('uploads', profile!.id, file, file.type.split('/')[1] || 'jpg');
    if (!url) {
      setFeedback('Upload failed. Please try again.');
      return;
    }
    setSourceImage({ url });
    setFeedback(null);
  }

  function startPolling(target: number) {
    timerRef.current = window.setInterval(() => {
      setProgress((p) => (p + 2 >= target ? target : p + 2));
    }, 3000);
  }

  function stopPolling() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  async function generate() {
    if (!prompt.trim()) {
      setFeedback('Describe what you want to see in the video.');
      return;
    }
    if (mode === 'image' && !sourceImage) {
      setFeedback('Upload your photo first for image-to-video.');
      return;
    }
    setFeedback(null);

    if (!canRender) {
      setStatus('failed');
      setFeedback(
        'Video Engine Ready - Waiting for Pro API Billing Activation. Video rendering needs a Gemini API key with paid Veo access (GEMINI_API_KEY and VEO_ENABLED=true in the database Secrets). Ask AI, Web Search, Create Image and Voice stay fully active meanwhile.'
      );
      return;
    }

    const unlimited = hasUnlimited(profile?.plan);
    const ok = unlimited ? true : await spendCredits(CREDIT_COSTS.video);
    if (!ok) {
      setFeedback('Not enough AI credits. Top up your plan or wait for renewal.');
      return;
    }
    await refreshProfile();

    setStatus('working');
    setProgress(4);
    setStage('Submitting your scene to the AI video engine...');

    const { data: job, error: jobErr } = await supabase
      .from('generation_jobs')
      .insert({
        job_type: 'video',
        mode,
        prompt: prompt.trim(),
        options: {
          aspect_ratio: aspect,
          style,
          duration_seconds: duration,
          identity_preservation: mode === 'image',
          source_image_url: sourceImage?.url ?? null,
        },
        provider: 'google-veo-3',
      })
      .select()
      .maybeSingle();

    const jobId = (job as GenerationJob | null)?.id ?? null;

    try {
      if (jobErr || !jobId) throw new Error('Could not start the generation job. Please try again.');

      startPolling(90);

      const { videoBase64, mimeType } = await geminiGenerateVideo({
        imageUrl: mode === 'image' ? sourceImage!.url : undefined,
        prompt: `${prompt.trim()} ${STYLE_HINTS[style]}`,
        aspectRatio: aspect,
        durationSec: Math.min(duration, Math.max(plan.maxDurationSec, 8)),
      });

      stopPolling();
      setProgress(92);
      setStage('Saving your video...');

      const blob = new Blob(
        [Uint8Array.from(atob(videoBase64), (c) => c.charCodeAt(0))],
        { type: mimeType }
      );
      const videoUrl = await uploadToBucket('videos', profile!.id, blob, 'mp4');
      if (!videoUrl) throw new Error('Could not save the generated video to storage.');

      const videoTitle = title.trim() || prompt.trim().slice(0, 60);
      const { data: savedRow, error: saveErr } = await supabase
        .from('videos')
        .insert({
          title: videoTitle,
          description: prompt.trim().slice(0, 500),
          video_url: videoUrl,
          aspect_ratio: aspect,
          visibility: makePublic ? 'public' : 'private',
          duration_seconds: duration,
        })
        .select()
        .maybeSingle();

      if (saveErr) throw new Error('The video was generated but could not be saved.');

      await supabase
        .from('generation_jobs')
        .update({ status: 'completed', progress: 100, result_url: videoUrl })
        .eq('id', jobId);

      setResultUrl(videoUrl);
      setProgress(100);
      setStage('');
      setStatus('done');
      await refreshProfile();
    } catch (err) {
      stopPolling();
      const msg = err instanceof Error ? err.message : 'Generation failed. Please try again.';
      if (jobId) {
        await supabase
          .from('generation_jobs')
          .update({ status: 'failed', progress: 100, error_message: msg })
          .eq('id', jobId);
      }
      if (!/not connected|Waiting for Pro|Veo/i.test(msg)) {
        if (!hasUnlimited(profile?.plan)) {
          await refundCredits(CREDIT_COSTS.video);
        }
        await refreshProfile();
      }
      setStatus('failed');
      setFeedback(msg);
    }
  }

  function reset() {
    setStatus('idle');
    setProgress(0);
    setResultUrl(null);
    setFeedback(null);
    setStage('');
  }

  const busy = status === 'working';

  return (
    <div className="max-w-6xl mx-auto">
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-white flex items-center gap-3">
          <Clapperboard className="w-7 h-7 text-fuchsia-400" /> Create Video
        </h1>
        <p className="text-slate-400 mt-1">
          Text to video or your photo brought to life - with identity preservation.
        </p>
      </header>

      <div className="grid lg:grid-cols-[1fr_340px] gap-6">
        <div className="glass rounded-3xl p-6 space-y-5">
          <div className="grid grid-cols-2 gap-1 bg-slate-800/60 rounded-xl p-1">
            {([
              { id: 'text', label: 'Text to Video', icon: Type },
              { id: 'image', label: 'Image to Video', icon: ImageIcon },
            ] as const).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setMode(id)}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  mode === id
                    ? 'bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>

          {mode === 'image' && (
            <div className="border border-dashed border-white/20 rounded-2xl p-4">
              {!sourceImage ? (
                <button
                  onClick={() => fileRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 text-slate-300 hover:text-white py-6 text-sm"
                >
                  <ImageIcon className="w-5 h-5" /> Upload your photo (JPG/PNG, max 8 MB)
                </button>
              ) : (
                <div className="flex items-center gap-4">
                  <img src={sourceImage.url} alt="Source" className="w-16 h-16 rounded-xl object-cover border border-white/10" />
                  <div className="text-sm text-slate-300 flex-1">
                    Your photo is attached. Your face and identity will be preserved.
                  </div>
                  <button onClick={() => setSourceImage(null)} className="text-xs text-slate-500 hover:text-slate-300">
                    Remove
                  </button>
                </div>
              )}
              <input ref={fileRef} type="file" accept="image/*" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImage(f); e.target.value = ''; }} />
            </div>
          )}

          <div>
            <label className="text-sm text-slate-300 mb-2 block">Video title (optional)</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Give your video a name"
              className="input-base"
            />
          </div>

          <div>
            <label className="text-sm text-slate-300 mb-2 block">
              Describe the scene {mode === 'image' && 'and what the person should do'}
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              className="input-base resize-none"
              placeholder={
                mode === 'image'
                  ? 'e.g. Make this person walk confidently through a beautiful garden, natural body movement, keep my face exactly the same'
                  : 'e.g. A cinematic shot of a vessel gliding over neon-lit ocean waves at dusk'
              }
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">Aspect ratio</label>
              <div className="flex gap-1.5">
                {ASPECT_OPTIONS.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => setAspect(a.id)}
                    title={a.label}
                    className={`flex items-center justify-center rounded-lg border transition-all ${
                      aspect === a.id ? 'border-cyan-400 bg-cyan-400/10' : 'border-white/15 hover:border-white/30'
                    }`}
                  >
                    <span className={`${a.cls} rounded-sm border ${aspect === a.id ? 'border-cyan-300' : 'border-slate-500'}`} />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">Style</label>
              <select value={style} onChange={(e) => setStyle(e.target.value as VideoStyle)} className="input-base">
                {STYLE_OPTIONS.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">Duration</label>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="input-base"
              >
                {DURATIONS.filter((d) => d <= Math.min(plan.maxDurationSec, 8)).map((d) => (
                  <option key={d} value={d}>{d} seconds</option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer w-fit">
            <input
              type="checkbox"
              checked={makePublic}
              onChange={(e) => setMakePublic(e.target.checked)}
              className="w-4 h-4 accent-fuchsia-500"
            />
            {makePublic ? (
              <span className="flex items-center gap-1.5"><Globe className="w-4 h-4 text-emerald-400" /> Publish to Explore when done</span>
            ) : (
              <span className="flex items-center gap-1.5"><Lock className="w-4 h-4 text-amber-400" /> Keep private (only you can watch)</span>
            )}
          </label>

          {feedback && (
            <div className={`rounded-xl px-4 py-3 text-sm border ${
              status === 'failed'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
            }`}>
              <div className="flex items-start gap-2">
                {status === 'failed'
                  ? <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  : <XCircle className="w-4 h-4 mt-0.5 shrink-0" />}
                <span>{feedback}</span>
              </div>
            </div>
          )}

          {status === 'done' && resultUrl && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
              <div className="flex items-center gap-2 text-emerald-300 text-sm font-medium">
                <CheckCircle2 className="w-4 h-4" /> Your video is ready
              </div>
              <video src={resultUrl} controls autoPlay className="w-full rounded-xl max-h-96 bg-black" />
              <div className="flex flex-wrap gap-2">
                <a href={resultUrl} download className="btn-secondary text-sm">
                  <Download className="w-4 h-4" /> Download MP4
                </a>
                <button onClick={() => onPublished()} className="btn-primary text-sm">
                  Watch in Explore
                </button>
              </div>
            </div>
          )}

          {busy && (
            <div className="rounded-2xl border border-white/10 bg-slate-800/50 p-4">
              <div className="flex items-center gap-2 text-sm text-slate-300 mb-3">
                <Loader2 className="w-4 h-4 animate-spin text-fuchsia-400" />
                {stage || 'Generating your video...'}
              </div>
              <div className="h-2 rounded-full bg-slate-700/60 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-fuchsia-500 to-cyan-400 transition-all duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-xs text-slate-500 mt-2">
                Veo typically takes 1-3 minutes per clip. Keep this page open.
              </p>
            </div>
          )}

          <div className="flex gap-2">
            <button onClick={generate} disabled={busy} className="btn-primary flex-1">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Generate video ({CREDIT_COSTS.video} credits)
            </button>
            {(status === 'failed' || status === 'done') && (
              <button onClick={reset} className="btn-secondary">New video</button>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="glass rounded-3xl p-5">
            <h3 className="text-white font-medium mb-3 flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-cyan-400" /> Plan capability
            </h3>
            <ul className="text-sm text-slate-400 space-y-1.5">
              <li>Plan: <span className="text-white">{plan.name}</span></li>
              <li>Clip length: <span className="text-white">8 to 10 seconds per generation</span></li>
              <li>Credits left: <span className="text-white">{hasUnlimited(profile?.plan) ? 'Unlimited' : profile?.credits ?? 0}</span></li>
              <li>Engine: <span className="text-white">{canRender ? 'Google Veo 3 (live)' : 'Video Engine Ready - Waiting for Pro API Billing Activation'}</span></li>
            </ul>
          </div>

          <div className="glass rounded-3xl p-5">
            <h3 className="text-white font-medium mb-3 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> Identity preservation
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Every photo video runs with identity preservation on: face structure,
              eyes, nose, lips, skin tone and body proportions must stay unchanged
              and recognizable in every frame. Clothing and hairstyle stay consistent
              unless you ask for a change.
            </p>
          </div>

          {!canRender && (
            <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-4">
              <p className="text-sm text-cyan-100 leading-relaxed">
                Video Engine Ready - Waiting for Pro API Billing Activation. Video
                rendering needs a Gemini API key with paid Veo access
                (GEMINI_API_KEY + VEO_ENABLED=true in the database Secrets). Until
                then generation stays off - nothing is faked. Ask AI, Web Search,
                Create Image and Voice are fully active right now.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
