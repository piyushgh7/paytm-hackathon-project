# Paytm Soundbox-to-Credit 🔊💳

**Voice-First Indic AI Underwriting & Working-Capital Copilot for Thin-File Indian MSMEs**  
Built for the **Paytm Build for India AI Hackathon (Bengaluru)**

---

## The Problem
Over 63 million Indian MSMEs process daily customer payments via UPI, yet traditional banks routinely **reject** them (`CIBIL: -1`, no audited ITR, zero formal collateral). Meanwhile, generic credit portals force shopkeepers through complex English forms and opaque loan terms—right before a seasonal inventory crunch or equipment upgrade.

## The Solution
**Paytm Soundbox-to-Credit** turns a merchant's **Paytm Soundbox** into a proactive, multilingual AI working-capital copilot inside **Paytm for Business**:

1. **Alternative Cash-Flow Underwriting (`/api/underwrite`)** — Replaces bureau-only rejection with a **0–900 Paytm Cash-Flow Trust Score** derived from 90-day Soundbox UPI volume, settlement consistency, repeat-buyer stickiness, Soundbox uptime, refund ratio, and weekly trend velocity.
2. **Proactive Crunch-Window Detection** — Surfaces an interactive **90-day Recharts cash-flow graph** with 7-day moving averages and an AI-highlighted **Cash Crunch Window** (e.g., pre-festival wholesale restocking dip or CapEx timing).
3. **Voice-First Indic Negotiation Copilot (`/api/voice-agent` + `/api/transcribe` + `src/lib/vad.ts`)** — Speaks and listens in **Hinglish, Hindi (`हिन्दी`), Kannada (`ಕನ್ನಡ`), Tamil (`தமிழ்`), and English**, negotiating loan amount and daily Soundbox EDI deduction % within strict risk guardrails. Features **Noise-Adaptive Auto-Send (2s speaker pause)** that isolates the `300–3400 Hz` voice band and ignores steady background noise, manual **Tap to Stop & Send**, **Paytm Soundbox Audio Out** (`speechSynthesis` + animated waveform), microphone capture (Groq Whisper `whisper-large-v3-turbo` + Web Speech API fallback), internal chat-feed scrolling so replies stay in view, and 4 localized one-click demo chips per merchant.
4. **Localized RBI Key Fact Statement (`/api/kfs`)** — Dynamically generates a compliant **RBI Digital Lending KFS** in the merchant's chosen language with exact APR, processing fee + 18% GST, net disbursed amount, daily deduction estimate, 3-day cooling-off period, RE/LSP disclosure, and DPDP Act 2023 consent artifact reference.
5. **Judge X-Ray Mode** — Real-time developer & compliance inspector revealing raw AI JSON payloads, the **DPDP Act 2023 Consent Ledger**, and the **OCEN-ready LSP-to-NBFC payload**.

---

## Architecture

```mermaid
flowchart LR
    M["Merchant (Voice / Text / Chip)"] --> STT["STT: Groq Whisper / Web Speech API"]
    M --> TEL["90-Day Soundbox Telemetry Engine"]
    STT --> VA["/api/voice-agent (Structured JSON)"]
    TEL --> UW["/api/underwrite (Trust Score 0-900)"]
    TEL --> VA
    UW --> LLM["AI Provider Router (Gemini Flash / Groq Llama 3.3 70B / xAI Grok)"]
    VA --> LLM
    LLM --> OFFER["Live Negotiated Offer + Guardrails"]
    OFFER --> KFS["/api/kfs (Localized RBI KFS)"]
    KFS --> DISP["Instant IMPS Disbursement Preview"]
    OFFER --> XRAY["Judge X-Ray: AI JSON + DPDP Ledger + LSP-NBFC Payload"]
```

---

## Bengaluru Merchant Demo Personas (`src/data/merchants.ts`)

| Merchant | Locality | Daily Inflow | Bureau Status | AI Underwriting Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **Sri Lakshmi Kirana & Provisions** | HSR Layout | `₹14,000 – ₹22,000` | `CIBIL: -1` / No ITR | **Pre-Approved (`₹45,000`)** — Detects upcoming pre-festival restocking crunch & supplier payout spike |
| **Namma Filter Coffee & Bakery** | Bellandur ORR | `₹8,500 – ₹13,000` | `CIBIL: -1` / No ITR | **Pre-Approved (`₹30,000`)** — 68% repeat office-crowd stickiness; espresso grinder CapEx |
| **Devi Hardware & Electricals** | Koramangala | `₹5,000 – ₹48,000` | `CIBIL: -1` / No ITR | **Risk-Capped (`₹15,000`)** — High volatility, ~18% 3-week drop & elevated refunds; offers **Account Aggregator (AA)** bank-statement boost up to `₹35,000` |

---

## Tech Stack
- **Framework:** Next.js 15 (App Router) + TypeScript
- **Styling & UI:** Tailwind CSS v4 + `lucide-react`
- **Data Visualization:** Recharts (`ComposedChart` with `Area`, `Line`, `ReferenceArea`)
- **AI Backend (`src/lib/ai-provider.ts`):**
  - **Google Gemini** (`@google/genai` — auto-fallback across `gemini-2.5-flash`, `gemini-3.5-flash-lite`, `gemini-2.5-flash-lite`, prioritized when `GEMINI_API_KEY` is set)
  - **Groq** (`groq-sdk` — `llama-3.3-70b-versatile` for reasoning + `whisper-large-v3-turbo` for `/api/transcribe` when a `gsk_...` `GROQ_API_KEY` is set)
  - **xAI Grok** (`grok-3-mini` when `XAI_API_KEY` or an `xai-...` key is set)
- **Voice In/Out & Noise-Adaptive VAD:** Browser `MediaRecorder` (`echoCancellation`, `noiseSuppression`, `autoGainControl`) + custom `NoiseAdaptiveVad` (`src/lib/vad.ts`) analyzing `300–3400 Hz` speech-band FFT energy to ignore steady background noise and auto-send after a **2s speaker pause** → `/api/transcribe` with parallel Web Speech API (`SpeechRecognition`) fallback + `speechSynthesis` configured for `hi-IN`, `kn-IN`, `ta-IN`, `en-IN`.
- **Brand & Navigation:** Custom `logo.png` + `Paytm for Business` header link to `/`, `favicon.jpg`, and viewport-safe internal chat scrolling.
- **Indian Currency Formatting:** `Intl.NumberFormat('en-IN')` across all UI, charts, and KFS breakdowns.

---

## Quickstart

### 1. Clone & Install
```bash
git clone https://github.com/piyushgh7/paytm-hackathon-project.git
cd paytm-hackathon-project
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and add **at least one** AI provider key:
```bash
cp .env.example .env.local
```

```env
# Prioritized if set (supports Gemini 2.5 Flash / 3.5 Flash Lite)
GEMINI_API_KEY=your_gemini_api_key

# Optional: Groq key (gsk_...) enables Llama 3.3 70B + Whisper STT
GROQ_API_KEY=your_groq_api_key

# Optional: xAI Grok key (xai-...)
XAI_API_KEY=
```

### 3. Run Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in Chrome or Edge.

---

## 60-Second Hackathon Judge Walkthrough
1. **Switch Personas** in the header between **Sri Lakshmi Kirana** (`PRE-APPROVED`), **Namma Filter Coffee** (`PRE-APPROVED`), and **Devi Hardware** (`RISK-CAPPED`, then click **Link Account Aggregator (AA)** to watch the AI re-underwrite in real time).
2. **Switch Languages** (`Hinglish`, `हिन्दी`, `ಕನ್ನಡ`, `தமிழ்`, `English`) and tap **Speak** or any of the 4 localized demo chips to negotiate loan amount and daily Soundbox deduction %.
3. **Say or tap consent** (e.g., *"Haan, mera Soundbox data aur consent use karke KFS bana do"*) to flip **DPDP 2023 Consent** to `GRANTED`, then generate the **Localized RBI KFS** and preview instant IMPS disbursement.
4. Toggle **Judge X-Ray Mode** in the top bar to inspect live `/api/underwrite` & `/api/voice-agent` JSON, the DPDP consent ledger, and the OCEN-style LSP-to-NBFC payload.

---

## API Routes
- `GET /api/health` — Reports active LLM provider and Whisper STT availability.
- `POST /api/underwrite` — Live AI cash-flow scoring, risk tiering, and working-capital trigger generation.
- `POST /api/voice-agent` — Stateful Indic negotiation engine returning strict JSON + updated offer terms.
- `POST /api/transcribe` — Groq Whisper audio transcription with automatic Web Speech API fallback flag.
- `POST /api/kfs` — AI-localized RBI Digital Lending Key Fact Statement with deterministic fee/APR/GST math.
