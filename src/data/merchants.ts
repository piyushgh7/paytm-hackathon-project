import { DailyTelemetry, LanguageCode, MerchantPersona } from '@/types/credit';

function createSeededRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface GeneratorOptions {
  seed: number;
  baseDailyVolume: number;
  weekendMultiplier: number;
  volatility: number;
  avgTicket: number;
  repeatRatio: number;
  uptimeBase: number;
  refundRateBase: number;
  last7dDipFactor: number; // e.g., 0.87 for 13% dip
  last21dTrendFactor?: number; // e.g., 0.82 for 18% drop
  crunchStartIdx: number;
  crunchEndIdx: number;
  projectedDailyGap: number;
}

function generate90DayTelemetry(opts: GeneratorOptions): DailyTelemetry[] {
  const rng = createSeededRng(opts.seed);
  const endDate = new Date('2026-12-14T00:00:00Z');
  const raw: Omit<DailyTelemetry, 'movingAvg7d'>[] = [];

  for (let i = 89; i >= 0; i--) {
    const idx = 89 - i; // 0..89
    const d = new Date(endDate);
    d.setUTCDate(endDate.getUTCDate() - i);

    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const label = `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]}`;
    const dayOfWeek = DAY_NAMES[d.getUTCDay()];
    const isWeekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;

    // Seasonal & micro wave
    const wave = Math.sin(idx / 6.5) * 0.08 + (rng() - 0.5) * opts.volatility;
    let multiplier = 1 + wave;

    if (isWeekend) {
      multiplier *= opts.weekendMultiplier;
    }

    // Optional recent 3-week decline (e.g., Devi Hardware)
    if (opts.last21dTrendFactor && idx >= 69) {
      const progress = (idx - 69) / 20;
      multiplier *= 1 - (1 - opts.last21dTrendFactor) * progress;
    }

    // Recent 7-day rolling dip (e.g., pre-festival supplier stock-out / settlement dip)
    if (idx >= 83) {
      multiplier *= opts.last7dDipFactor;
    }

    const upiVolume = Math.max(2500, Math.round((opts.baseDailyVolume * multiplier) / 50) * 50);
    const ticketNoise = 0.88 + rng() * 0.24;
    const txnCount = Math.max(8, Math.round(upiVolume / (opts.avgTicket * ticketNoise)));
    const uniqueCustomers = Math.max(
      5,
      Math.round(txnCount * (1 - opts.repeatRatio * 0.45 + (rng() - 0.5) * 0.06))
    );
    const soundboxUptimePct = Number(
      Math.min(99.9, Math.max(91.0, opts.uptimeBase + (rng() - 0.35) * 2.2)).toFixed(1)
    );
    const refundSpike = idx >= 76 && opts.refundRateBase > 0.025 ? 1.45 : 1;
    const refundAmt = Math.round((upiVolume * opts.refundRateBase * refundSpike * (0.6 + rng() * 0.8)) / 10) * 10;

    const isCrunchWindow = idx >= opts.crunchStartIdx && idx <= opts.crunchEndIdx;

    raw.push({
      date: dateStr,
      label,
      upiVolume,
      txnCount,
      uniqueCustomers,
      soundboxUptimePct,
      refundAmt,
      dayOfWeek,
      isCrunchWindow,
      projectedGap: isCrunchWindow ? opts.projectedDailyGap : undefined,
    });
  }

  return raw.map((day, idx) => {
    const start = Math.max(0, idx - 6);
    const windowSlice = raw.slice(start, idx + 1);
    const movingAvg7d = Math.round(
      windowSlice.reduce((sum, item) => sum + item.upiVolume, 0) / windowSlice.length
    );
    return {
      ...day,
      movingAvg7d,
    };
  });
}

function summarizeTelemetry(telemetry: DailyTelemetry[]) {
  const totalVol = telemetry.reduce((s, d) => s + d.upiVolume, 0);
  const totalTxns = telemetry.reduce((s, d) => s + d.txnCount, 0);
  const totalRefunds = telemetry.reduce((s, d) => s + d.refundAmt, 0);
  const avgDailyVolume = Math.round(totalVol / telemetry.length);
  const avgTicketSize = Math.round(totalVol / Math.max(1, totalTxns));
  const refundRatePct = Number(((totalRefunds / Math.max(1, totalVol)) * 100).toFixed(2));

  const last7 = telemetry.slice(-7);
  const prev7 = telemetry.slice(-14, -7);
  const last7Avg = last7.reduce((s, d) => s + d.upiVolume, 0) / 7;
  const prev7Avg = prev7.reduce((s, d) => s + d.upiVolume, 0) / 7;
  const last7dDipPct = Number((((last7Avg - prev7Avg) / prev7Avg) * 100).toFixed(1));

  const last21Avg = telemetry.slice(-21).reduce((s, d) => s + d.upiVolume, 0) / 21;
  const prior21Avg = telemetry.slice(-42, -21).reduce((s, d) => s + d.upiVolume, 0) / 21;
  const weeklyTrendPct = Number((((last21Avg - prior21Avg) / prior21Avg) * 100).toFixed(1));

  return {
    avgDailyVolume,
    avgTicketSize,
    refundRatePct,
    last7dDipPct,
    weeklyTrendPct,
  };
}

// 1. Sri Lakshmi Kirana & Provisions (HSR Layout, Bengaluru)
const kiranaTelemetry = generate90DayTelemetry({
  seed: 1047,
  baseDailyVolume: 18200,
  weekendMultiplier: 1.18,
  volatility: 0.22,
  avgTicket: 165,
  repeatRatio: 0.61,
  uptimeBase: 99.1,
  refundRateBase: 0.006,
  last7dDipFactor: 0.86, // 7-day rolling settlement dip ahead of festival restock
  crunchStartIdx: 80,
  crunchEndIdx: 89,
  projectedDailyGap: 3600,
});
const kiranaStats = summarizeTelemetry(kiranaTelemetry);

// 2. Namma Filter Coffee & Bakery (Bellandur, Bengaluru)
const coffeeTelemetry = generate90DayTelemetry({
  seed: 2089,
  baseDailyVolume: 11200,
  weekendMultiplier: 0.72, // Steady weekday office crowd, weekend dips
  volatility: 0.14,
  avgTicket: 95,
  repeatRatio: 0.68,
  uptimeBase: 99.4,
  refundRateBase: 0.004,
  last7dDipFactor: 0.98,
  crunchStartIdx: 82,
  crunchEndIdx: 89,
  projectedDailyGap: 3100,
});
const coffeeStats = summarizeTelemetry(coffeeTelemetry);

// 3. Devi Hardware & Electricals (Koramangala, Bengaluru)
const hardwareTelemetry = generate90DayTelemetry({
  seed: 3391,
  baseDailyVolume: 24500,
  weekendMultiplier: 0.85,
  volatility: 0.92, // High-ticket volatile inflows (₹5k - ₹48k/day)
  avgTicket: 1480,
  repeatRatio: 0.29,
  uptimeBase: 95.8,
  refundRateBase: 0.038, // Elevated refund rate
  last7dDipFactor: 0.89,
  last21dTrendFactor: 0.78, // ~18-22% drop in weekly transactions
  crunchStartIdx: 78,
  crunchEndIdx: 89,
  projectedDailyGap: 5200,
});
const hardwareStats = summarizeTelemetry(hardwareTelemetry);

export const MERCHANTS: MerchantPersona[] = [
  {
    id: 'kirana-hsr',
    businessName: 'Sri Lakshmi Kirana & Provisions',
    ownerName: 'Ramesh Gowda',
    category: 'Kirana & Daily Essentials',
    locality: 'HSR Layout Sector 2',
    city: 'Bengaluru',
    upiHandle: 'srilakshmikiran.hsr@paytm',
    soundboxId: 'SB-BLR-88412',
    vintageMonths: 26,
    dailyInflowRange: '₹14,000 – ₹22,000 / day',
    preQualifiedLimit: 45000,
    maxEligibleCap: 50000,
    lendingPartner: 'SMFG India Credit (NBFC)',
    aaBoostEligible: false,
    traditionalBureau: {
      cibilScore: -1,
      cibilLabel: 'CIBIL: -1 (New-to-Credit / Thin-File)',
      itrStatus: 'ITR: Not Filed (Cash + UPI Micro-Enterprise)',
      bankDecision: 'REJECTED',
      rejectionReason: 'Zero formal credit bureau history & no audited ITR / GST filings',
    },
    altSignals: {
      settlementConsistencyIndex: 92,
      repeatBuyerStickinessPct: 61,
      peakHourVelocity: '7:30 AM – 10:30 AM & 6:00 PM – 9:30 PM',
      activeDaysOutOf90: 90,
      avgDailyVolume: kiranaStats.avgDailyVolume,
      avgTicketSize: kiranaStats.avgTicketSize,
      refundRatePct: kiranaStats.refundRatePct,
      weeklyTrendPct: kiranaStats.weeklyTrendPct,
      last7dDipPct: kiranaStats.last7dDipPct,
      supplierSpikeAmt: 36500,
    },
    crunchWindowMeta: {
      title: 'Pre-Festival Wholesale Restocking Crunch',
      startDate: kiranaTelemetry[80].label,
      endDate: kiranaTelemetry[89].label,
      estimatedGap: 35000,
      triggerContext:
        '7-day Soundbox settlement dipped ahead of seasonal wholesale rice/oil restock; supplier UPI payouts typically spike ₹36,500 10 days before Pongal/New Year.',
    },
    defaultOffer: {
      approved_amount: 45000,
      daily_deduction_pct: 8,
      estimated_days_to_repay: 34,
      apr_pct: 19.5,
      processing_fee: 900,
      risk_flag: 'LOW',
      ai_reasoning_note:
        '90/90 active Soundbox days with low 0.6% refund rate supports up to ₹45,000 at 8% daily EDI deduction.',
    },
    telemetry: kiranaTelemetry,
    voiceChips: {
      hinglish: [
        'Bhaiya festival stock ke liye 35 hazar chahiye, roz kitna katega?',
        'Kya daily deduction 6% ho sakta hai?',
        'Haan, mera Soundbox data aur consent use karke KFS bana do.',
        'Mera CIBIL score nahi hai, loan kaise milega?',
      ],
      hi: [
        'भैया त्यौहार के स्टॉक के लिए 35 हज़ार चाहिए, रोज़ कितना कटेगा?',
        'क्या रोज़ की कटौती 6% कर सकते हैं?',
        'हाँ, मेरी सहमति है, अब KFS और ऑफर तैयार कर दीजिए।',
        'मेरा कोई CIBIL स्कोर नहीं है, फिर भी लोन कैसे मिल रहा है?',
      ],
      kn: [
        'ಹಬ್ಬದ ಸ್ಟಾಕ್‌ಗೆ 35 ಸಾವಿರ ಬೇಕು, ದಿನಕ್ಕೆ ಎಷ್ಟು ಕಟ್ ಆಗುತ್ತೆ?',
        'ದಿನದ ಕಡಿತವನ್ನು 6% ಗೆ ಕಡಿಮೆ ಮಾಡಬಹುದೇ?',
        'ಹೌದು, ನನ್ನ ಸೌಂಡ್‌ಬಾಕ್ಸ್ ಡೇಟಾ ಒಪ್ಪಿಗೆ ಇದೆ, KFS ರೆಡಿ ಮಾಡಿ.',
        'ನನಗೆ CIBIL ಸ್ಕೋರ್ ಇಲ್ಲ, ಆದರೂ ಲೋನ್ ಹೇಗೆ ಸಿಗುತ್ತೆ?',
      ],
      ta: [
        'பண்டிகை ஸ்டாக் வாங்க 35 ஆயிரம் வேண்டும், தினமும் எவ்வளவு பிடித்தம் ஆகும்?',
        'தினசரி பிடித்தத்தை 6% ஆக குறைக்க முடியுமா?',
        'ஆம், சவுண்ட்பாக்ஸ் தரவுக்கு சம்மதம், KFS தயார் செய்யுங்கள்.',
        'எனக்கு CIBIL ஸ்கோர் இல்லை, எப்படி கடன் கிடைக்கும்?',
      ],
      en: [
        'I need ₹35,000 for festival wholesale stock. How much is deducted daily?',
        'Can I reduce the daily Soundbox deduction to 6%?',
        'Yes, I give DPDP consent to share my Soundbox history. Generate the KFS.',
        'Why did banks reject me while Paytm pre-approved ₹45,000?',
      ],
    },
  },
  {
    id: 'coffee-bellandur',
    businessName: 'Namma Filter Coffee & Bakery',
    ownerName: 'Kavitha Nair',
    category: 'QSR / Cafe & Bakery',
    locality: 'Bellandur Outer Ring Road',
    city: 'Bengaluru',
    upiHandle: 'nammafiltercoffee.blr@paytm',
    soundboxId: 'SB-BLR-52904',
    vintageMonths: 19,
    dailyInflowRange: '₹8,500 – ₹13,000 / day',
    preQualifiedLimit: 30000,
    maxEligibleCap: 32000,
    lendingPartner: 'Aditya Birla Finance Ltd (NBFC)',
    aaBoostEligible: false,
    traditionalBureau: {
      cibilScore: -1,
      cibilLabel: 'CIBIL: -1 (No Past Loans)',
      itrStatus: 'ITR: Below Taxable Slab (No Audited P&L)',
      bankDecision: 'REJECTED',
      rejectionReason: 'No collateral, thin credit file, and short GST vintage (< 2 years)',
    },
    altSignals: {
      settlementConsistencyIndex: 89,
      repeatBuyerStickinessPct: 68,
      peakHourVelocity: '8:15 AM – 11:00 AM & 4:00 PM – 6:15 PM (Tech Park Rush)',
      activeDaysOutOf90: 88,
      avgDailyVolume: coffeeStats.avgDailyVolume,
      avgTicketSize: coffeeStats.avgTicketSize,
      refundRatePct: coffeeStats.refundRatePct,
      weeklyTrendPct: coffeeStats.weeklyTrendPct,
      last7dDipPct: coffeeStats.last7dDipPct,
      supplierSpikeAmt: 25000,
    },
    crunchWindowMeta: {
      title: 'CapEx Window: Espresso & Grinder Upgrade',
      startDate: coffeeTelemetry[82].label,
      endDate: coffeeTelemetry[89].label,
      estimatedGap: 25000,
      triggerContext:
        '68% repeat IT-park commuters drive predictable Mon–Fri morning peaks (₹95 avg ticket). Upgrading grinder unlocks +28% morning throughput without straining weekend cash flow.',
    },
    defaultOffer: {
      approved_amount: 30000,
      daily_deduction_pct: 7,
      estimated_days_to_repay: 42,
      apr_pct: 18.8,
      processing_fee: 600,
      risk_flag: 'LOW',
      ai_reasoning_note:
        '68% repeat buyer stickiness and steady weekday tech-park rush qualify for 7% daily deduction with weekend auto-step-down.',
    },
    telemetry: coffeeTelemetry,
    voiceChips: {
      hinglish: [
        'Naya espresso grinder lene ke liye 25 hazar chahiye, daily kitna katega?',
        'Weekend pe sale kam hoti hai, toh deduction adjust hoga kya?',
        'Haan consent de rahi hoon, 25 hazar ka KFS bana do.',
        'Kya 5% daily deduction pe mil sakta hai?',
      ],
      hi: [
        'नया एस्प्रेसो ग्राइंडर खरीदने के लिए 25 हज़ार चाहिए, रोज़ कितना कटेगा?',
        'वीकेंड पर बिक्री कम होती है, तो क्या कटौती कम होगी?',
        'हाँ मैं सहमति देती हूँ, 25 हज़ार का KFS तैयार कर दीजिए।',
        'क्या 5% रोज़ की कटौती पर लोन मिल सकता है?',
      ],
      kn: [
        'ಹೊಸ ಎಸ್ಪ್ರೆಸೊ ಗ್ರೈಂಡರ್ ತಗೊಳ್ಳೋಕೆ 25 ಸಾವಿರ ಬೇಕು, ದಿನಕ್ಕೆ ಎಷ್ಟು ಕಟ್ ಆಗುತ್ತೆ?',
        'ವೀಕೆಂಡ್‌ನಲ್ಲಿ ಸೇಲ್ ಕಡಿಮೆ ಇರುತ್ತೆ, ಆಗ ಕಡಿತವೂ ಕಡಿಮೆ ಆಗುತ್ತಾ?',
        'ಹೌದು ನಾನು ಒಪ್ಪಿಗೆ ನೀಡುತ್ತೇನೆ, 25 ಸಾವಿರಕ್ಕೆ KFS ರೆಡಿ ಮಾಡಿ.',
        '5% ದಿನದ ಕಡಿತಕ್ಕೆ ಸಾಲ ಸಿಗುತ್ತಾ?',
      ],
      ta: [
        'புதிய காபி கிரைண்டர் வாங்க 25 ஆயிரம் வேண்டும், தினமும் எவ்வளவு பிடித்தம் ஆகும்?',
        'வார இறுதியில் விற்பனை குறையும்போது பிடித்தமும் குறையுமா?',
        'ஆம் சம்மதம், 25 ஆயிரத்திற்கான KFS ஆவணத்தை உருவாக்குங்கள்.',
        'தினசரி 5% பிடித்தத்தில் கடன் கிடைக்குமா?',
      ],
      en: [
        'I need ₹25,000 for a commercial espresso grinder upgrade. What is my daily cut?',
        'Sales dip on Saturdays and Sundays—does the deduction automatically scale down?',
        'Yes, I consent to use my Soundbox history. Please prepare the KFS for ₹25,000.',
        'Can we lower the daily deduction to 5%?',
      ],
    },
  },
  {
    id: 'hardware-koramangala',
    businessName: 'Devi Hardware & Electricals',
    ownerName: 'Suresh Shetty',
    category: 'Hardware & B2B Electricals',
    locality: 'Koramangala 4th Block',
    city: 'Bengaluru',
    upiHandle: 'devihardware.krm@paytm',
    soundboxId: 'SB-BLR-31077',
    vintageMonths: 14,
    dailyInflowRange: '₹5,000 – ₹48,000 / day',
    preQualifiedLimit: 15000,
    maxEligibleCap: 15000,
    lendingPartner: 'SMFG India Credit (Risk-Capped Pilot)',
    aaBoostEligible: true,
    traditionalBureau: {
      cibilScore: -1,
      cibilLabel: 'CIBIL: -1 (No Credit Card / Unsecured History)',
      itrStatus: 'ITR: Pending / Unverified',
      bankDecision: 'REJECTED',
      rejectionReason: 'High cash-flow volatility & insufficient bureau score',
    },
    altSignals: {
      settlementConsistencyIndex: 54,
      repeatBuyerStickinessPct: 29,
      peakHourVelocity: '11:00 AM – 2:00 PM (Irregular B2B Contractor Orders)',
      activeDaysOutOf90: 79,
      avgDailyVolume: hardwareStats.avgDailyVolume,
      avgTicketSize: hardwareStats.avgTicketSize,
      refundRatePct: hardwareStats.refundRatePct,
      weeklyTrendPct: hardwareStats.weeklyTrendPct,
      last7dDipPct: hardwareStats.last7dDipPct,
      supplierSpikeAmt: 42000,
    },
    crunchWindowMeta: {
      title: 'Volatility & Elevated Refund Guardrail Triggered',
      startDate: hardwareTelemetry[78].label,
      endDate: hardwareTelemetry[89].label,
      estimatedGap: 40000,
      triggerContext:
        '3-week UPI volume dropped ~18%+ with elevated refund ratio (4.1%+). AI risk engine enforces a conservative ₹15,000 cap unless Account Aggregator bank statement verifies B2B NEFT inflows.',
    },
    defaultOffer: {
      approved_amount: 15000,
      daily_deduction_pct: 10,
      estimated_days_to_repay: 12,
      apr_pct: 23.5,
      processing_fee: 450,
      risk_flag: 'HIGH',
      ai_reasoning_note:
        'Risk-capped at ₹15,000 due to recent weekly inflow decline and elevated refunds. Link Account Aggregator bank statement to unlock up to ₹35,000.',
    },
    telemetry: hardwareTelemetry,
    voiceChips: {
      hinglish: [
        'Mujhe contractor order ke liye 40 hazar chahiye, sirf 15 hazar kyun dikha raha hai?',
        'Mera bada payment NEFT se aata hai, limit kaise badhegi?',
        'Theek hai, abhi 15 hazar ka hi offer lock karo aur KFS dikhao.',
        'Kya daily deduction 5% kar sakte ho?',
      ],
      hi: [
        'मुझे कॉन्ट्रैक्टर ऑर्डर के लिए 40 हज़ार चाहिए, सिर्फ 15 हज़ार क्यों दिख रहा है?',
        'मेरा बड़ा पेमेंट NEFT से बैंक में आता है, लिमिट कैसे बढ़ेगी?',
        'ठीक है, अभी 15 हज़ार पर ही सहमति देता हूँ, KFS बना दीजिए।',
        'क्या रोज़ की कटौती 5% हो सकती है?',
      ],
      kn: [
        'ಕಾಂಟ್ರಾಕ್ಟರ್ ಆರ್ಡರ್‌ಗೆ 40 ಸಾವಿರ ಬೇಕು, ಯಾಕೆ ಬರೀ 15 ಸಾವಿರ ತೋರಿಸ್ತಿದೆ?',
        'ನನ್ನ ದೊಡ್ಡ ಪೇಮೆಂಟ್ NEFT ಮೂಲಕ ಬ್ಯಾಂಕ್‌ಗೆ ಬರುತ್ತೆ, ಲಿಮಿಟ್ ಹೇಗೆ ಜಾಸ್ತಿ ಆಗುತ್ತೆ?',
        'ಸರಿ, ಸದ್ಯಕ್ಕೆ 15 ಸಾವಿರ ಆಫರ್‌ಗೆ ಒಪ್ಪಿಗೆ ಇದೆ, KFS ಕೊಡಿ.',
        'ದಿನದ ಕಡಿತ 5% ಮಾಡಬಹುದಾ?',
      ],
      ta: [
        'கான்ட்ராக்டர் ஆர்டருக்கு 40 ஆயிரம் வேண்டும், ஏன் 15 ஆயிரம் மட்டும் காட்டுகிறது?',
        'என் பெரிய பணம் NEFT மூலம் வங்கிக்கு வருகிறது, லிமிட்டை எப்படி உயர்த்துவது?',
        'சரி, இப்போதைக்கு 15 ஆயிரம் கடனுக்கு சம்மதம், KFS தயார் செய்யுங்கள்.',
        'தினசரி பிடித்தத்தை 5% ஆக குறைக்க முடியுமா?',
      ],
      en: [
        'I need ₹40,000 for a contractor order—why is my pre-approved limit capped at ₹15,000?',
        'Most of my B2B payments arrive via NEFT, not Soundbox. How can I boost my limit?',
        'Okay, I accept the ₹15,000 risk-capped offer and give DPDP consent for the KFS.',
        'Can I reduce daily deduction to 5%?',
      ],
    },
  },
];

export function getMerchantById(id: string): MerchantPersona {
  return MERCHANTS.find((m) => m.id === id) ?? MERCHANTS[0];
}

export function buildTelemetrySummaryForLLM(merchant: MerchantPersona) {
  const last14 = merchant.telemetry.slice(-14).map((d) => ({
    date: d.date,
    day: d.dayOfWeek,
    vol: d.upiVolume,
    txns: d.txnCount,
    refund: d.refundAmt,
    ma7: d.movingAvg7d,
  }));

  return {
    businessName: merchant.businessName,
    ownerName: merchant.ownerName,
    category: merchant.category,
    locality: `${merchant.locality}, ${merchant.city}`,
    vintageMonths: merchant.vintageMonths,
    traditionalBureau: merchant.traditionalBureau,
    altSignals: merchant.altSignals,
    preQualifiedLimit: merchant.preQualifiedLimit,
    maxEligibleCap: merchant.maxEligibleCap,
    lendingPartner: merchant.lendingPartner,
    aaBoostEligible: merchant.aaBoostEligible,
    crunchWindowMeta: merchant.crunchWindowMeta,
    recent14Days: last14,
  };
}

