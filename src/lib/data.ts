import { supabase } from './supabase';
import type { Profile } from './types';
import type { Session } from '@supabase/supabase-js';

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) return null;
  return (data as Profile) ?? null;
}

export async function updateProfile(
  userId: string,
  patch: Partial<Pick<Profile, 'username' | 'display_name' | 'bio' | 'avatar_url'>>
): Promise<{ error: string | null }> {
  const { error } = await supabase.from('profiles').update(patch).eq('id', userId);
  return { error: error ? cleanError(error.message) : null };
}

export async function spendCredits(amount: number): Promise<boolean> {
  const { data, error } = await supabase.rpc('consume_credits', { p_amount: amount });
  if (error) return false;
  return data === true;
}

export async function refundCredits(amount: number): Promise<void> {
  if (!amount) return;
  await supabase.rpc('refund_credits', { p_amount: amount });
}

export async function uploadToBucket(
  bucket: 'avatars' | 'videos' | 'uploads',
  userId: string,
  file: Blob,
  ext: string
): Promise<string | null> {
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
  });
  if (error) return null;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

export function cleanError(raw: string): string {
  if (raw.includes('Login failed') || raw.includes('Invalid login credentials')) {
    return 'Wrong email or password. Please try again.';
  }
  if (raw.includes('already registered') || raw.includes('already been registered')) {
    return 'This email already has an account. Please sign in instead.';
  }
  if (raw.includes('Password')) {
    return 'Password must be at least 6 characters.';
  }
  if (raw.includes('row-level security')) {
    return 'You don\'t have permission for that action.';
  }
  return raw;
}

export type { Session };
