'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { HeaderBar } from '@/components/HeaderBar';
import { JudgeXRayDrawer } from '@/components/JudgeXRayDrawer';
import { OfferAndKfsPanel } from '@/components/OfferAndKfsPanel';
import { SoundboxTelemetryChart } from '@/components/SoundboxTelemetryChart';
import { UnderwritingSection } from '@/components/UnderwritingSection';
import { VoiceCopilotPanel } from '@/components/VoiceCopilotPanel';
import { getMerchantById } from '@/data/merchants';
import {
  ChatTurn,
  DPDPAccountConsent,
  LanguageCode,
  LocalizedKFS,
  OfferTerms,
  UnderwritingResult,
  VoiceAgentResponse,
} from '@/types/credit';

interface HealthStatus {
  activeLLM: 'gemini' | 'groq' | 'none';
  llmLabel: string;
  whisperAvailable: boolean;
}

function nowTimeStr() {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function HomePage() {
  const [merchantId, setMerchantId] = useState<string>('kirana-hsr');
  const [language, setLanguage] = useState<LanguageCode>('hinglish');
  const [xrayMode, setXrayMode] = useState<boolean>(false);
  const [aaConnected, setAaConnected] = useState<boolean>(false);

  const [health, setHealth] = useState<HealthStatus>({
    activeLLM: 'none',
    llmLabel: 'Checking AI Provider...',
    whisperAvailable: false,
  });

  const [underwriting, setUnderwriting] = useState<UnderwritingResult | null>(null);
  const [underwriteLoading, setUnderwriteLoading] = useState<boolean>(false);
  const [underwriteError, setUnderwriteError] = useState<string | null>(null);

  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [voiceThinking, setVoiceThinking] = useState<boolean>(false);
  const [latestVoiceResponse, setLatestVoiceResponse] = useState<VoiceAgentResponse | null>(
    null
  );

  const merchant = useMemo(() => getMerchantById(merchantId), [merchantId]);

  const [currentOffer, setCurrentOffer] = useState<OfferTerms>(merchant.defaultOffer);
  const [loanPurpose, setLoanPurpose] = useState<string | null>(null);
  const [readyForKfs, setReadyForKfs] = useState<boolean>(false);
  const [dpdpConsent, setDpdpConsent] = useState<DPDPAccountConsent>({
    consentId: `DPDP-SB-${merchant.id.slice(0, 4).toUpperCase()}-001`,
    timestamp: '2026-12-15T00:09:30+05:30',
    merchantId: merchant.id,
    purpose: '90-Day Soundbox Cash-Flow Underwriting & Daily EDI Repayment',
    language: 'hinglish',
    voiceUtteranceRef: 'Pending explicit merchant voice/tap confirmation',
    status: 'PENDING',
    dataScope: [
      'soundbox_90d_upi_settlements',
      'soundbox_uptime_metrics',
      'repeat_payer_hash_ratio',
      'refund_ratio',
    ],
    retentionDays: 180,
  });

  const [kfs, setKfs] = useState<LocalizedKFS | null>(null);
  const [kfsLoading, setKfsLoading] = useState<boolean>(false);
  const [disbursedRef, setDisbursedRef] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d: HealthStatus) => setHealth(d))
      .catch(() => {
        setHealth({
          activeLLM: 'none',
          llmLabel: 'Health check unavailable',
          whisperAvailable: false,
        });
      });
  }, []);

  const runUnderwritingScan = useCallback(
    async (targetMerchantId: string, aaLinked: boolean) => {
      setUnderwriteLoading(true);
      setUnderwriteError(null);
      try {
        const res = await fetch('/api/underwrite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ merchantId: targetMerchantId, aaConnected: aaLinked }),
        });
        const data = await res.json();
        if (!res.ok) {
          setUnderwriteError(data.error || 'Underwriting scan failed.');
          setUnderwriting(null);
          return;
        }
        const uw = data as UnderwritingResult;
        setUnderwriting(uw);

        const m = getMerchantById(targetMerchantId);
        const estDailyCut = Math.max(
          250,
          m.altSignals.avgDailyVolume * (m.defaultOffer.daily_deduction_pct / 100)
        );
        setCurrentOffer({
          ...m.defaultOffer,
          approved_amount: uw.recommendedLimit,
          risk_flag: uw.riskTier,
          estimated_days_to_repay: Math.max(
            7,
            Math.ceil((uw.recommendedLimit * 1.028) / estDailyCut)
          ),
          processing_fee: Math.round(
            uw.recommendedLimit * (uw.riskTier === 'HIGH' ? 0.03 : 0.02)
          ),
          ai_reasoning_note: uw.aaBoostNote || m.defaultOffer.ai_reasoning_note,
        });
      } catch (err) {
        setUnderwriteError((err as Error).message || 'Network error during underwriting');
      } finally {
        setUnderwriteLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void runUnderwritingScan(merchantId, aaConnected);
  }, [merchantId, aaConnected, runUnderwritingScan]);

  const handleSelectMerchant = (newId: string) => {
    const nextMerchant = getMerchantById(newId);
    setMerchantId(newId);
    setAaConnected(false);
    setTurns([]);
    setLatestVoiceResponse(null);
    setCurrentOffer(nextMerchant.defaultOffer);
    setLoanPurpose(null);
    setReadyForKfs(false);
    setKfs(null);
    setDisbursedRef(null);
    setDpdpConsent({
      consentId: `DPDP-SB-${nextMerchant.id.slice(0, 4).toUpperCase()}-${Date.now()
        .toString()
        .slice(-4)}`,
      timestamp: new Date().toISOString(),
      merchantId: nextMerchant.id,
      purpose: '90-Day Soundbox Cash-Flow Underwriting & Daily EDI Repayment',
      language,
      voiceUtteranceRef: 'Pending explicit merchant voice/tap confirmation',
      status: 'PENDING',
      dataScope: [
        'soundbox_90d_upi_settlements',
        'soundbox_uptime_metrics',
        'repeat_payer_hash_ratio',
        'refund_ratio',
      ],
      retentionDays: 180,
    });
  };

  const handleSendUtterance = async (
    text: string,
    source: 'mic-whisper' | 'mic-webspeech' | 'chip' | 'text'
  ) => {
    const merchantTurn: ChatTurn = {
      id: `m-${Date.now()}`,
      role: 'merchant',
      text,
      language,
      timestamp: nowTimeStr(),
      source,
    };

    const updatedHistory = [...turns, merchantTurn];
    setTurns(updatedHistory);
    setVoiceThinking(true);
    setUnderwriteError(null);

    try {
      const res = await fetch('/api/voice-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          merchantId,
          language,
          utterance: text,
          currentOffer,
          aaConnected,
          history: updatedHistory.map((t) => ({ role: t.role, text: t.text })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setUnderwriteError(data.error || 'Voice Copilot AI request failed.');
        return;
      }

      const aiRes = data as VoiceAgentResponse;
      setLatestVoiceResponse(aiRes);
      setCurrentOffer(aiRes.updated_offer);

      if (aiRes.extracted_intent.loan_purpose) {
        setLoanPurpose(aiRes.extracted_intent.loan_purpose);
      }

      if (aiRes.extracted_intent.dpdp_consent_given) {
        setDpdpConsent((prev) => ({
          ...prev,
          status: 'GRANTED',
          language,
          timestamp: new Date().toISOString(),
          voiceUtteranceRef: text.slice(0, 140),
          dataScope: aaConnected
            ? [...new Set([...prev.dataScope, 'rbi_aa_bank_statement_inflows'])]
            : prev.dataScope,
        }));
      }

      if (aiRes.extracted_intent.ready_for_kfs) {
        setReadyForKfs(true);
      }

      const assistantTurn: ChatTurn = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: aiRes.spoken_reply,
        englishTranslation: aiRes.english_translation,
        language,
        timestamp: nowTimeStr(),
        source: 'ai',
        extractedIntent: aiRes.extracted_intent,
        offerSnapshot: aiRes.updated_offer,
      };

      setTurns((prev) => [...prev, assistantTurn]);
    } catch (err) {
      setUnderwriteError((err as Error).message || 'Voice Copilot failed.');
    } finally {
      setVoiceThinking(false);
    }
  };

  const handleGenerateKfs = async () => {
    setKfsLoading(true);
    setUnderwriteError(null);

    const activeConsentId = dpdpConsent.consentId;
    if (dpdpConsent.status !== 'GRANTED') {
      setDpdpConsent((prev) => ({
        ...prev,
        status: 'GRANTED',
        language,
        timestamp: new Date().toISOString(),
        voiceUtteranceRef: 'Explicit KFS generation consent click',
      }));
    }

    try {
      const res = await fetch('/api/kfs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          merchantId,
          language,
          offer: currentOffer,
          loanPurpose,
          dpdpConsentId: activeConsentId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUnderwriteError(data.error || 'Could not generate localized RBI KFS.');
        return;
      }
      setKfs(data as LocalizedKFS);
      setDisbursedRef(null);
    } catch (err) {
      setUnderwriteError((err as Error).message || 'KFS request error.');
    } finally {
      setKfsLoading(false);
    }
  };

  const handleDisburse = () => {
    const utr = `PYTM${Math.floor(100000000 + Math.random() * 900000000)}`;
    setDisbursedRef(utr);
  };

  const lastAssistantReply = useMemo(() => {
    const assistants = turns.filter((t) => t.role === 'assistant');
    return assistants.length > 0 ? assistants[assistants.length - 1] : null;
  }, [turns]);

  return (
    <div className="min-h-screen bg-[#F4F7FB]">
      <HeaderBar
        selectedMerchant={merchant}
        onSelectMerchant={handleSelectMerchant}
        language={language}
        onSelectLanguage={(l) => setLanguage(l)}
        xrayMode={xrayMode}
        onToggleXray={() => setXrayMode((v) => !v)}
        providerLabel={health.llmLabel}
        whisperAvailable={health.whisperAvailable}
      />

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
        {health.activeLLM === 'none' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 shadow-xs">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0 text-[#D97706]" />
              <div>
                <span className="font-extrabold">AI Provider Key Required: </span>
                Add <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">GEMINI_API_KEY</code>{' '}
                or <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">GROQ_API_KEY</code>{' '}
                to <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">.env.local</code>{' '}
                and restart <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">npm run dev</code>{' '}
                to enable live AI underwriting, multilingual voice negotiation, and RBI KFS generation.
              </div>
            </div>
          </div>
        )}

        <JudgeXRayDrawer
          open={xrayMode}
          onClose={() => setXrayMode(false)}
          merchant={merchant}
          underwriting={underwriting}
          latestVoiceResponse={latestVoiceResponse}
          currentOffer={currentOffer}
          dpdpConsent={dpdpConsent}
          aaConnected={aaConnected}
        />

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="space-y-5 xl:col-span-7">
            <UnderwritingSection
              merchant={merchant}
              underwriting={underwriting}
              loading={underwriteLoading}
              error={underwriteError}
              aaConnected={aaConnected}
              onToggleAA={() => setAaConnected((v) => !v)}
              onRunScan={() => void runUnderwritingScan(merchantId, aaConnected)}
            />

            <SoundboxTelemetryChart
              merchant={merchant}
              crunchHeadline={underwriting?.crunchWindowHeadline}
              projectedGap={underwriting?.projectedGapAmount}
            />
          </div>

          <div className="space-y-5 xl:col-span-5">
            <VoiceCopilotPanel
              merchant={merchant}
              language={language}
              turns={turns}
              isThinking={voiceThinking}
              onSendUtterance={handleSendUtterance}
              lastAssistantReply={lastAssistantReply}
              onResetChat={() => {
                setTurns([]);
                setLatestVoiceResponse(null);
                setCurrentOffer(merchant.defaultOffer);
                setReadyForKfs(false);
                setKfs(null);
                setDisbursedRef(null);
              }}
            />

            <OfferAndKfsPanel
              merchant={merchant}
              language={language}
              offer={currentOffer}
              readyForKfs={readyForKfs}
              dpdpConsent={dpdpConsent}
              kfs={kfs}
              kfsLoading={kfsLoading}
              disbursedRef={disbursedRef}
              onGenerateKfs={handleGenerateKfs}
              onCloseKfs={() => setKfs(null)}
              onDisburse={handleDisburse}
            />
          </div>
        </div>
      </main>
    </div>
  );
}

