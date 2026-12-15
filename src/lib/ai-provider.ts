import { GoogleGenAI } from '@google/genai';
import Groq from 'groq-sdk';

export type ActiveLLMProvider = 'gemini' | 'groq' | 'xai' | 'none';

export interface ProviderStatus {
  activeLLM: ActiveLLMProvider;
  llmLabel: string;
  whisperAvailable: boolean;
  geminiConfigured: boolean;
  groqConfigured: boolean;
  xaiConfigured: boolean;
}

export function getProviderStatus(): ProviderStatus {
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const groqOrXaiKey = process.env.GROQ_API_KEY?.trim() || '';
  const xaiKeyEnv = process.env.XAI_API_KEY?.trim() || '';

  const geminiConfigured = geminiKey.length > 0;
  const groqConfigured = groqOrXaiKey.startsWith('gsk_');
  const xaiKey = xaiKeyEnv || (groqOrXaiKey.startsWith('xai-') ? groqOrXaiKey : '');
  const xaiConfigured = xaiKey.length > 0;

  let activeLLM: ActiveLLMProvider = 'none';
  let llmLabel = 'No AI Key Configured (.env.local)';

  if (geminiConfigured) {
    activeLLM = 'gemini';
    llmLabel = 'Google Gemini (Flash)';
  } else if (groqConfigured) {
    activeLLM = 'groq';
    llmLabel = 'Groq Llama 3.3 70B Versatile';
  } else if (xaiConfigured) {
    activeLLM = 'xai';
    llmLabel = 'xAI Grok';
  }

  return {
    activeLLM,
    llmLabel,
    whisperAvailable: groqConfigured,
    geminiConfigured,
    groqConfigured,
    xaiConfigured,
  };
}

function extractJsonObject(rawText: string): string {
  const trimmed = rawText.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return trimmed;
  }
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

async function callGeminiWithFallback(params: {
  apiKey: string;
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
}): Promise<{ text: string; modelUsed: string }> {
  const ai = new GoogleGenAI({ apiKey: params.apiKey });
  const candidateModels = ['gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];
  let lastError: unknown = null;

  for (const model of candidateModels) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: params.userPrompt,
        config: {
          systemInstruction: params.systemPrompt,
          responseMimeType: 'application/json',
          temperature: params.temperature,
        },
      });
      if (response.text) {
        return { text: response.text, modelUsed: model };
      }
    } catch (err) {
      lastError = err;
      const msg = (err as Error)?.message || '';
      // Retry next model only if this model is unavailable/404 for this key
      if (msg.includes('404') || msg.includes('NOT_FOUND') || msg.includes('no longer available')) {
        continue;
      }
      throw err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Gemini request failed');
}

export async function generateStructuredJSON<T>(params: {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}): Promise<{ data: T; provider: string; latencyMs: number }> {
  const status = getProviderStatus();
  const start = Date.now();

  if (status.activeLLM === 'none') {
    const err = new Error(
      'Neither GEMINI_API_KEY nor GROQ_API_KEY is configured in .env.local.'
    ) as Error & { code?: string };
    err.code = 'MISSING_API_KEY';
    throw err;
  }

  if (status.activeLLM === 'gemini') {
    const { text, modelUsed } = await callGeminiWithFallback({
      apiKey: process.env.GEMINI_API_KEY!.trim(),
      systemPrompt: params.systemPrompt,
      userPrompt: params.userPrompt,
      temperature: params.temperature ?? 0.2,
    });
    const parsed = JSON.parse(extractJsonObject(text)) as T;
    return {
      data: parsed,
      provider: modelUsed,
      latencyMs: Date.now() - start,
    };
  }

  if (status.activeLLM === 'groq') {
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY!.trim() });
    const completion = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      temperature: params.temperature ?? 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userPrompt },
      ],
    });

    const text = completion.choices[0]?.message?.content;
    if (!text) {
      throw new Error('Groq returned an empty response.');
    }
    const parsed = JSON.parse(extractJsonObject(text)) as T;
    return {
      data: parsed,
      provider: 'groq/llama-3.3-70b-versatile',
      latencyMs: Date.now() - start,
    };
  }

  // xAI Grok fallback
  const xaiKey = (process.env.XAI_API_KEY || process.env.GROQ_API_KEY)!.trim();
  const res = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${xaiKey}`,
    },
    body: JSON.stringify({
      model: 'grok-3-mini',
      temperature: params.temperature ?? 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`xAI Grok request failed with status ${res.status}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = json.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error('xAI Grok returned an empty response.');
  }
  const parsed = JSON.parse(extractJsonObject(text)) as T;
  return {
    data: parsed,
    provider: 'xai/grok-3-mini',
    latencyMs: Date.now() - start,
  };
}
