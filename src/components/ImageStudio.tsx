import { useEffect, useRef, useState } from 'react';
import { UploadCloud, Loader2, Wand2, Sparkles, Download, ShieldCheck, Film, WandSparkles } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { uploadToBucket, spendCredits, refundCredits } from '@/lib/data';
import { applyPreviewFilter, FILTERS } from '@/lib/imaging';
import { geminiGenerateImage, isGeminiConfigured } from '@/lib/gemini';
import { CREDIT_COSTS } from '@/lib/plans';

export default function ImageStudio({ onGoVideo }: { onGoVideo: () => void }) {
  const { profile, refreshProfile } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<{ url: string; path: string } | null>(null);
  const [filter, setFilter] = useState<string>('none');
  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [geminiReady, setGeminiReady] = useState<boolean | null>(null);

  useEffect(() => {
    isGeminiConfigured().then(setGeminiReady);
  }, []);

  const filterDef = FILTERS.find((f) => f.id === filter);

  async function handleFile(file: File) {
    setError(null);
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (JPG, PNG, WebP).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('That image is larger than 8 MB. Please pick a smaller one.');
      return;
    }
    setUploading(true);
    const url = await uploadToBucket('uploads', profile!.id, file, file.type.split('/')[1] || 'jpg');
    setUploading(false);
    if (!url) {
      setError('Upload failed. Please try again.');
      return;
    }
    setSource({ url, path: url });
  }

  function downloadProcessedImage() {
    if (!source) return;
    applyPreviewFilter(source.url, filter).then((canvas) => {
      const link = document.createElement('a');
      link.download = `takkar-ai-${filter}-${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    });
  }

  async function generateEdit() {
    if (!prompt.trim() || !source) return;
    setError(null);
    setGenerating(true);

    if (geminiReady === false) {
      setError(
        'Image generation needs the Gemini API key. Once GEMINI_API_KEY is added in the database Secrets, your creations run for real. Preview filters still work meanwhile.'
      );
      setGenerating(false);
      return;
    }

    const ok = await spendCredits(CREDIT_COSTS.image);
    if (!ok) {
      setError('Not enough AI credits. Upgrade your plan for more.');
      setGenerating(false);
      return;
    }

    try {
      const { url } = await geminiGenerateImage(prompt.trim(), source.url);
      setSource({ url, path: url });
      setPrompt('');
      await refreshProfile();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'The edit failed. Please try again.';
      setError(msg);
      if (!/not connected|Waiting for Pro/i.test(msg)) {
        await refundCredits(CREDIT_COSTS.image);
        await refreshProfile();
      }
    } finally {
      setGenerating(false);
    }
  }

  async function generateFromText() {
    if (!prompt.trim() || generating) return;
    setError(null);
    setGenerating(true);

    if (geminiReady === false) {
      setError(
        'Image generation needs the Gemini API key. Once GEMINI_API_KEY is added in the database Secrets, your creations run for real.'
      );
      setGenerating(false);
      return;
    }

    const ok = await spendCredits(CREDIT_COSTS.image);
    if (!ok) {
      setError('Not enough AI credits. Upgrade your plan for more.');
      setGenerating(false);
      return;
    }

    try {
      const { url } = await geminiGenerateImage(prompt.trim());
      setSource({ url, path: url });
      setPrompt('');
      await refreshProfile();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Generation failed. Please try again.';
      setError(msg);
      if (!/not connected|Waiting for Pro/i.test(msg)) {
        await refundCredits(CREDIT_COSTS.image);
        await refreshProfile();
      }
    } finally {
      setGenerating(false);
    }
  }

  const busy = uploading || generating;

  return (
    <div className="max-w-6xl mx-auto">
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-white flex items-center gap-3">
          <Wand2 className="w-7 h-7 text-cyan-400" /> Create Image
        </h1>
        <p className="text-slate-400 mt-1">
          Upload a photo, edit it with AI, and turn it into a video.
        </p>
      </header>

      <div className="grid lg:grid-cols-[1fr_360px] gap-6">
        <div className="glass rounded-3xl p-6 flex flex-col items-center justify-center min-h-[420px]">
          {!source ? (
            <button
              onClick={() => fileRef.current?.click()}
              className="flex flex-col items-center gap-4 text-center group"
            >
              <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-cyan-500/20 to-violet-500/20 border border-cyan-400/30 flex items-center justify-center group-hover:scale-105 transition-transform">
                {uploading ? (
                  <Loader2 className="w-10 h-10 text-cyan-300 animate-spin" />
                ) : (
                  <UploadCloud className="w-10 h-10 text-cyan-300" />
                )}
              </div>
              <div>
                <p className="text-white font-medium">Upload your photo</p>
                <p className="text-sm text-slate-500 mt-1">JPG, PNG or WebP up to 8 MB</p>
              </div>
            </button>
          ) : (
            <div className="w-full flex flex-col items-center gap-4">
              {generating && (
                <div className="flex items-center gap-2 text-sm text-fuchsia-300">
                  <Loader2 className="w-4 h-4 animate-spin" /> Editing your photo with AI...
                </div>
              )}
              <img
                src={source.url}
                alt="Working image"
                className={`max-h-[480px] rounded-2xl border border-white/10 transition-opacity ${generating ? 'opacity-60' : ''}`}
                style={{ filter: filterDef?.css }}
              />
              <div className="flex flex-wrap justify-center gap-2">
                <button onClick={downloadProcessedImage} className="btn-secondary text-sm">
                  <Download className="w-4 h-4" /> Download
                </button>
                <button
                  onClick={() => setSource(null)}
                  className="btn-secondary text-sm text-slate-400"
                >
                  Choose another
                </button>
              </div>
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              e.target.value = '';
            }}
          />
        </div>

        <div className="space-y-4">
          <div className="glass rounded-3xl p-5">
            <h3 className="text-white font-medium mb-3 flex items-center gap-2">
              <WandSparkles className="w-4 h-4 text-fuchsia-400" /> AI edit
            </h3>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              className="input-base resize-none"
              placeholder="e.g. Make my hairstyle stylish / change the background to a garden / make it cinematic"
            />
            <button
              onClick={generateEdit}
              disabled={busy || !source || !prompt.trim()}
              className="btn-primary w-full mt-3"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Edit with AI ({CREDIT_COSTS.image} credits)
            </button>
            <p className="text-xs text-slate-500 mt-2">
              The AI keeps your face and identity unchanged unless you ask for a change. No caps,
              hats or glasses are added unless you ask for them.
            </p>
          </div>

          <div className="glass rounded-3xl p-5">
            <h3 className="text-white font-medium mb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-fuchsia-400" /> Generate from text
            </h3>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={2}
              className="input-base resize-none"
              placeholder="e.g. An ultra-realistic portrait of a fisherman at golden hour on a wooden boat"
            />
            <button
              onClick={generateFromText}
              disabled={busy || !prompt.trim()}
              className="btn-primary w-full mt-3"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              Generate image ({CREDIT_COSTS.image} credits)
            </button>
            <p className="text-xs text-slate-500 mt-2">
              Creates a brand new ultra-realistic image from your description, no photo needed.
            </p>
          </div>

          <div className="glass rounded-3xl p-5">
            <h3 className="text-white font-medium mb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" /> Preview filters
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilter(f.id)}
                  className={`text-xs py-2 px-2 rounded-xl border transition-all ${
                    filter === f.id
                      ? 'border-cyan-400 bg-cyan-400/10 text-cyan-200'
                      : 'border-white/10 text-slate-400 hover:border-white/25'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-3">
              Filters render in real time and are baked into the download.
            </p>
          </div>

          <div className="glass rounded-3xl p-5">
            <h3 className="text-white font-medium mb-3 flex items-center gap-2">
              <Film className="w-4 h-4 text-fuchsia-400" /> Animate this photo
            </h3>
            <p className="text-sm text-slate-400 mb-3">
              Take this photo to the video studio and describe the scene - walking,
              talking, dancing - with your face preserved.
            </p>
            <button
              onClick={onGoVideo}
              disabled={!source}
              className="btn-secondary w-full text-sm justify-center"
            >
              Continue to video studio
            </button>
          </div>

          <div className="glass rounded-3xl p-5">
            <h3 className="text-white font-medium mb-2 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> Identity protection
            </h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Your face stays yours. Identity preservation is enforced for every
              AI edit and video: facial structure, skin tone, eyes, nose and lips
              must remain unchanged.
            </p>
          </div>

          {geminiReady === false && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
              <p className="text-sm text-amber-200">
                AI image generation activates when the Gemini API key is added as
                GEMINI_API_KEY in the database Secrets. Preview filters work right now.
              </p>
            </div>
          )}

          {error && (
            <p className="text-sm text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
