export type LanguageCode = 'hinglish' | 'hi' | 'kn' | 'ta' | 'en';

export interface DailyTelemetry {
  date: string; // YYYY-MM-DD
  label: string; // e.g. "16 Sep"
  upiVolume: number;
  txnCount: number;
  uniqueCustomers: number;
  soundboxUptimePct: number;
  refundAmt: number;
  dayOfWeek: string;
  movingAvg7d: number;
  isCrunchWindow: boolean;
  projectedGap?: number;
}

export interface OfferTerms {
  approved_amount: number;
  daily_deduction_pct: number;
  estimated_days_to_repay: number;
  apr_pct: number;
  processing_fee: number;
  risk_flag: 'LOW' | 'MEDIUM' | 'HIGH';
  ai_reasoning_note: string;
}

export interface MerchantPersona {
  id: string;
  businessName: string;
  ownerName: string;
  category: string;
  locality: string;
  city: string;
  upiHandle: string;
  soundboxId: string;
  vintageMonths: number;
  dailyInflowRange: string;
  preQualifiedLimit: number;
  maxEligibleCap: number;
  lendingPartner: string;
  aaBoostEligible: boolean;
  traditionalBureau: {
    cibilScore: number;
    cibilLabel: string;
    itrStatus: string;
    bankDecision: 'REJECTED';
    rejectionReason: string;
  };
  altSignals: {
    settlementConsistencyIndex: number; // 0-100
    repeatBuyerStickinessPct: number; // 0-100
    peakHourVelocity: string;
    activeDaysOutOf90: number;
    avgDailyVolume: number;
    avgTicketSize: number;
    refundRatePct: number;
    weeklyTrendPct: number;
    last7dDipPct: number;
    supplierSpikeAmt: number;
  };
  crunchWindowMeta: {
    title: string;
    startDate: string;
    endDate: string;
    estimatedGap: number;
    triggerContext: string;
  };
  defaultOffer: OfferTerms;
  telemetry: DailyTelemetry[];
  voiceChips: Record<LanguageCode, string[]>;
}

export interface UnderwritingResult {
  trustScore: number; // 0-900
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
  provider?: string;
  generatedAt?: string;
  rawJson?: unknown;
}

export interface ExtractedIntent {
  loan_purpose: string | null;
  requested_amount: number | null;
  preferred_daily_deduction_pct: number | null;
  dpdp_consent_given: boolean;
  ready_for_kfs: boolean;
}

export interface VoiceAgentResponse {
  spoken_reply: string;
  english_translation: string;
  extracted_intent: ExtractedIntent;
  updated_offer: OfferTerms;
  provider?: string;
  latencyMs?: number;
}

export interface ChatTurn {
  id: string;
  role: 'merchant' | 'assistant';
  text: string;
  englishTranslation?: string;
  language: LanguageCode;
  timestamp: string;
  source?: 'mic-whisper' | 'mic-webspeech' | 'chip' | 'text' | 'ai';
  extractedIntent?: ExtractedIntent;
  offerSnapshot?: OfferTerms;
}

export interface DPDPAccountConsent {
  consentId: string;
  timestamp: string;
  merchantId: string;
  purpose: string;
  language: LanguageCode;
  voiceUtteranceRef: string;
  status: 'GRANTED' | 'PENDING';
  dataScope: string[];
  retentionDays: number;
}

export interface LocalizedKFS {
  kfsId: string;
  generatedAt: string;
  language: LanguageCode;
  localizedTitle: string;
  summaryBanner: string;
  lenderName: string;
  lspName: string;
  borrowerName: string;
  businessName: string;
  loanPurpose: string;
  sanctionedAmount: number;
  processingFee: number;
  gstOnFee: number;
  netDisbursedAmount: number;
  aprPct: number;
  annualInterestRatePct: number;
  totalInterestPayable: number;
  totalRepaymentAmount: number;
  dailyDeductionPct: number;
  estimatedDailyDeductionAmt: number;
  estimatedTenureDays: number;
  coolingOffDays: number;
  penalChargesNote: string;
  grievanceOfficer: string;
  localizedClauses: Array<{
    label: string;
    value: string;
  }>;
  consentDeclaration: string;
  dpdpConsentRef: string;
  provider?: string;
}

