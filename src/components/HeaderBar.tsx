'use client';

import React from 'react';
import Link from 'next/link';
import { Eye, Globe, Store } from 'lucide-react';
import { MERCHANTS } from '@/data/merchants';
import { formatCompactINR } from '@/lib/format';
import { LANGUAGES } from '@/lib/languages';
import { LanguageCode, MerchantPersona } from '@/types/credit';

interface HeaderBarProps {
  selectedMerchant: MerchantPersona;
  onSelectMerchant: (id: string) => void;
  language: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  xrayMode: boolean;
  onToggleXray: () => void;
  providerLabel: string;
  whisperAvailable: boolean;
}

export function HeaderBar({
  selectedMerchant,
  onSelectMerchant,
  language,
  onSelectLanguage,
  xrayMode,
  onToggleXray,
  providerLabel,
  whisperAvailable,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-[#002970] text-white shadow-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand Lockup */}
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-3 group"
            title="Go to Home"
          >
            <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white/95 p-1 ring-1 ring-[#00BAF2]/50 transition group-hover:scale-105 group-hover:ring-[#00BAF2]">
              <img
                src="/logo.png"
                alt="Paytm for Business Logo"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold tracking-tight text-white transition group-hover:text-[#7CE3FF] sm:text-lg">
                  Paytm <span className="text-[#00BAF2]">for Business</span>
                </span>
                <span className="hidden rounded-full bg-[#00BAF2]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#7CE3FF] ring-1 ring-[#00BAF2]/40 sm:inline-block">
                  Soundbox-to-Credit
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-blue-200">
                <span>AI: {providerLabel}</span>
                <span className="text-blue-400">•</span>
                <span>STT: {whisperAvailable ? 'Groq Whisper + WebSpeech' : 'WebSpeech Indic'}</span>
              </div>
            </div>
          </Link>
        </div>

        {/* Controls: Persona Switcher + Language + Judge X-Ray */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Merchant Persona Switcher */}
          <div className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 ring-1 ring-white/15">
            <Store className="h-4 w-4 shrink-0 text-[#00BAF2]" />
            <label htmlFor="merchant-select" className="sr-only">
              Merchant Persona
            </label>
            <select
              id="merchant-select"
              value={selectedMerchant.id}
              onChange={(e) => onSelectMerchant(e.target.value)}
              className="cursor-pointer bg-transparent text-xs font-semibold text-white outline-none sm:text-sm"
            >
              {MERCHANTS.map((m) => (
                <option key={m.id} value={m.id} className="bg-[#002970] text-white">
                  {m.businessName} ({m.locality}) — {formatCompactINR(m.preQualifiedLimit)}
                </option>
              ))}
            </select>
          </div>

          {/* Language Selector */}
          <div className="flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1.5 ring-1 ring-white/15">
            <Globe className="h-4 w-4 shrink-0 text-[#00BAF2]" />
            <label htmlFor="language-select" className="sr-only">
              Language
            </label>
            <select
              id="language-select"
              value={language}
              onChange={(e) => onSelectLanguage(e.target.value as LanguageCode)}
              className="cursor-pointer bg-transparent text-xs font-semibold text-white outline-none sm:text-sm"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-[#002970] text-white">
                  {l.label} ({l.nativeLabel})
                </option>
              ))}
            </select>
          </div>

          {/* Judge X-Ray Mode Toggle */}
          <button
            type="button"
            onClick={onToggleXray}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all sm:text-sm ${
              xrayMode
                ? 'bg-[#00BAF2] text-[#002970] shadow-[0_0_16px_rgba(0,186,242,0.5)]'
                : 'bg-white/10 text-white ring-1 ring-white/20 hover:bg-white/20'
            }`}
          >
            <Eye className="h-4 w-4" />
            <span>Judge X-Ray Mode</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                xrayMode ? 'bg-[#002970] text-white' : 'bg-white/15 text-blue-100'
              }`}
            >
              {xrayMode ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}

