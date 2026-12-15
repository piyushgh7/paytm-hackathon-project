import { NextRequest, NextResponse } from 'next/server';
import { buildTelemetrySummaryForLLM, getMerchantById } from '@/data/merchants';
import { generateStructuredJSON } from '@/lib/ai-provider';
import { UnderwritingResult } from '@/types/credit';

interface LLMUnderwritePayload {
  trustScore: number;
  riskTier: 'LOW' | 'MEDIUM' | 'HIGH';
  paytmDecision: 'PRE-APPROVED' | 'CONSERVATIVE_CAP';
  lendingPartner: string;
  workingCapitalTrigger: string;
  crunchWindowHeadline: string;
  projectedGapAmount: number;
  recommendedLimit: number;
  keySignals: Array<{
    label: string;
    value: string;
    impact: 'POSITIVE' | 'NEUTRAL' | 'RISK';
  }>;
  aaBoostNote: string | null;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { merchantId?: string; aaConnected?: boolean };
    const merchant = getMerchantById(body.merchantId || 'kirana-hsr');
    const aaConnected = Boolean(body.aaConnected);

    const summary = buildTelemetrySummaryForLLM(merchant);

    const systemPrompt = `You are the Paytm Soundbox-to-Credit Chief AI Underwriter (LSP: Paytm Financial Services, partnered with RBI-regulated NBFCs SMFG India Credit & Aditya Birla Finance).
Analyze the merchant's 90-day Soundbox UPI settlement telemetry and alternative signals to underwrite a thin-file MSME (CIBIL = -1, no ITR).

Rules:
1. Return STRICT JSON only matching the schema below.
2. trustScore must be an integer 0–900 derived from settlement consistency, active days/90, repeat-buyer stickiness, refund rate, and weekly trend:
   - Low risk strong kirana/cafe with >=85 active days and <1% refunds: 740–840.
   - High volatility / declining trend / >3% refund rate (e.g. Devi Hardware without AA): 540–620 and paytmDecision = "CONSERVATIVE_CAP" with recommendedLimit <= 15000 (unless aaConnected=true, which boosts trustScore by +110 and recommendedLimit up to 35000).
3. workingCapitalTrigger must be a crisp, specific 1-2 sentence proactive insight referencing real numbers from the merchant's telemetry (e.g. daily inflow, 7-day dip or weekend pattern, supplier spike or equipment upgrade).
4. keySignals must contain exactly 4 concise alternative underwriting signals with impact "POSITIVE", "NEUTRAL", or "RISK".
5. Format all INR amounts inside strings using Indian numbering (₹45,000).

Schema:
{
  "trustScore": number,
  "riskTier": "LOW" | "MEDIUM" | "HIGH",
  "paytmDecision": "PRE-APPROVED" | "CONSERVATIVE_CAP",
  "lendingPartner": string,
  "workingCapitalTrigger": string,
  "crunchWindowHeadline": string,
  "projectedGapAmount": number,
  "recommendedLimit": number,
  "keySignals": [
    { "label": string, "value": string, "impact": "POSITIVE" | "NEUTRAL" | "RISK" }
  ],
  "aaBoostNote": string | null
}`;

    const userPrompt = JSON.stringify({
      merchantTelemetrySummary: summary,
      accountAggregatorsLinked: aaConnected,
      instruction: aaConnected
        ? 'The merchant has just linked their bank statement via RBI Account Aggregator (AA), verifying ₹1.8L/month B2B NEFT inflows alongside Soundbox UPI.'
        : 'Evaluate purely on 90-day Soundbox alternative signals.',
    });

    const { data, provider, latencyMs } = await generateStructuredJSON<LLMUnderwritePayload>({
      systemPrompt,
      userPrompt,
      temperature: 0.15,
    });

    // Server-side guardrail normalization
    const boundedScore = Math.max(300, Math.min(890, Math.round(Number(data.trustScore) || 720)));
    const maxAllowed =
      merchant.aaBoostEligible && aaConnected ? 35000 : merchant.maxEligibleCap;
    const boundedLimit = Math.max(
      5000,
      Math.min(maxAllowed, Math.round((Number(data.recommendedLimit) || merchant.preQualifiedLimit) / 500) * 500)
    );

    const result: UnderwritingResult = {
      trustScore: boundedScore,
      riskTier: data.riskTier || (boundedScore >= 720 ? 'LOW' : boundedScore >= 630 ? 'MEDIUM' : 'HIGH'),
      paytmDecision:
        merchant.id === 'hardware-koramangala' && !aaConnected
          ? 'CONSERVATIVE_CAP'
          : data.paytmDecision || 'PRE-APPROVED',
      lendingPartner: data.lendingPartner || merchant.lendingPartner,
      workingCapitalTrigger: data.workingCapitalTrigger,
      crunchWindowHeadline: data.crunchWindowHeadline || merchant.crunchWindowMeta.title,
      projectedGapAmount: Number(data.projectedGapAmount) || merchant.crunchWindowMeta.estimatedGap,
      recommendedLimit: boundedLimit,
      keySignals: Array.isArray(data.keySignals) ? data.keySignals.slice(0, 4) : [],
      aaBoostNote: data.aaBoostNote ?? (merchant.aaBoostEligible && !aaConnected ? 'Link Account Aggregator (AA) bank statement to unlock up to ₹35,000.' : null),
      provider,
      generatedAt: new Date().toISOString(),
      rawJson: { ...data, provider, latencyMs },
    };

    return NextResponse.json(result);
  } catch (error) {
    const err = error as Error & { code?: string };
    const status = err.code === 'MISSING_API_KEY' ? 503 : 500;
    return NextResponse.json(
      {
        error: err.message || 'Underwriting AI request failed',
        code: err.code || 'AI_ERROR',
      },
      { status }
    );
  }
}

