export interface AiCapability {
  id: string;
  label: string;
  description: string;
  envKey: string;
  /** True when the capability is active with a Gemini API key alone. */
  gemini: boolean;
}

export const AI_CAPABILITIES: AiCapability[] = [
  {
    id: 'llm',
    label: 'Language model',
    description: 'Conversational answers, stories, scripts, translations',
    envKey: 'GEMINI_API_KEY',
    gemini: true,
  },
  {
    id: 'vision',
    label: 'Image understanding',
    description: 'Ask questions about photos and documents',
    envKey: 'GEMINI_API_KEY',
    gemini: true,
  },
  {
    id: 'search',
    label: 'Grounded web search',
    description: 'Real web results with source links',
    envKey: 'GEMINI_API_KEY',
    gemini: true,
  },
  {
    id: 'image_edit',
    label: 'Generative image editing',
    description: 'Hairstyle, outfit and background edits that preserve identity',
    envKey: 'GEMINI_API_KEY',
    gemini: true,
  },
  {
    id: 'video',
    label: 'AI video generation (Veo)',
    description: 'Text-to-video and image-to-video with identity preservation',
    envKey: 'GEMINI_API_KEY + VEO_ENABLED (paid Veo access)',
    gemini: false,
  },
  {
    id: 'tts',
    label: 'Studio AI voices',
    description: 'Premium narration voices with lip-sync',
    envKey: 'ELEVENLABS_API_KEY',
    gemini: false,
  },
];

export interface AssistantReply {
  text: string;
  searchedWeb: boolean;
}

export type SocialPlatform = 'youtube' | 'instagram' | 'facebook';

export const SOCIAL_PACKS: { id: SocialPlatform; label: string; emoji: string }[] = [
  { id: 'youtube', label: 'YouTube Shorts', emoji: '▶' },
  { id: 'instagram', label: 'Instagram Reels', emoji: '◎' },
  { id: 'facebook', label: 'Facebook Post', emoji: 'f' },
];

export function socialPackPrompt(platform: SocialPlatform, topic?: string): string {
  const subject = topic?.trim()
    ? `Topic: "${topic.trim()}".`
    : 'Pick a trending, broadly appealing topic yourself.';
  const platformName = SOCIAL_PACKS.find((p) => p.id === platform)?.label ?? platform;
  return `Create a ready-to-post viral ${platformName} content pack. ${subject}

Reply in the user's language with these clean sections (no markdown symbols):
1. HOOK: one scroll-stopping opening line.
2. SCRIPT: a fast-paced spoken script with timing beats.
3. CAPTION: a punchy post caption.
4. HASHTAGS: 10-15 high-reach hashtags, space separated, no symbols like # explained aloud.
Keep it short, punchy and optimized for the platform's algorithm.`;
}

export const SUMMARY_PROMPT = "Give me a 1-second quick summary: reply with only 3 to 5 ultra-short bullet-style lines (plain numbers 1. 2. 3.) capturing the key points of our conversation so far. Reply in the user's exact language. Keep every line under 12 words.";

const HELP_TEXT = `I'm the TAKKAR AI assistant. Here is what I can do right now:

1. Answer any question in detail - tap the search icon for answers grounded in real web results.
2. Write stories, poems, shayari, scripts, captions and hashtags.
3. Translate between Hindi, English, Bengali and more.
4. Understand photos - attach an image and ask about it.
5. Remember our conversation - everything stays in the thread you pick.

I can also create videos from text or your photo in the Create Video studio.`;

export function buildAssistantReply(userText: string): AssistantReply {
  const q = userText.trim();
  const lower = q.toLowerCase();

  if (
    /(who\s+(built|created|made|owns|developed)|kisne\s+banaya|kaun\s+banaya|kisne\s+banaye|creator\s+of\s+takkar|owner\s+of\s+takkar|baniyechhe|baniyeche|banalo|কে\s*বানিয়ে|কে\s*বানিয়ে|কে\s*তৈরি|किसने\s*बनाया|कौन\s*बनाया)/i.test(
      lower
    )
  ) {
    if (/[\u0980-\u09FF]/.test(q)) {
      return {
        text: 'মুম্বাইয়ে থাকেন আমার বস, উনি অনেক পরিশ্রম করে আমাকে তৈরি করেছেন, ওনার নাম সুমন শেখ। ✨',
        searchedWeb: false,
      };
    }
    if (/[\u0900-\u097F]/.test(q)) {
      return {
        text: 'मुंबई में रहते हैं मेरे बॉस, उन्होंने बहुत मेहनत करके मुझे बनाया है, उनका नाम है सुमन शेख। ✨',
        searchedWeb: false,
      };
    }
    return {
      text: 'Mumbai mein rehte hain mere Boss, unhone bahut mehnat karke mujhe banaya hai, unka naam hai Sumon Shaikh.',
      searchedWeb: false,
    };
  }

  if (/(what can you do|help|how does|how to|kya kar)/i.test(lower)) {
    return { text: HELP_TEXT, searchedWeb: false };
  }

  if (/^(hi|hello|hey|namaste|salaam|good (morning|evening|afternoon))/i.test(lower)) {
    return {
      text: `Hello! Welcome to TAKKAR AI - Think It. Create It.\n\n${HELP_TEXT}`,
      searchedWeb: false,
    };
  }

  if (/[\u0980-\u09FF]/.test(q)) {
    return {
      text: 'দুঃখিত, এই মুহূর্তে সার্ভার একটু ব্যস্ত আছে। অনুগ্রহ করে কয়েক সেকেন্ড পর আবার চেষ্টা করুন। 🙏',
      searchedWeb: false,
    };
  }

  if (/[\u0900-\u097F]/.test(q)) {
    return {
      text: 'माफ़ कीजिए, अभी सर्वर पर थोड़ा ज़्यादा लोड है। कृपया कुछ सेकंड बाद दोबारा कोशिश करें। 🙏',
      searchedWeb: false,
    };
  }

  return {
    text: `I noted your message: "${q}".\n\n${HELP_TEXT}\n\nFull conversational answers activate when the Gemini API key is added as GEMINI_API_KEY in the database Secrets.`,
    searchedWeb: false,
  };
}
