import { Check, Sparkles, Zap, Crown, Infinity as InfinityIcon, ShieldAlert } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { PLANS, CREDIT_COSTS } from '@/lib/plans';
import type { PlanId } from '@/lib/types';

const planIcons: Record<PlanId, typeof Sparkles> = {
  free: Sparkles,
  pro: Zap,
  premium: Crown,
  unlimited: InfinityIcon,
};

export default function PlansPage() {
  const { profile } = useAuth();

  return (
    <div className="max-w-5xl mx-auto">
      <header className="mb-8 text-center">
        <h1 className="text-3xl font-bold text-white">Plans &amp; Top-Up</h1>
        <p className="text-slate-400 mt-2">
          Start free with 50 credits. Top up when your creations demand more.
        </p>
      </header>

      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-5 mb-10">
        {(Object.values(PLANS) as (typeof PLANS)[PlanId][]).map((plan) => {
          const Icon = planIcons[plan.id];
          const current = profile?.plan === plan.id;
          return (
            <div
              key={plan.id}
              className={`glass rounded-3xl p-6 flex flex-col relative ${
                plan.id === 'unlimited'
                  ? 'border-cyan-400/50 ring-1 ring-cyan-400/30'
                  : plan.id === 'pro'
                  ? 'border-fuchsia-400/50 ring-1 ring-fuchsia-400/30'
                  : ''
              }`}
            >
              {plan.id === 'pro' && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[11px] bg-gradient-to-r from-fuchsia-600 to-violet-600 text-white px-3 py-1 rounded-full">
                  Most popular
                </span>
              )}
              {plan.id === 'unlimited' && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-[11px] bg-gradient-to-r from-cyan-500 to-blue-600 text-white px-3 py-1 rounded-full">
                  Best for pros
                </span>
              )}
              <div className="flex items-center gap-2 mb-3">
                <Icon className={`w-5 h-5 ${
                  plan.id === 'free' ? 'text-slate-300'
                  : plan.id === 'pro' ? 'text-fuchsia-400'
                  : plan.id === 'premium' ? 'text-amber-400'
                  : 'text-cyan-400'
                }`} />
                <h2 className="text-white font-semibold">{plan.name}</h2>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-bold text-white">
                  {plan.id === 'unlimited' ? `$${plan.priceMonthly}` : plan.id === 'premium' ? `$${plan.priceYearly}` : `$${plan.priceMonthly}`}
                </span>
                <span className="text-slate-400 text-sm">
                  {plan.id === 'premium' ? '/year' : plan.id === 'unlimited' ? '/month' : plan.id === 'pro' ? '/month' : 'on sign up'}
                </span>
              </div>
              {plan.id === 'premium' && (
                <p className="text-xs text-emerald-300 mt-1">
                  12 months for the price of 9 ($9/month equivalent)
                </p>
              )}
              <p className="text-sm text-slate-400 mt-2">{plan.blurb}</p>

              <ul className="space-y-2.5 my-5 flex-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-slate-300">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> {f}
                  </li>
                ))}
              </ul>

              <div className="text-xs text-slate-500 mb-3">
                {plan.credits === -1
                  ? 'Unlimited generations · priority access'
                  : `${plan.credits} credits · ${plan.id === 'free' ? 'granted at sign up' : 'renews ' + (plan.id === 'premium' ? 'yearly' : 'monthly')}`}
              </div>

              {current ? (
                <button disabled className="w-full py-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 text-sm border border-emerald-400/30">
                  Your current plan
                </button>
              ) : plan.id === 'free' ? (
                <button disabled className="w-full btn-secondary text-sm justify-center">
                  Included free
                </button>
              ) : (
                <button
                  disabled
                  title="Checkout activates as soon as payments are connected"
                  className="btn-primary w-full text-sm justify-center opacity-80"
                >
                  {plan.cta}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="glass rounded-2xl p-5 mb-6">
        <h3 className="text-white font-medium mb-3">Credit costs</h3>
        <div className="grid sm:grid-cols-3 gap-3 text-sm text-slate-300">
          <p>Video (8 to 10 seconds): <span className="text-white">{CREDIT_COSTS.video} credits</span></p>
          <p>Image generation or edit: <span className="text-white">{CREDIT_COSTS.image} credits</span></p>
          <p>Ask AI and web search: <span className="text-white">free</span></p>
        </div>
        <p className="text-xs text-slate-500 mt-3">
          Failed generations never charge you: credits are automatically refunded when
          the engine cannot finish your job.
        </p>
      </div>

      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
        <h3 className="text-amber-200 font-medium flex items-center gap-2 mb-2">
          <ShieldAlert className="w-4 h-4" /> About payments
        </h3>
        <p className="text-sm text-amber-200/80 leading-relaxed">
          Secure checkout with Stripe is not connected for this project yet, so the top-up
          buttons are paused. The full flow is ready: once Stripe is connected, these
          buttons open real checkout sessions with the prices and renewal terms shown
          above, and credits are added automatically after payment.
        </p>
      </div>
    </div>
  );
}
