'use client';

import React, { useState } from 'react';
import { Code2, Database, FileCheck2, Lock, X } from 'lucide-react';
import {
  DPDPAccountConsent,
  MerchantPersona,
  OfferTerms,
  UnderwritingResult,
  VoiceAgentResponse,
} from '@/types/credit';

interface JudgeXRayDrawerProps {
  open: boolean;
  onClose: () => void;
  merchant: MerchantPersona;
  underwriting: UnderwritingResult | null;
  latestVoiceResponse: VoiceAgentResponse | null;
  currentOffer: OfferTerms;
  dpdpConsent: DPDPAccountConsent;
  aaConnected: boolean;
}

type XRayTab = 'ai-json' | 'dpdp-ledger' | 'lsp-nbfc';

export function JudgeXRayDrawer({
  open,
  onClose,
  merchant,
  underwriting,
  latestVoiceResponse,
  currentOffer,
  dpdpConsent,
  aaConnected,
}: JudgeXRayDrawerProps) {
  const [tab, setTab] = useState<XRayTab>('ai-json');

  if (!open) return null;

  const lspToNbfcPayload = {
    protocol: 'OCEN-4.0 / RBI-Digital-Lending-LSP',
    timestamp: new Date().toISOString(),
    lspEntity: {
      name: 'Paytm Financial Services Ltd',
      lspId: 'PAYTM-LSP-IN-001',
    },
    regulatedEntity: {
      nbfcName: merchant.lendingPartner,
      productCode: 'SOUNDBOX-EDI-WC-90D',
    },
    merchantIdentity: {
      merchantId: merchant.id,
      vpa: merchant.upiHandle,
      soundboxDeviceSerial: merchant.soundboxId,
      city: merchant.city,
      bureauStatus: merchant.traditionalBureau.cibilLabel,
    },
    underwritingTelemetryDigest: {
      paytmTrustScore: underwriting?.trustScore ?? null,
      riskTier: currentOffer.risk_flag,
      activeDays90d: merchant.altSignals.activeDaysOutOf90,
      avgDailyUpiVolumeINR: merchant.altSignals.avgDailyVolume,
      settlementConsistencyIndex: merchant.altSignals.settlementConsistencyIndex,
      repeatBuyerStickinessPct: merchant.altSignals.repeatBuyerStickinessPct,
      refundRatePct: merchant.altSignals.refundRatePct,
      accountAggregatorLinked: aaConnected,
    },
    proposedEDIMandate: {
      sanctionedLimitINR: currentOffer.approved_amount,
      dailySoundboxSweepPct: currentOffer.daily_deduction_pct,
      estimatedTenureDays: currentOffer.estimated_days_to_repay,
      aprPct: currentOffer.apr_pct,
      processingFeeINR: currentOffer.processing_fee,
    },
    dpdpConsentArtifactId: dpdpConsent.consentId,
    dpdpConsentStatus: dpdpConsent.status,
  };

  return (
    <section className="rounded-2xl border-2 border-[#00BAF2] bg-[#0B1528] p-5 text-slate-100 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#00BAF2]/20 text-[#00BAF2]">
            <Code2 className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-white">
              Judge X-Ray Mode — Live AI, DPDP &amp; LSP Telemetry Inspector
            </h3>
            <p className="text-[11px] text-slate-400">
              Real-time structured JSON outputs, DPDP Act 2023 consent ledger &amp; NBFC payload
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-900 p-0.5 ring-1 ring-slate-700">
            <button
              type="button"
              onClick={() => setTab('ai-json')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'ai-json'
                  ? 'bg-[#00BAF2] text-[#002970]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              Live AI JSON
            </button>
            <button
              type="button"
              onClick={() => setTab('dpdp-ledger')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'dpdp-ledger'
                  ? 'bg-[#00BAF2] text-[#002970]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              DPDP Consent Ledger
            </button>
            <button
              type="button"
              onClick={() => setTab('lsp-nbfc')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                tab === 'lsp-nbfc'
                  ? 'bg-[#00BAF2] text-[#002970]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              LSP-to-NBFC Payload
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close Judge X-Ray Mode"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-4">
        {tab === 'ai-json' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#00BAF2]">
                <span>/api/underwrite Response</span>
                <span>{underwriting?.provider || 'Pending'}</span>
              </div>
              <pre className="max-h-72 overflow-auto rounded-xl bg-slate-950 p-3.5 text-[11px] leading-relaxed text-emerald-300 ring-1 ring-slate-800">
                {JSON.stringify(underwriting ?? { status: 'Run AI Underwriting Scan' }, null, 2)}
              </pre>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#00BAF2]">
                <span>Latest /api/voice-agent JSON</span>
                <span>
                  {latestVoiceResponse?.provider
                    ? `${latestVoiceResponse.provider} (${latestVoiceResponse.latencyMs}ms)`
                    : 'Awaiting voice turn'}
                </span>
              </div>
              <pre className="max-h-72 overflow-auto rounded-xl bg-slate-950 p-3.5 text-[11px] leading-relaxed text-cyan-300 ring-1 ring-slate-800">
                {JSON.stringify(
                  latestVoiceResponse ?? {
                    status: 'Send a voice/chip/text turn to inspect live structured JSON',
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          </div>
        )}

        {tab === 'dpdp-ledger' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-2.5 rounded-xl bg-slate-950 p-4 text-xs ring-1 ring-slate-800">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#00BAF2]">DPDP Act 2023 Consent Artifact</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                    dpdpConsent.status === 'GRANTED'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {dpdpConsent.status}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="text-slate-400">Consent ID:</div>
                <div className="font-mono text-white">{dpdpConsent.consentId}</div>
                <div className="text-slate-400">Purpose Limitation:</div>
                <div className="text-white">{dpdpConsent.purpose}</div>
                <div className="text-slate-400">Voice Verification Ref:</div>
                <div className="text-cyan-300">{dpdpConsent.voiceUtteranceRef}</div>
                <div className="text-slate-400">Retention TTL:</div>
                <div className="text-white">{dpdpConsent.retentionDays} days (RBI audit norm)</div>
              </div>
            </div>
            <pre className="max-h-72 overflow-auto rounded-xl bg-slate-950 p-3.5 text-[11px] leading-relaxed text-amber-200 ring-1 ring-slate-800">
              {JSON.stringify(dpdpConsent, null, 2)}
            </pre>
          </div>
        )}

        {tab === 'lsp-nbfc' && (
          <div>
            <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#00BAF2]">
              Live LSP-to-NBFC Underwriting &amp; EDI Mandate Payload
            </div>
            <pre className="max-h-72 overflow-auto rounded-xl bg-slate-950 p-3.5 text-[11px] leading-relaxed text-blue-200 ring-1 ring-slate-800">
              {JSON.stringify(lspToNbfcPayload, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </section>
  );
}

