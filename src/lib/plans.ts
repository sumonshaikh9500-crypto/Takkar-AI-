import type { PlanId } from './types';

export interface PlanConfig {
  id: PlanId;
  name: string;
  priceMonthly: number;
  priceYearly?: number;
  credits: number; // -1 = unlimited
  maxDurationSec: number;
  maxHeight: number;
  blurb: string;
  features: string[];
  cta: string;
}

export const PLANS: Record<PlanId, PlanConfig> = {
  free: {
    id: 'free',
    name: 'Free Starter',
    priceMonthly: 0,
    credits: 50,
    maxDurationSec: 8,
    maxHeight: 720,
    blurb: 'Everything you need to start creating.',
    features: [
      '50 AI credits on sign up (about 3 videos)',
      'AI assistant and web search: free',
      'Realistic image edits: 2 credits each',
      '8 to 10 second AI videos: 15 credits each',
      'Publish to the public feed',
    ],
    cta: 'Included free',
  },
  pro: {
    id: 'pro',
    name: 'Pro Top-Up',
    priceMonthly: 12,
    credits: 400,
    maxDurationSec: 8,
    maxHeight: 1080,
    blurb: 'A monthly pack of credits for daily creators.',
    features: [
      '400 AI credits every month',
      'About 26 videos or 200 image edits',
      'Advanced AI voices and languages',
      'Full video editor with music mixing',
      'Priority generation queue',
    ],
    cta: 'Top up 1 month',
  },
  premium: {
    id: 'premium',
    name: 'Pro Top-Up (1 Year)',
    priceMonthly: 9,
    priceYearly: 108,
    credits: 6000,
    maxDurationSec: 8,
    maxHeight: 1080,
    blurb: 'The annual pack: 12 months of credits for the price of 9.',
    features: [
      '6000 AI credits for the year',
      'About 400 videos per year',
      'All Pro features included',
      'Best value per credit',
      'Highest priority generation queue',
    ],
    cta: 'Top up 1 year',
  },
  unlimited: {
    id: 'unlimited',
    name: 'Unlimited Creator',
    priceMonthly: 39,
    credits: -1,
    maxDurationSec: 8,
    maxHeight: 1080,
    blurb: 'Unlimited generations and priority access.',
    features: [
      'Unlimited videos and image edits',
      'Unlimited chat and web search',
      'Priority access to new engines first',
      'Creator analytics and channel tools',
      'Dedicated support',
    ],
    cta: 'Go unlimited',
  },
};

export function hasUnlimited(plan: PlanId | undefined): boolean {
  return plan === 'unlimited';
}

export const CREDIT_COSTS = {
  video: 15,
  image: 2,
  voice: 1,
  chat: 0,
} as const;
