import { NextRequest, NextResponse } from 'next/server';
import { getMerchantById } from '@/data/merchants';
import { generateStructuredJSON } from '@/lib/ai-provider';
import { formatINR } from '@/lib/format';
import { getLanguageConfig } from '@/lib/languages';
import { LanguageCode, LocalizedKFS, OfferTerms } from '@/types/credit';

interface KFSRequestBody {
  merchantId: string;
  language: LanguageCode;
  offer: OfferTerms;
  loanPurpose?: string | null;
  dpdpConsentId: string;
}

interface LLMKFSLocalization {
  localizedTitle: string;
  summaryBanner: string;
  penalChargesNote: string;
  consentDeclaration: string;
  localizedClauses: Array<{
    label: string;
    value: string;
  }>;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as KFSRequestBody;
    const merchant = getMerchantById(body.merchantId || 'kirana-hsr');
    const langCfg = getLanguageConfig(body.language || 'hinglish');
    const offer = body.offer || merchant.defaultOffer;

    // Exact RBI Digital Lending Guidelines math computed deterministically on server
    const sanctionedAmount = offer.approved_amount;
    const processingFee = offer.processing_fee;
    const gstOnFee = Math.round(processingFee * 0.18);
    const netDisbursedAmount = sanctionedAmount - processingFee - gstOnFee;

    const estDailyDeductionAmt = Math.round(
      merchant.altSignals.avgDailyVolume * (offer.daily_deduction_pct / 100)
    );
    // Short-duration EDI micro-credit interest calculation consistent with APR
    const tenureFractionOfYear = offer.estimated_days_to_repay / 365;
    const annualInterestRatePct = Number((offer.apr_pct - 2.1).toFixed(1));
    const totalInterestPayable = Math.round(
      sanctionedAmount * (annualInterestRatePct / 100) * tenureFractionOfYear * 0.58
    );
    const totalRepaymentAmount = sanctionedAmount + totalInterestPayable;
    const loanPurpose = body.loanPurpose || merchant.crunchWindowMeta.title;

    const systemPrompt = `You are an RBI Digital Lending Compliance & Localization Expert generating a Key Fact Statement (KFS) for a Paytm for Business merchant.
Translate and localize the KFS headings, summary banner, penal charges note, consent declaration, and 6 key summary clauses into the requested language (${langCfg.label} / ${langCfg.nativeLabel}).

STRICT RULES:
- Keep all numbers EXACTLY as provided in the input JSON (never alter ₹ amounts, APR%, or day counts).
- Language style:
  - hinglish: Clear everyday Hinglish (Latin script) easy for an Indian shopkeeper to verify.
  - hi: Clear formal-yet-simple Hindi (Devanagari).
  - kn: Clear Bengaluru Kannada (Kannada script).
  - ta: Clear Tamil (Tamil script).
  - en: Clear Indian English.
- Return STRICT JSON matching:
{
  "localizedTitle": "string (localized 'RBI Key Fact Statement (KFS)')",
  "summaryBanner": "string (1 concise sentence explaining sanctioned amount, net disbursed, daily Soundbox cut %, and 3-day cooling-off right)",
  "penalChargesNote": "string (clear zero-hidden-fee & missed-day auto-carryover note per RBI Fair Practices)",
  "consentDeclaration": "string (localized DPDP Act 2023 + RBI KFS voice consent confirmation)",
  "localizedClauses": [
    { "label": "string", "value": "string" }
  ]
}
Include exactly 6 localizedClauses covering:
1. Sanctioned Loan & Purpose
2. Processing Fee + 18% GST & Net Disbursed to Bank
3. Annual Percentage Rate (APR) & Total Interest
4. Daily Soundbox EDI Deduction % & Est. Tenure
5. RBI 3-Day Cooling-Off / Exit Window
6. Regulated Entity (NBFC) & LSP Disclosure`;

    const userPrompt = JSON.stringify({
      language: langCfg.code,
      merchant: {
        ownerName: merchant.ownerName,
        businessName: merchant.businessName,
        lendingPartner: merchant.lendingPartner,
      },
      exactNumbers: {
        sanctionedAmount: formatINR(sanctionedAmount),
        processingFee: formatINR(processingFee),
        gstOnFee: formatINR(gstOnFee),
        netDisbursedAmount: formatINR(netDisbursedAmount),
        aprPct: `${offer.apr_pct}%`,
        annualInterestRatePct: `${annualInterestRatePct}%`,
        totalInterestPayable: formatINR(totalInterestPayable),
        totalRepaymentAmount: formatINR(totalRepaymentAmount),
        dailyDeductionPct: `${offer.daily_deduction_pct}%`,
        estimatedDailyDeductionAmt: formatINR(estDailyDeductionAmt),
        estimatedTenureDays: `${offer.estimated_days_to_repay} days`,
        coolingOffDays: '3 days (Zero Prepayment Penalty)',
        loanPurpose,
      },
    });

    const { data, provider } = await generateStructuredJSON<LLMKFSLocalization>({
      systemPrompt,
      userPrompt,
      temperature: 0.15,
    });

    const kfs: LocalizedKFS = {
      kfsId: `KFS-${merchant.id.toUpperCase().slice(0, 6)}-${Date.now().toString().slice(-6)}`,
      generatedAt: new Date().toISOString(),
      language: langCfg.code,
      localizedTitle: data.localizedTitle,
      summaryBanner: data.summaryBanner,
      lenderName: merchant.lendingPartner,
      lspName: 'Paytm Financial Services Ltd (LSP)',
      borrowerName: merchant.ownerName,
      businessName: merchant.businessName,
      loanPurpose,
      sanctionedAmount,
      processingFee,
      gstOnFee,
      netDisbursedAmount,
      aprPct: offer.apr_pct,
      annualInterestRatePct,
      totalInterestPayable,
      totalRepaymentAmount,
      dailyDeductionPct: offer.daily_deduction_pct,
      estimatedDailyDeductionAmt: estDailyDeductionAmt,
      estimatedTenureDays: offer.estimated_days_to_repay,
      coolingOffDays: 3,
      penalChargesNote: data.penalChargesNote,
      grievanceOfficer: 'GRO Nodal Desk (grievance-lsp@paytm.com | RBI Sachet Portal)',
      localizedClauses: Array.isArray(data.localizedClauses)
        ? data.localizedClauses.slice(0, 6)
        : [],
      consentDeclaration: data.consentDeclaration,
      dpdpConsentRef: body.dpdpConsentId,
      provider,
    };

    return NextResponse.json(kfs);
  } catch (error) {
    const err = error as Error & { code?: string };
    const status = err.code === 'MISSING_API_KEY' ? 503 : 500;
    return NextResponse.json(
      {
        error: err.message || 'KFS generation failed',
        code: err.code || 'AI_ERROR',
      },
      { status }
    );
  }
}

