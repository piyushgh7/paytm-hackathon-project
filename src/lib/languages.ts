import { LanguageCode } from '@/types/credit';

export interface LanguageConfig {
  code: LanguageCode;
  label: string;
  nativeLabel: string;
  bcp47: string;
  whisperLang: string;
  sampleGreeting: string;
}

export const LANGUAGES: LanguageConfig[] = [
  {
    code: 'hinglish',
    label: 'Hinglish',
    nativeLabel: 'Hinglish',
    bcp47: 'hi-IN',
    whisperLang: 'hi',
    sampleGreeting: 'Namaste! Aapka Soundbox credit check ready hai.',
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    bcp47: 'hi-IN',
    whisperLang: 'hi',
    sampleGreeting: 'नमस्ते! आपका साउंडबॉक्स क्रेडिट ऑफर तैयार है।',
  },
  {
    code: 'kn',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    bcp47: 'kn-IN',
    whisperLang: 'kn',
    sampleGreeting: 'ನಮಸ್ಕಾರ! ನಿಮ್ಮ ಸೌಂಡ್‌ಬಾಕ್ಸ್ ಕ್ರೆಡಿಟ್ ಆಫರ್ ಸಿದ್ಧವಾಗಿದೆ.',
  },
  {
    code: 'ta',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    bcp47: 'ta-IN',
    whisperLang: 'ta',
    sampleGreeting: 'வணக்கம்! உங்கள் சவுண்ட்பாக்ஸ் கடன் சலுகை தயாராக உள்ளது.',
  },
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    bcp47: 'en-IN',
    whisperLang: 'en',
    sampleGreeting: 'Hello! Your Soundbox cash-flow credit offer is ready.',
  },
];

export function getLanguageConfig(code: LanguageCode): LanguageConfig {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

