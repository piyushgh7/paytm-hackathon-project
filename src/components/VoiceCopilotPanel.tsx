'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatINR } from '@/lib/format';
import { getLanguageConfig } from '@/lib/languages';
import { computeSpeechBandEnergy, NoiseAdaptiveVad } from '@/lib/vad';
import { ChatTurn, LanguageCode, MerchantPersona } from '@/types/credit';

interface VoiceCopilotPanelProps {
  merchant: MerchantPersona;
  language: LanguageCode;
  turns: ChatTurn[];
  isThinking: boolean;
  onSendUtterance: (
    text: string,
    source: 'mic-whisper' | 'mic-webspeech' | 'chip' | 'text'
  ) => Promise<void>;
  lastAssistantReply: ChatTurn | null;
  onResetChat: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type VadUiState = 'idle' | 'listening' | 'speaking' | 'countdown';

export function VoiceCopilotPanel({
  merchant,
  language,
  turns,
  isThinking,
  onSendUtterance,
  lastAssistantReply,
  onResetChat,
}: VoiceCopilotPanelProps) {
  const [textInput, setTextInput] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSendEnabled, setAutoSendEnabled] = useState(true);
  const [vadState, setVadState] = useState<VadUiState>('idle');
  const [autoSendCountdownSec, setAutoSendCountdownSec] = useState<number>(3.0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const webSpeechTextRef = useRef<string>('');
  const lastSeenTranscriptRef = useRef<string>('');
  const stopInitiatedRef = useRef<boolean>(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const vadIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const vadRef = useRef<NoiseAdaptiveVad>(new NoiseAdaptiveVad({ silenceTimeoutMs: 3000 }));
  const autoSendEnabledRef = useRef<boolean>(autoSendEnabled);

  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const turnElementRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const lastSpokenIdRef = useRef<string | null>(null);

  useEffect(() => {
    autoSendEnabledRef.current = autoSendEnabled;
  }, [autoSendEnabled]);

  const langCfg = getLanguageConfig(language);
  const chips = merchant.voiceChips[language] || merchant.voiceChips.hinglish;

  // Scroll ONLY the internal chat feed container — never the outer webpage viewport.
  // When an assistant reply arrives, align the top of the assistant bubble so it's immediately readable.
  useEffect(() => {
    const container = feedContainerRef.current;
    if (!container) return;
    if (turns.length === 0 && !isThinking) return;

    const latest = turns[turns.length - 1];
    if (!isThinking && latest?.role === 'assistant') {
      const bubbleEl = turnElementRefs.current[latest.id];
      if (bubbleEl) {
        const targetTop = Math.max(0, bubbleEl.offsetTop - container.offsetTop - 8);
        container.scrollTo({ top: targetTop, behavior: 'smooth' });
        return;
      }
    }

    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
  }, [turns, isThinking]);

  const cleanupVadAndAudio = useCallback(() => {
    if (vadIntervalRef.current) {
      clearInterval(vadIntervalRef.current);
      vadIntervalRef.current = null;
    }
    analyserRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setVadState('idle');
    setAutoSendCountdownSec(3.0);
  }, []);

  const speakText = useCallback(
    (text: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || !ttsEnabled) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = langCfg.bcp47;
        utter.rate = 0.98;
        utter.pitch = 1.02;

        const voices = window.speechSynthesis.getVoices();
        const exact = voices.find((v) =>
          v.lang.toLowerCase().startsWith(langCfg.bcp47.toLowerCase())
        );
        const fallbackIn = voices.find((v) => v.lang.toLowerCase().includes('in'));
        if (exact) utter.voice = exact;
        else if (fallbackIn) utter.voice = fallbackIn;

        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);

        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
      }
    },
    [langCfg.bcp47, ttsEnabled]
  );

  // Auto-speak new assistant reply
  useEffect(() => {
    if (
      lastAssistantReply &&
      lastAssistantReply.id !== lastSpokenIdRef.current &&
      ttsEnabled
    ) {
      lastSpokenIdRef.current = lastAssistantReply.id;
      speakText(lastAssistantReply.text);
    }
  }, [lastAssistantReply, speakText, ttsEnabled]);

  useEffect(() => {
    return () => {
      cleanupVadAndAudio();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [cleanupVadAndAudio]);

  const stopRecordingAndTranscribe = useCallback(async () => {
    if (stopInitiatedRef.current) return;
    stopInitiatedRef.current = true;

    cleanupVadAndAudio();
    setIsRecording(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      const wsText = webSpeechTextRef.current.trim();
      setLiveTranscript('');
      if (wsText) {
        await onSendUtterance(wsText, 'mic-webspeech');
      }
    }
  }, [cleanupVadAndAudio, onSendUtterance]);

  const startVadMonitoring = useCallback(
    (stream: MediaStream | null) => {
      cleanupVadAndAudio();
      vadRef.current.reset();
      lastSeenTranscriptRef.current = webSpeechTextRef.current;
      setVadState('listening');
      setAutoSendCountdownSec(3.0);

      let freqBins: Uint8Array<ArrayBuffer> | null = null;
      if (stream && typeof window !== 'undefined') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          try {
            const ctx = new AudioCtx();
            const source = ctx.createMediaStreamSource(stream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 1024;
            analyser.smoothingTimeConstant = 0.25;
            source.connect(analyser);
            audioCtxRef.current = ctx;
            analyserRef.current = analyser;
            freqBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
          } catch {
            // Fall back to transcript-driven VAD if AudioContext fails
          }
        }
      }

      vadIntervalRef.current = setInterval(() => {
        if (stopInitiatedRef.current) return;

        let energy = 0;
        if (analyserRef.current && audioCtxRef.current && freqBins) {
          analyserRef.current.getByteFrequencyData(freqBins);
          energy = computeSpeechBandEnergy(
            freqBins,
            audioCtxRef.current.sampleRate,
            analyserRef.current.fftSize
          );
        }

        const currentTranscript = webSpeechTextRef.current;
        const hasNewTranscript =
          currentTranscript.length > 0 && currentTranscript !== lastSeenTranscriptRef.current;
        if (hasNewTranscript) {
          lastSeenTranscriptRef.current = currentTranscript;
        }

        const snap = vadRef.current.update(energy, Date.now(), hasNewTranscript);

        if (snap.isSpeechActive) {
          setVadState('speaking');
          setAutoSendCountdownSec(3.0);
        } else if (snap.hasSpoken && autoSendEnabledRef.current) {
          setVadState('countdown');
          setAutoSendCountdownSec(Number((snap.remainingAutoSendMs / 1000).toFixed(1)));
        } else {
          setVadState('listening');
        }

        if (autoSendEnabledRef.current && snap.shouldAutoSend) {
          void stopRecordingAndTranscribe();
        }
      }, 100);
    },
    [cleanupVadAndAudio, stopRecordingAndTranscribe]
  );

  const startRecording = async () => {
    setMicError(null);
    setLiveTranscript('');
    webSpeechTextRef.current = '';
    lastSeenTranscriptRef.current = '';
    stopInitiatedRef.current = false;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }

    // Start Web Speech API in parallel as seamless fallback & live preview
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = langCfg.bcp47;
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (event) => {
          let combined = '';
          for (let i = 0; i < event.results.length; i++) {
            combined += event.results[i][0].transcript + ' ';
          }
          const clean = combined.trim();
          webSpeechTextRef.current = clean;
          setLiveTranscript(clean);
        };
        rec.onerror = () => {
          // Whisper path may still succeed
        };
        rec.start();
        recognitionRef.current = rec;
      } catch {
        recognitionRef.current = null;
      }
    }

    // Capture audio via MediaRecorder for Groq Whisper (/api/transcribe) with browser noise suppression
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (recognitionRef.current) {
          setIsRecording(true);
          startVadMonitoring(null);
          return;
        }
        setMicError(
          'Microphone capture is not supported in this browser. Use text or demo chips below.'
        );
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const wsFallback = webSpeechTextRef.current.trim();

        setIsTranscribing(true);
        try {
          const fd = new FormData();
          fd.append('audio', blob, `voice.${mimeType.includes('webm') ? 'webm' : 'm4a'}`);
          fd.append('language', language);

          const res = await fetch('/api/transcribe', { method: 'POST', body: fd });
          const data = (await res.json()) as {
            text?: string;
            fallbackToWebSpeech?: boolean;
          };

          if (!data.fallbackToWebSpeech && data.text && data.text.trim().length > 0) {
            setLiveTranscript(data.text.trim());
            await onSendUtterance(data.text.trim(), 'mic-whisper');
          } else if (wsFallback.length > 0) {
            await onSendUtterance(wsFallback, 'mic-webspeech');
          } else {
            setMicError(
              'No speech detected. Try speaking clearly near the mic or tap a demo chip below.'
            );
          }
        } catch {
          if (wsFallback.length > 0) {
            await onSendUtterance(wsFallback, 'mic-webspeech');
          } else {
            setMicError('Could not transcribe audio. Please use text or a quick utterance chip.');
          }
        } finally {
          setIsTranscribing(false);
          setLiveTranscript('');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      startVadMonitoring(stream);
    } catch {
      if (recognitionRef.current) {
        setIsRecording(true);
        startVadMonitoring(null);
      } else {
        setMicError(
          'Microphone permission denied or unavailable. Use the quick demo utterance chips below!'
        );
      }
    }
  };

  const handleMicToggle = () => {
    if (isRecording) {
      void stopRecordingAndTranscribe();
    } else {
      void startRecording();
    }
  };

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = textInput.trim();
    if (!clean || isThinking) return;
    setTextInput('');
    await onSendUtterance(clean, 'text');
  };

  const activeLed = isRecording || isSpeaking || isThinking;

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200/90 bg-white shadow-sm">
      {/* Top Soundbox Header + Audio Out Widget */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl bg-gradient-to-r from-[#002970] via-[#00348d] to-[#002970] px-5 py-4 text-white">
        <div className="flex items-center gap-3.5">
          {/* Animated Soundbox Hardware Visual */}
          <div className="relative flex h-14 w-14 items-center justify-center">
            {activeLed && (
              <>
                <span className="animate-soundbox-ring absolute inset-0 rounded-2xl border-2 border-[#00BAF2]" />
                <span
                  className="animate-soundbox-ring absolute inset-0 rounded-2xl border border-[#00BAF2]"
                  style={{ animationDelay: '0.55s' }}
                />
              </>
            )}
            <div
              className={`relative flex h-12 w-12 flex-col items-center justify-center rounded-xl border bg-slate-950/90 shadow-inner transition-all ${
                activeLed
                  ? 'border-[#00BAF2] shadow-[0_0_18px_rgba(0,186,242,0.65)]'
                  : 'border-slate-700'
              }`}
            >
              {/* Speaker grille */}
              <div className="grid grid-cols-3 gap-0.5">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-1 w-1 rounded-full ${
                      activeLed ? 'bg-[#00BAF2]' : 'bg-slate-500'
                    }`}
                  />
                ))}
              </div>
              <span className="mt-1 text-[8px] font-extrabold tracking-widest text-[#00BAF2]">
                PAYTM
              </span>
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold sm:text-base">
                Paytm Soundbox Voice Copilot
              </h3>
              <span className="rounded-full bg-[#00BAF2]/20 px-2 py-0.5 text-[10px] font-bold text-[#7CE3FF] ring-1 ring-[#00BAF2]/40">
                {langCfg.nativeLabel}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-blue-200">
              {isRecording
                ? vadState === 'speaking'
                  ? 'Speaker detected • Listening...'
                  : vadState === 'countdown'
                  ? `Pause detected • Auto-sending in ${autoSendCountdownSec.toFixed(1)}s...`
                  : 'Listening (filtering ambient noise)...'
                : isTranscribing
                ? 'Transcribing Indic speech...'
                : isThinking
                ? 'AI negotiating & checking risk guardrails...'
                : isSpeaking
                ? 'Soundbox speaking...'
                : 'Vyapar Sahayak ready • Tap mic or pick an utterance'}
            </p>
          </div>
        </div>

        {/* Paytm Soundbox Audio Out Widget */}
        <div className="flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
          <div className="flex h-5 items-end gap-0.5" aria-hidden="true">
            <span
              className={`w-1 rounded-full bg-[#00BAF2] transition-all ${
                isSpeaking ? 'animate-wave-1 h-5' : 'h-1.5 opacity-40'
              }`}
            />
            <span
              className={`w-1 rounded-full bg-[#00BAF2] transition-all ${
                isSpeaking ? 'animate-wave-2 h-5' : 'h-2.5 opacity-40'
              }`}
            />
            <span
              className={`w-1 rounded-full bg-[#00BAF2] transition-all ${
                isSpeaking ? 'animate-wave-3 h-5' : 'h-3.5 opacity-40'
              }`}
            />
            <span
              className={`w-1 rounded-full bg-[#00BAF2] transition-all ${
                isSpeaking ? 'animate-wave-4 h-5' : 'h-2 opacity-40'
              }`}
            />
            <span
              className={`w-1 rounded-full bg-[#00BAF2] transition-all ${
                isSpeaking ? 'animate-wave-5 h-5' : 'h-1.5 opacity-40'
              }`}
            />
          </div>
          <span className="text-[11px] font-semibold text-blue-100">
            Soundbox Audio Out
          </span>
          <button
            type="button"
            onClick={() => {
              if (ttsEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
                setIsSpeaking(false);
              }
              setTtsEnabled((v) => !v);
            }}
            title={ttsEnabled ? 'Mute Soundbox Audio' : 'Enable Soundbox Audio'}
            className="rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
          >
            {ttsEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onResetChat}
            title="Reset Conversation"
            className="rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Conversation Feed (Internal Scroll Only) */}
      <div
        ref={feedContainerRef}
        className="max-h-[340px] min-h-[220px] flex-1 space-y-3 overflow-y-auto bg-[#F8FAFC] p-4"
      >
        {turns.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center">
            <Sparkles className="mx-auto h-6 w-6 text-[#00BAF2]" />
            <p className="mt-2 text-sm font-bold text-[#002970]">
              {langCfg.sampleGreeting}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Speak into your microphone or tap one of the {langCfg.label} demo prompts below to
              negotiate loan amount, daily Soundbox % deduction, and DPDP consent live.
            </p>
          </div>
        )}

        {turns.map((turn) => (
          <div
            key={turn.id}
            ref={(el) => {
              turnElementRefs.current[turn.id] = el;
            }}
            className={`flex flex-col ${
              turn.role === 'merchant' ? 'items-end' : 'items-start'
            }`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm shadow-xs ${
                turn.role === 'merchant'
                  ? 'rounded-br-sm bg-[#002970] text-white'
                  : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'
              }`}
            >
              <div className="mb-1 flex items-center justify-between gap-3 text-[10px] font-semibold opacity-75">
                <span>
                  {turn.role === 'merchant' ? merchant.ownerName : 'Paytm Vyapar Sahayak AI'}
                </span>
                <span>{turn.timestamp}</span>
              </div>

              <p className="leading-relaxed font-medium">{turn.text}</p>

              {turn.role === 'assistant' && turn.englishTranslation && (
                <div className="mt-2 border-t border-slate-100 pt-1.5 text-xs text-slate-500">
                  <span className="font-semibold text-slate-600">EN Translation: </span>
                  {turn.englishTranslation}
                </div>
              )}

              {turn.role === 'assistant' && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => speakText(turn.text)}
                    className="inline-flex items-center gap-1 rounded-md bg-cyan-50 px-2 py-0.5 text-[11px] font-semibold text-[#002970] hover:bg-cyan-100"
                  >
                    <Volume2 className="h-3 w-3 text-[#00BAF2]" />
                    Replay Audio
                  </button>

                  {turn.extractedIntent?.loan_purpose && (
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      Purpose: {turn.extractedIntent.loan_purpose}
                    </span>
                  )}
                  {turn.extractedIntent?.requested_amount && (
                    <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[#002970]">
                      Asked: {formatINR(turn.extractedIntent.requested_amount)}
                    </span>
                  )}
                  {turn.extractedIntent?.dpdp_consent_given && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#059669]">
                      <ShieldCheck className="h-3 w-3" />
                      DPDP Consent Verified
                    </span>
                  )}
                  {turn.extractedIntent?.ready_for_kfs && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#059669]">
                      <CheckCircle2 className="h-3 w-3" />
                      Ready for KFS
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {isThinking && (
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-[#002970] w-fit">
            <Loader2 className="h-4 w-4 animate-spin text-[#00BAF2]" />
            Vyapar Sahayak is computing offer terms in {langCfg.label}...
          </div>
        )}
      </div>

      {/* Mic + Quick Demo Utterance Chips + Text Input */}
      <div className="space-y-3 border-t border-slate-200 bg-white p-4 rounded-b-2xl">
        {/* Live Transcript / Mic Error */}
        {(liveTranscript || micError) && (
          <div
            className={`rounded-xl px-3 py-2 text-xs ${
              micError
                ? 'border border-amber-200 bg-amber-50 text-amber-900'
                : 'border border-cyan-200 bg-cyan-50 text-[#002970]'
            }`}
          >
            {micError ? micError : `Live Transcript: "${liveTranscript}"`}
          </div>
        )}

        {/* Primary Mic Action + Auto-send on Pause Toggle */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={handleMicToggle}
            disabled={isThinking || isTranscribing}
            className={`flex flex-1 items-center justify-center gap-3 rounded-xl px-4 py-3 text-sm font-extrabold shadow-sm transition-all disabled:opacity-60 ${
              isRecording
                ? 'bg-[#DC2626] text-white ring-4 ring-red-200'
                : 'bg-[#00BAF2] text-[#002970] hover:bg-[#00a6d9]'
            }`}
          >
            {isRecording ? (
              <>
                <MicOff className="h-5 w-5" />
                <span>
                  {vadState === 'countdown' && autoSendEnabled
                    ? `Tap to Send Now (Auto in ${autoSendCountdownSec.toFixed(1)}s)`
                    : `Tap to Stop & Send Voice (${langCfg.nativeLabel})`}
                </span>
              </>
            ) : isTranscribing ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Transcribing Speech...</span>
              </>
            ) : (
              <>
                <Mic className="h-5 w-5" />
                <span>Tap to Speak ({langCfg.nativeLabel})</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setAutoSendEnabled((v) => !v)}
            title="Automatically send voice command 3 seconds after speaker stops (ignores steady background noise)"
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-3 text-xs font-bold transition sm:py-3 ${
              autoSendEnabled
                ? 'border-emerald-200 bg-emerald-50 text-[#059669]'
                : 'border-slate-200 bg-slate-50 text-slate-500'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                autoSendEnabled ? 'bg-[#059669]' : 'bg-slate-400'
              }`}
            />
            <span>Auto-send 3s</span>
          </button>
        </div>

        {/* 4 One-Click Realistic Utterance Chips */}
        <div>
          <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            One-Click Demo Voice Utterances ({langCfg.label})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {chips.map((chip, idx) => (
              <button
                key={`${language}-${idx}`}
                type="button"
                disabled={isThinking || isRecording}
                onClick={() => void onSendUtterance(chip, 'chip')}
                className="rounded-lg border border-slate-200 bg-[#F4F7FB] px-2.5 py-1.5 text-left text-xs font-medium text-[#002970] transition hover:border-[#00BAF2] hover:bg-cyan-50 disabled:opacity-50"
              >
                “{chip}”
              </button>
            ))}
          </div>
        </div>

        {/* Text Input Fallback */}
        <form onSubmit={handleTextSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder={`Type in ${langCfg.label} or English (e.g., "35k chahiye 6% daily cut pe")...`}
            disabled={isThinking}
            className="flex-1 rounded-xl border border-slate-200 bg-[#F4F7FB] px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#00BAF2] focus:bg-white focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={!textInput.trim() || isThinking}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#002970] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#001d52] disabled:opacity-50 sm:text-sm"
          >
            <Send className="h-4 w-4" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
