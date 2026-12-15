import { NextRequest, NextResponse } from 'next/server';
import Groq from 'groq-sdk';
import { getLanguageConfig } from '@/lib/languages';
import { LanguageCode } from '@/types/credit';

export async function POST(req: NextRequest) {
  try {
    const groqKey = process.env.GROQ_API_KEY?.trim() || '';
    // Groq Whisper requires a Groq key (gsk_*); xAI Grok keys (xai-*) do not host Whisper
    if (!groqKey || !groqKey.startsWith('gsk_')) {
      return NextResponse.json(
        {
          fallbackToWebSpeech: true,
          reason:
            'Groq Whisper key (gsk_*) not configured; client uses Web Speech API fallback.',
        },
        { status: 200 }
      );
    }

    const formData = await req.formData();
    const audioFile = formData.get('audio');
    const langCode = (formData.get('language') as LanguageCode) || 'hinglish';
    const langCfg = getLanguageConfig(langCode);

    if (!audioFile || !(audioFile instanceof File)) {
      return NextResponse.json({ error: 'Audio file is required' }, { status: 400 });
    }

    const groq = new Groq({ apiKey: groqKey });
    const transcription = await groq.audio.transcriptions.create({
      file: audioFile,
      model: 'whisper-large-v3-turbo',
      language: langCfg.whisperLang,
      response_format: 'json',
      temperature: 0.0,
    });

    return NextResponse.json({
      text: transcription.text?.trim() || '',
      provider: 'groq/whisper-large-v3-turbo',
      fallbackToWebSpeech: false,
    });
  } catch (error) {
    const err = error as Error;
    return NextResponse.json(
      {
        fallbackToWebSpeech: true,
        error: err.message || 'Transcription failed',
      },
      { status: 200 }
    );
  }
}
