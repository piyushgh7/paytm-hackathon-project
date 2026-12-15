# Paytm Soundbox-to-Credit — Indic AI Underwriting & Working-Capital Copilot

Voice-first Indic AI underwriting, working-capital negotiation, and localized RBI Key Fact Statement (KFS) generation inside **Paytm for Business**.

## Features Implemented
- **90-Day Soundbox Telemetry Engine (`src/data/merchants.ts`)**: Deterministic 90-day daily UPI volume, transaction count, unique customer count, Soundbox uptime, refund amounts, 7-day moving average, and cash crunch windows for 3 Bengaluru thin-file merchants:
  1. **Sri Lakshmi Kirana & Provisions** (HSR Layout) — `₹45,000` pre-qualified, pre-festival restocking crunch.
  2. **Namma Filter Coffee & Bakery** (Bellandur) — `₹30,000` pre-qualified, 68% repeat buyer stickiness, espresso grinder CapEx.
  3. **Devi Hardware & Electricals** (Koramangala) — `₹15,000` conservative risk cap (volatile inflows, recent decline, elevated refunds) with optional **Account Aggregator (AA)** bank statement boost.
- **Live AI Underwriting (`/api/underwrite`)**: Auto-detects `GEMINI_API_KEY` (`gemini-2.5-flash`) or `GROQ_API_KEY` (`llama-3.3-70b-versatile`) with Gemini prioritized if both are set. Computes Trust Score (0–900), Traditional Bank vs. Paytm Soundbox AI comparison, and proactive working-capital trigger.
- **Indic Voice Copilot (`/api/voice-agent` + `/api/transcribe`)**:
  - Supports **Hinglish**, **Hindi (`hi-IN`)**, **Kannada (`kn-IN`)**, **Tamil (`ta-IN`)**, and **English (`en-IN`)**.
  - Real microphone recording sent to `/api/transcribe` (Groq Whisper `whisper-large-v3-turbo` when `GROQ_API_KEY` is configured) with automatic parallel fallback to browser `SpeechRecognition` (Web Speech API).
  - Animated Soundbox LED rings + **Paytm Soundbox Audio Out** (`speechSynthesis` + animated waveform bars).
  - 4 localized one-click demo utterance chips per merchant and language + text input fallback.
- **Localized RBI Key Fact Statement (`/api/kfs`)**: Real-time AI-localized RBI Digital Lending KFS with exact financial breakdown, 3-day cooling-off disclosure, LSP/NBFC metadata, DPDP 2023 consent stamp, and instant IMPS disbursement preview.
- **Judge X-Ray Mode**: Live inspector for `/api/underwrite` + `/api/voice-agent` JSON, DPDP 2023 Consent Ledger, and OCEN-style LSP-to-NBFC payload.

## Setup & Running
1. Copy `.env.example` to `.env.local` and set either `GEMINI_API_KEY` or `GROQ_API_KEY` (or both):
   ```env
   GEMINI_API_KEY=your_gemini_key_here
   GROQ_API_KEY=your_groq_key_here
   ```
2. Install & run:
   ```bash
   npm install
   npm run dev
   ```
> **Note for this machine:** Because `C:\` had limited free disk space during setup, `node_modules` and the Next.js build were installed and verified in `D:\paytm-soundbox-cache`. To launch immediately from there, copy `.env.local` into `D:\paytm-soundbox-cache\.env.local` and run `npm run dev` (or `npm run start`) inside `D:\paytm-soundbox-cache`.

