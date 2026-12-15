'use client';

import React from 'react';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  FileText,
  IndianRupee,
  Loader2,
  Percent,
  ShieldCheck,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { formatINR } from '@/lib/format';
import { getLanguageConfig } from '@/lib/languages';
import {
  DPDPAccountConsent,
  LanguageCode,
  LocalizedKFS,
  MerchantPersona,
  OfferTerms,
} from '@/types/credit';

interface OfferAndKfsPanelProps {
  merchant: MerchantPersona;
  language: LanguageCode;
  offer: OfferTerms;
  readyForKfs: boolean;
  dpdpConsent: DPDPAccountConsent;
  kfs: LocalizedKFS | null;
  kfsLoading: boolean;
  disbursedRef: string | null;
  onGenerateKfs: () => Promise<void>;
  onCloseKfs: () => void;
  onDisburse: () => void;
}

export function OfferAndKfsPanel({
  merchant,
  language,
  offer,
  readyForKfs,
  dpdpConsent,
  kfs,
  kfsLoading,
  disbursedRef,
  onGenerateKfs,
  onCloseKfs,
  onDisburse,
}: OfferAndKfsPanelProps) {
  const langCfg = getLanguageConfig(language);
  const estDailyCutAmt = Math.round(
    merchant.altSignals.avgDailyVolume * (offer.daily_deduction_pct / 100)
  );

  return (
    <div className="space-y-4">
      {/* Live Negotiated Offer Card */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#00BAF2]">
              Live Negotiated Working-Capital Offer
            </span>
            <h3 className="mt-0.5 text-base font-extrabold text-[#002970]">
              Daily Soundbox EDI Credit Line
            </h3>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
              offer.risk_flag === 'LOW'
                ? 'bg-emerald-50 text-[#059669] ring-1 ring-emerald-200'
                : offer.risk_flag === 'MEDIUM'
                ? 'bg-amber-50 text-[#D97706] ring-1 ring-amber-200'
                : 'bg-red-50 text-[#DC2626] ring-1 ring-red-200'
            }`}
          >
            {offer.risk_flag} RISK TIER
          </span>
        </div>

        {/* Hero Offer Numbers */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[#F4F7FB] p-3">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
              <IndianRupee className="h-3.5 w-3.5 text-[#002970]" />
              Approved Limit
            </div>
            <div className="mt-1 text-2xl font-extrabold text-[#002970]">
              {formatINR(offer.approved_amount)}
            </div>
          </div>

          <div className="rounded-xl bg-[#F4F7FB] p-3">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
              <Percent className="h-3.5 w-3.5 text-[#00BAF2]" />
              Daily Soundbox Cut
            </div>
            <div className="mt-1 text-2xl font-extrabold text-[#002970]">
              {offer.daily_deduction_pct}%
            </div>
            <div className="text-[11px] font-medium text-slate-500">
              ~{formatINR(estDailyCutAmt)} / day
            </div>
          </div>

          <div className="col-span-2 rounded-xl bg-[#F4F7FB] p-3 sm:col-span-1">
            <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
              <Timer className="h-3.5 w-3.5 text-[#059669]" />
              Est. Repayment
            </div>
            <div className="mt-1 text-2xl font-extrabold text-[#002970]">
              {offer.estimated_days_to_repay}d
            </div>
            <div className="text-[11px] font-medium text-slate-500">
              APR {offer.apr_pct}% • Fee {formatINR(offer.processing_fee)}
            </div>
          </div>
        </div>

        {/* AI Reasoning Note */}
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-700">
          <span className="font-bold text-[#002970]">AI Structuring Note: </span>
          {offer.ai_reasoning_note}
        </div>

        {/* DPDP Consent Pill & Generate KFS CTA */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="flex items-center gap-2 text-xs">
            <ShieldCheck
              className={`h-4 w-4 ${
                dpdpConsent.status === 'GRANTED' ? 'text-[#059669]' : 'text-slate-400'
              }`}
            />
            <span className="font-semibold text-slate-700">
              DPDP 2023 Consent:{' '}
              <strong
                className={
                  dpdpConsent.status === 'GRANTED' ? 'text-[#059669]' : 'text-[#D97706]'
                }
              >
                {dpdpConsent.status}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => void onGenerateKfs()}
            disabled={kfsLoading}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold shadow-sm transition sm:text-sm ${
              readyForKfs
                ? 'bg-[#059669] text-white hover:bg-emerald-700 ring-4 ring-emerald-100'
                : 'bg-[#002970] text-white hover:bg-[#001d52]'
            } disabled:opacity-60`}
          >
            {kfsLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating {langCfg.nativeLabel} RBI KFS...</span>
              </>
            ) : (
              <>
                <FileText className="h-4 w-4" />
                <span>Generate Localized RBI KFS ({langCfg.nativeLabel})</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Localized RBI Key Fact Statement (KFS) Card */}
      {kfs && (
        <div className="rounded-2xl border-2 border-[#002970] bg-white p-5 shadow-md">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#002970] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  <Sparkles className="h-3 w-3 text-[#00BAF2]" />
                  RBI Digital Lending Guidelines
                </span>
                <span className="text-[11px] font-semibold text-slate-500">
                  ID: {kfs.kfsId}
                </span>
              </div>
              <h4 className="mt-1.5 text-base font-extrabold text-[#002970] sm:text-lg">
                {kfs.localizedTitle}
              </h4>
            </div>
            <button
              type="button"
              onClick={onCloseKfs}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close KFS"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-3 rounded-xl bg-cyan-50/80 px-3.5 py-2.5 text-xs font-medium text-[#002970] ring-1 ring-[#00BAF2]/30">
            {kfs.summaryBanner}
          </p>

          {/* Standardized Financial Breakdown */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 p-2.5">
              <div className="text-[10px] font-semibold text-slate-500">Sanctioned Amount</div>
              <div className="mt-0.5 text-sm font-extrabold text-[#002970]">
                {formatINR(kfs.sanctionedAmount)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-2.5">
              <div className="text-[10px] font-semibold text-slate-500">
                Fee + 18% GST ({formatINR(kfs.processingFee)}+{formatINR(kfs.gstOnFee)})
              </div>
              <div className="mt-0.5 text-sm font-extrabold text-slate-800">
                {formatINR(kfs.processingFee + kfs.gstOnFee)}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5">
              <div className="text-[10px] font-semibold text-emerald-700">Net Disbursed</div>
              <div className="mt-0.5 text-sm font-extrabold text-[#059669]">
                {formatINR(kfs.netDisbursedAmount)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-2.5">
              <div className="text-[10px] font-semibold text-slate-500">
                APR / Total Interest
              </div>
              <div className="mt-0.5 text-sm font-extrabold text-[#002970]">
                {kfs.aprPct}% / {formatINR(kfs.totalInterestPayable)}
              </div>
            </div>
          </div>

          {/* AI Localized Clauses */}
          <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {kfs.localizedClauses.map((clause, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between gap-1 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:gap-4"
              >
                <span className="font-semibold text-slate-600">{clause.label}</span>
                <span className="font-bold text-[#002970] sm:text-right">{clause.value}</span>
              </div>
            ))}
          </div>

          {/* Fair Practice + Consent Declaration */}
          <div className="mt-3 space-y-2 text-[11px] text-slate-600">
            <p className="rounded-lg bg-slate-50 px-3 py-2">
              <strong className="text-slate-800">Fair Practice &amp; Zero Hidden Charges: </strong>
              {kfs.penalChargesNote}
            </p>
            <p className="rounded-lg bg-emerald-50/70 px-3 py-2 text-emerald-900">
              <strong className="text-[#059669]">DPDP Consent ({kfs.dpdpConsentRef}): </strong>
              {kfs.consentDeclaration}
            </p>
            <p className="text-[10px] text-slate-400">
              RE (Lender): {kfs.lenderName} • LSP: {kfs.lspName} • {kfs.grievanceOfficer}
            </p>
          </div>

          {/* Disburse Action */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
            {disbursedRef ? (
              <div className="flex w-full items-center justify-between gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-xs font-bold text-[#059669] ring-1 ring-emerald-300">
                <div className="flex items-center gap-2">
                  <BadgeCheck className="h-5 w-5" />
                  <span>
                    Instant IMPS Disbursement Initiated! {formatINR(kfs.netDisbursedAmount)} credited
                    to {merchant.upiHandle}
                  </span>
                </div>
                <span className="font-mono text-[11px]">UTR: {disbursedRef}</span>
              </div>
            ) : (
              <>
                <span className="text-xs text-slate-500">
                  3-day RBI cooling-off exit available inside Paytm for Business app.
                </span>
                <button
                  type="button"
                  onClick={onDisburse}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#059669] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 sm:text-sm"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Accept KFS &amp; Disburse {formatINR(kfs.netDisbursedAmount)}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

