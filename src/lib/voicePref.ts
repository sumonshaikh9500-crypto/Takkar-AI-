import type { VoiceGender } from './voice';

const KEY = 'takkar-voice-gender';

export function getVoiceGender(): VoiceGender {
  try {
    const stored = window.localStorage.getItem(KEY);
    if (stored === 'male' || stored === 'female') return stored;
  } catch { /* storage unavailable */ }
  return 'female';
}

export function setVoiceGender(gender: VoiceGender): void {
  try {
    window.localStorage.setItem(KEY, gender);
  } catch { /* storage unavailable */ }
}
