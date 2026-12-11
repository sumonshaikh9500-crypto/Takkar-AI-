export type VoiceGender = 'female' | 'male';

function detectLanguage(text: string): string {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN'; // Bengali
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN'; // Hindi
  return 'en-IN'; // Default Indian English
}

export function cleanSpeechText(value: string): string {
  return value
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/[*#_~`>|]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*[-+]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function chooseVoice(gender: VoiceGender, lang: string): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const langPrefix = lang.split('-')[0].toLowerCase();
  const femaleNames =
    /female|woman|zira|samantha|karen|victoria|susan|hazel|aria|jenny|veena|heera|raveena|swara|lekha|kalpana|tanishaa|tanisha|priya|aditi|nisha|mousumi|nandini/i;
  const maleNames =
    /male|man|david|daniel|alex|james|mark|george|guy|ryan|ravi|madhur|hemant|prabhat|bashkar|bhaskar|arjun|kabir|sayan|subho/i;
  const preferred = gender === 'female' ? femaleNames : maleNames;

  // 1. पहले ठीक उसी भाषा (bn-IN / bn-BD या hi-IN) की आवाज़ ढूंढें
  const langVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(langPrefix)
  );

  if (langVoices.length > 0) {
    return (
      langVoices.find((v) => preferred.test(v.name)) ??
      langVoices[0]
    );
  }

  // 2. बंगाली या हिंदी के लिए कभी भी अंग्रेजी आवाज़ पर न जाएं (null रहने दें ताकि फोन का TTS इंजन खुद सही भाषा चुने)
  if (langPrefix === 'bn' || langPrefix === 'hi') {
    return null;
  }

  return (
    voices.find((v) => preferred.test(v.name) && /^en/i.test(v.lang)) ??
    voices.find((v) => preferred.test(v.name)) ??
    voices[0]
  );
}

export function speakCleanText(
  value: string,
  gender: VoiceGender,
  onStart: () => void,
  onEnd: () => void
): void {
  const text = cleanSpeechText(value);
  if (!text || !('speechSynthesis' in window)) return;

  const detectedLang = detectLanguage(text);
  window.speechSynthesis.cancel();

  const startSpeaking = () => {
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 2500));
    const selectedVoice = chooseVoice(gender, detectedLang);

    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }
    utterance.lang = selectedVoice?.lang ?? detectedLang;
    utterance.rate = 0.95;
    utterance.pitch = gender === 'female' ? 1.08 : 0.92;
    utterance.onstart = onStart;
    utterance.onend = onEnd;
    utterance.onerror = onEnd;

    window.speechSynthesis.speak(utterance);
  };

  // मोबाइल Chrome में आवाज़ों की लिस्ट लोड होने का इंतज़ार करें
  if (window.speechSynthesis.getVoices().length === 0) {
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.onvoiceschanged = null;
      startSpeaking();
    };
    setTimeout(startSpeaking, 250);
  } else {
    startSpeaking();
  }
}
