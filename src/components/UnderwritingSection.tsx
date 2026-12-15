'use client';

import React from 'react';
import {
  Activity,
  AlertOctagon,
  Building2,
  CheckCircle2,
  Link2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import { formatINR } from '@/lib/format';
import { MerchantPersona, UnderwritingResult } from '@/types/credit';

interface UnderwritingSectionProps {
  merchant: MerchantPersona;
  underwriting: UnderwritingResult | null;
  loading: boolean;
  error: string | null;
  aaConnected: boolean;
  onToggleAA: () => void;
  onRunScan: () => void;
}

function TrustScoreGauge({ score, riskTier }: { score: number; riskTier: 'LOW' | 'MEDIUM' | 'HIGH' }) {
  const clamped = Math.max(0, Math.min(900, score));
  const pct = clamped / 900;
  const radius = 54;
  const circumference = Math.PI * radius;
  const strokeDashoffset = circumference * (1 - pct);

  const color =
    riskTier === 'LOW' ? '#059669' : riskTier === 'MEDIUM' ? '#D97706' : '#DC2626';

  return (
    <div className="flex flex-col items-center">
      <div className="relative h-28 w-40">
        <svg viewBox="0 0 140 85" className="h-full w-full overflow-visible">
          <path
            d="M 16 72 A 54 54 0 0 1 124 72"
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d="M 16 72 A 54 54 0 0 1 124 72"
            fill="none"
            stroke={color}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-x-0 bottom-1 flex flex-col items-center">
          <span className="text-3xl font-extrabold tracking-tight text-[#002970]">
            {clamped}
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            / 900 Trust Score
          </span>
        </div>
      </div>
    </div>
  );
}

export function UnderwritingSection({
  merchant,
  underwriting,
  loading,
  error,
  aaConnected,
  onToggleAA,
  onRunScan,
}: UnderwritingSectionProps) {
  const score =
    underwriting?.trustScore ??
    (merchant.defaultOffer.risk_flag === 'LOW'
      ? 786
      : merchant.defaultOffer.risk_flag === 'MEDIUM'
      ? 685
      : 572);

  const riskTier = underwriting?.riskTier ?? merchant.defaultOffer.risk_flag;
  const isConservative =
    underwriting?.paytmDecision === 'CONSERVATIVE_CAP' ||
    (merchant.id === 'hardware-koramangala' && !aaConnected);

  const recommendedLimit =
    underwriting?.recommendedLimit ??
    (merchant.aaBoostEligible && aaConnected ? 35000 : merchant.preQualifiedLimit);

  return (
    <div className="space-y-4">
      {/* Merchant Snapshot & Scan Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#002970] text-sm font-extrabold text-white">
            {merchant.businessName
              .split(' ')
              .slice(0, 2)
              .map((w) => w[0])
              .join('')}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-[#002970] sm:text-lg">
                {merchant.businessName}
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                {merchant.category}
              </span>
              <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#002970] ring-1 ring-[#00BAF2]/40">
                Soundbox {merchant.soundboxId}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Owner: <strong className="text-slate-700">{merchant.ownerName}</strong> •{' '}
              {merchant.locality}, {merchant.city} • {merchant.vintageMonths}m Paytm Vintage •{' '}
              <span className="font-semibold text-[#002970]">{merchant.dailyInflowRange}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {merchant.aaBoostEligible && (
            <button
              type="button"
              onClick={onToggleAA}
              disabled={loading}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                aaConnected
                  ? 'bg-emerald-50 text-[#059669] ring-1 ring-emerald-300'
                  : 'bg-amber-50 text-[#D97706] ring-1 ring-amber-300 hover:bg-amber-100'
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              {aaConnected ? 'AA Bank Statement Linked (+₹20k Boost)' : 'Link Account Aggregator (AA)'}
            </button>
          )}
          <button
            type="button"
            onClick={onRunScan}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-[#002970] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#001f57] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'AI Underwriting...' : 'Run AI Underwriting Scan'}
          </button>
        </div>
      </div>

      {/* API Configuration / Error Alert */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#DC2626]">
          <span className="font-bold">Live AI Notice: </span>
          {error}
        </div>
      )}

      {/* Trust Score + Traditional vs Paytm Decision Comparison */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Trust Score Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm lg:col-span-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Paytm Cash-Flow Score
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                riskTier === 'LOW'
                  ? 'bg-emerald-50 text-[#059669]'
                  : riskTier === 'MEDIUM'
                  ? 'bg-amber-50 text-[#D97706]'
                  : 'bg-red-50 text-[#DC2626]'
              }`}
            >
              {riskTier} RISK
            </span>
          </div>

          <div className="my-2">
            <TrustScoreGauge score={score} riskTier={riskTier} />
          </div>

          <div className="rounded-xl bg-[#F4F7FB] px-3 py-2 text-center text-[11px] text-slate-600">
            Computed live from 90-day Soundbox inflows, uptime &amp; repeat-buyer density
            {underwriting?.provider && (
              <span className="mt-0.5 block font-semibold text-[#002970]">
                Model: {underwriting.provider}
              </span>
            )}
          </div>
        </div>

        {/* Comparison Card: Traditional Bank vs Paytm AI */}
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm lg:col-span-8">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Traditional Bank */}
            <div className="rounded-xl border border-red-200/80 bg-red-50/50 p-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Building2 className="h-4 w-4 text-slate-500" />
                  Traditional Bank Decision
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-extrabold text-[#DC2626]">
                  <XCircle className="h-3.5 w-3.5" />
                  REJECTED
                </span>
              </div>
              <p className="mt-2.5 text-xs font-bold text-[#DC2626]">
                {merchant.traditionalBureau.cibilLabel}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {merchant.traditionalBureau.itrStatus}
              </p>
              <p className="mt-2 border-t border-red-200/60 pt-2 text-[11px] text-slate-500">
                Reason: {merchant.traditionalBureau.rejectionReason}
              </p>
            </div>

            {/* Paytm Soundbox AI */}
            <div
              className={`rounded-xl border p-4 ${
                isConservative
                  ? 'border-amber-300 bg-amber-50/60'
                  : 'border-emerald-200 bg-emerald-50/60'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#002970]">
                  <Sparkles className="h-4 w-4 text-[#00BAF2]" />
                  Paytm Soundbox AI
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                    isConservative
                      ? 'bg-amber-100 text-[#D97706]'
                      : 'bg-emerald-100 text-[#059669]'
                  }`}
                >
                  {isConservative ? (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5" />
                      RISK-CAPPED
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      PRE-APPROVED
                    </>
                  )}
                </span>
              </div>

              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-[#002970]">
                  {formatINR(recommendedLimit)}
                </span>
                <span className="text-xs font-semibold text-slate-500">Working Capital Line</span>
              </div>

              <p className="mt-1 text-xs font-medium text-slate-700">
                LSP Partner: {underwriting?.lendingPartner || merchant.lendingPartner}
              </p>

              {underwriting?.aaBoostNote && (
                <p className="mt-2 border-t border-amber-200/70 pt-2 text-[11px] font-semibold text-[#D97706]">
                  {underwriting.aaBoostNote}
                </p>
              )}
            </div>
          </div>

          {/* AI-Detected Working Capital Trigger */}
          <div className="rounded-xl border border-cyan-200 bg-gradient-to-r from-[#002970]/5 via-[#00BAF2]/10 to-white px-4 py-3">
            <div className="flex items-start gap-2.5">
              <Zap className="mt-0.5 h-4 w-4 shrink-0 text-[#00BAF2]" />
              <div className="text-xs leading-relaxed text-slate-700">
                <span className="font-bold text-[#002970]">AI Working-Capital Trigger: </span>
                {underwriting?.workingCapitalTrigger || merchant.crunchWindowMeta.triggerContext}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Alternative Soundbox Signals */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Settlement Consistency</span>
            <Activity className="h-3.5 w-3.5 text-[#00BAF2]" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-[#002970]">
            {merchant.altSignals.settlementConsistencyIndex}/100
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {merchant.altSignals.activeDaysOutOf90}/90 active Soundbox days
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Repeat-Buyer Stickiness</span>
            <Users className="h-3.5 w-3.5 text-[#059669]" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-[#002970]">
            {merchant.altSignals.repeatBuyerStickinessPct}%
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Avg Ticket: {formatINR(merchant.altSignals.avgTicketSize)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Avg Daily Inflow</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-[#002970]" />
          </div>
          <div className="mt-1.5 text-xl font-extrabold text-[#002970]">
            {formatINR(merchant.altSignals.avgDailyVolume)}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-slate-500">
            Peak: {merchant.altSignals.peakHourVelocity.split('&')[0]}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>Refund &amp; Trend Risk</span>
            <AlertOctagon
              className={`h-3.5 w-3.5 ${
                merchant.altSignals.refundRatePct > 2 ? 'text-[#DC2626]' : 'text-[#059669]'
              }`}
            />
          </div>
          <div
            className={`mt-1.5 text-xl font-extrabold ${
              merchant.altSignals.refundRatePct > 2 ? 'text-[#DC2626]' : 'text-[#059669]'
            }`}
          >
            {merchant.altSignals.refundRatePct}% refunds
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            3w trend: {merchant.altSignals.weeklyTrendPct > 0 ? '+' : ''}
            {merchant.altSignals.weeklyTrendPct}%
          </div>
        </div>
      </div>

      {/* Live AI-Extracted Signals (when underwriting scan completes) */}
      {underwriting?.keySignals && underwriting.keySignals.length > 0 && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {underwriting.keySignals.map((sig, i) => (
            <div
              key={`${sig.label}-${i}`}
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                sig.impact === 'POSITIVE'
                  ? 'border-emerald-200 bg-emerald-50/50 text-emerald-950'
                  : sig.impact === 'RISK'
                  ? 'border-red-200 bg-red-50/50 text-red-950'
                  : 'border-slate-200 bg-white text-slate-800'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                {sig.label}
              </div>
              <div className="mt-0.5 font-semibold">{sig.value}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

