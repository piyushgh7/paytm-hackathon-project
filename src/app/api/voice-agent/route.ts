import { NextRequest, NextResponse } from 'next/server';
import { buildTelemetrySummaryForLLM, getMerchantById } from '@/data/merchants';
import { generateStructuredJSON } from '@/lib/ai-provider';
import { getLanguageConfig } from '@/lib/languages';
import { LanguageCode, OfferTerms, VoiceAgentResponse } from '@/types/credit';

interface VoiceRequestBody {
  merchantId: string;
  language: LanguageCode;
  utterance: string;
  currentOffer: OfferTerms;
  aaConnected?: boolean;
  history?: Array<{ role: 'merchant' | 'assistant'; text: string }>;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as VoiceRequestBody;
    const merchant = getMerchantById(body.merchantId || 'kirana-hsr');
    const langCfg = getLanguageConfig(body.language || 'hinglish');
    const currentOffer = body.currentOffer || merchant.defaultOffer;
    const aaConnected = Boolean(body.aaConnected);

    const maxEligible =
      merchant.aaBoostEligible && aaConnected ? 35000 : merchant.maxEligibleCap;

    const languageInstructions: Record<LanguageCode, string> = {
      hinglish:
        'Respond in natural conversational Hinglish (Hindi written in clean Latin script mixed with common English fintech/business terms like "daily deduction", "Soundbox", "KFS"). Warm, respectful, concise.',
      hi: 'Respond in natural spoken Hindi (Devanagari script, e.g. नमस्ते, रोज़, कटौती, साउंडबॉक्स). Keep financial terms clear.',
      kn: 'Respond in natural spoken Bengaluru Kannada (Kannada script, e.g. ನಮಸ್ಕಾರ, ದಿನಕ್ಕೆ, ಸೌಂಡ್‌ಬಾಕ್ಸ್, ಸಾಲ). Warm local merchant tone.',
      ta: 'Respond in natural spoken Tamil (Tamil script, e.g. வணக்கம், தினமும், சவுண்ட்பாக்ஸ், கடன்). Warm local merchant tone.',
      en: 'Respond in clear, warm Indian English tailored for a Bengaluru small business owner.',
    };

    const systemPrompt = `You are "Paytm Vyapar Sahayak", a warm, trustworthy Indic voice AI working-capital copilot inside Paytm for Business.
You are speaking with ${merchant.ownerName}, owner of ${merchant.businessName} (${merchant.locality}, Bengaluru).

LANGUAGE RULE:
${languageInstructions[langCfg.code]}
Your "spoken_reply" MUST be 2–3 short, natural sentences suitable for Text-to-Speech on a Paytm Soundbox.
Your "english_translation" MUST be a crisp English translation of "spoken_reply" (if language is English, repeat or refine concisely).

UNDERWRITING & NEGOTIATION GUARDRAILS:
- Merchant avgDailyVolume: ₹${merchant.altSignals.avgDailyVolume}/day.
- Current Max Eligible Cap: ₹${maxEligible} (Pre-qualified: ₹${merchant.preQualifiedLimit}).
- Risk profile: ${merchant.defaultOffer.risk_flag}${aaConnected ? ' (Account Aggregator linked: upgraded to MEDIUM)' : ''}.
- NEVER approve more than ₹${maxEligible}. If merchant asks for more (e.g. ₹40,000 when cap is ₹15,000), politely explain why based on their recent Soundbox trends/refunds and offer the capped ₹${maxEligible} or suggest Account Aggregator bank statement boost.
- Daily Soundbox EDI deduction % MUST stay between 5% and 14%.
  - If merchant asks to lower deduction (e.g., to 6% or 5%), accept if risk allows (5% minimum for LOW risk, 7% minimum for HIGH risk) and recompute estimated_days_to_repay accurately:
    dailyDeductionAmt = avgDailyVolume * (daily_deduction_pct / 100)
    estimated_days_to_repay = ceil((approved_amount * (1 + (apr_pct / 100) * 0.12)) / dailyDeductionAmt)
- Processing fee is 2% of approved_amount (3% for HIGH risk).
- Detect DPDP 2023 consent: if the merchant explicitly agrees/consents ("haan", "yes", "consent", "ಸರಿ", "ಹೌದು", "ஆம்", "ok lock", "bana do", "KFS"), set extracted_intent.dpdp_consent_given = true and ready_for_kfs = true.
- Never fabricate facts outside the provided telemetry.

Return STRICT JSON matching this exact schema:
{
  "spoken_reply": "string",
  "english_translation": "string",
  "extracted_intent": {
    "loan_purpose": "string | null",
    "requested_amount": number | null,
    "preferred_daily_deduction_pct": number | null,
    "dpdp_consent_given": boolean,
    "ready_for_kfs": boolean
  },
  "updated_offer": {
    "approved_amount": number,
    "daily_deduction_pct": number,
    "estimated_days_to_repay": number,
    "apr_pct": number,
    "processing_fee": number,
    "risk_flag": "LOW" | "MEDIUM" | "HIGH",
    "ai_reasoning_note": "string"
  }
}`;

    const userPrompt = JSON.stringify({
      merchantTelemetry: buildTelemetrySummaryForLLM(merchant),
      aaConnected,
      maxEligibleCap: maxEligible,
      currentOfferState: currentOffer,
      recentConversation: (body.history || []).slice(-6),
      latestMerchantUtterance: body.utterance,
    });

    const { data, provider, latencyMs } = await generateStructuredJSON<VoiceAgentResponse>({
      systemPrompt,
      userPrompt,
      temperature: 0.25,
    });

    // Server-side financial math & safety enforcement
    const rawAmt = Number(data.updated_offer?.approved_amount ?? currentOffer.approved_amount);
    const clampedAmt = Math.max(5000, Math.min(maxEligible, Math.round(rawAmt / 500) * 500));

    const minPct = merchant.id === 'hardware-koramangala' && !aaConnected ? 7 : 5;
    const rawPct = Number(data.updated_offer?.daily_deduction_pct ?? currentOffer.daily_deduction_pct);
    const clampedPct = Math.max(minPct, Math.min(14, Math.round(rawPct)));

    const apr = Number(data.updated_offer?.apr_pct ?? currentOffer.apr_pct) || currentOffer.apr_pct;
    const estDailyCut = Math.max(250, merchant.altSignals.avgDailyVolume * (clampedPct / 100));
    const estDays = Math.max(7, Math.ceil((clampedAmt * 1.028) / estDailyCut));
    const feeRate = merchant.id === 'hardware-koramangala' && !aaConnected ? 0.03 : 0.02;
    const procFee = Math.round(clampedAmt * feeRate);

    const sanitized: VoiceAgentResponse = {
      spoken_reply: data.spoken_reply,
      english_translation: data.english_translation,
      extracted_intent: {
        loan_purpose: data.extracted_intent?.loan_purpose ?? null,
        requested_amount:
          data.extracted_intent?.requested_amount != null
            ? Number(data.extracted_intent.requested_amount)
            : null,
        preferred_daily_deduction_pct:
          data.extracted_intent?.preferred_daily_deduction_pct != null
            ? Number(data.extracted_intent.preferred_daily_deduction_pct)
            : null,
        dpdp_consent_given: Boolean(data.extracted_intent?.dpdp_consent_given),
        ready_for_kfs: Boolean(data.extracted_intent?.ready_for_kfs),
      },
      updated_offer: {
        approved_amount: clampedAmt,
        daily_deduction_pct: clampedPct,
        estimated_days_to_repay: estDays,
        apr_pct: apr,
        processing_fee: procFee,
        risk_flag:
          merchant.id === 'hardware-koramangala'
            ? aaConnected
              ? 'MEDIUM'
              : 'HIGH'
            : data.updated_offer?.risk_flag || currentOffer.risk_flag,
        ai_reasoning_note:
          data.updated_offer?.ai_reasoning_note || currentOffer.ai_reasoning_note,
      },
      provider,
      latencyMs,
    };

    return NextResponse.json(sanitized);
  } catch (error) {
    const err = error as Error & { code?: string };
    const status = err.code === 'MISSING_API_KEY' ? 503 : 500;
    return NextResponse.json(
      {
        error: err.message || 'Voice copilot AI request failed',
        code: err.code || 'AI_ERROR',
      },
      { status }
    );
  }
}

