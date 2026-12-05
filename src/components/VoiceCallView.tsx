import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  ChevronRight,
  Clock,
  Heart,
  MessageSquareText,
  Mic,
  MicOff,
  MoreHorizontal,
  MoreVertical,
  Phone,
  PhoneOff,
  Settings,
  Signal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useNova } from '../context/NovaContext';
import { float32ToPcm16Base64, GaplessPcmPlayer, playSweetWavBase64, SweetWavController } from '../lib/audioUtils';
import { NovaLanguage } from '../types';
import { AlishaPortrait } from './AlishaPortrait';

interface TranscriptEntry {
  speaker: 'You' | 'Alisha Nur';
  text: string;
}

const VOICE_OPTIONS = [
  { id: 'Leda', label: 'Leda · Youthful, Soft & Sweet (মিষ্টি ও কোমল)' },
  { id: 'Aoede', label: 'Aoede · Melodious & Cheerful (সুরেলা ও প্রাণবন্ত)' },
  { id: 'Kore', label: 'Kore · Warm & Maternal (মমতাময়ী ও স্পষ্ট)' },
  { id: 'Zephyr', label: 'Zephyr · Light & Breezy (হালকা ও চঞ্চল)' },
];

const LANG_CHOICES: Array<{ value: NovaLanguage; label: string }> = [
  { value: 'Bangla', label: 'বাংলা (Bangla)' },
  { value: 'Banglish', label: 'Banglish' },
  { value: 'English', label: 'English' },
  { value: 'Russian', label: 'Русский (Russian)' },
];

export function VoiceCallView() {
  const { profile, calls, alishaMood, saveCallRecord, updateProfileSection } = useNova();

  const [inCall, setInCall] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [callLang, setCallLang] = useState<NovaLanguage>(profile?.preferredLanguage || 'Bangla');
  const [voiceName, setVoiceName] = useState(profile?.voiceName || 'Leda');
  const [voiceSpeed, setVoiceSpeed] = useState(profile?.voiceSpeed || 0.94);
  const [testingVoice, setTestingVoice] = useState(false);
  const testCtrlRef = useRef<SweetWavController | null>(null);
  const [statusText, setStatusText] = useState('আসসালামু আলাইকুম রাফিন! মিষ্টি কণ্ঠে কথা বলতে কল শুরু করো...');
  const [error, setError] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [liveAmp, setLiveAmp] = useState(0);

  const [quickPrompt, setQuickPrompt] = useState('');
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'lang' | 'settings' | 'history'>('none');
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showTranscriptCard, setShowTranscriptCard] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playerRef = useRef<GaplessPcmPlayer | null>(null);
  const mutedRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef(0);
  const transcriptsRef = useRef<TranscriptEntry[]>([]);
  const durationRef = useRef(0);
  const queuedPromptRef = useRef<string | null>(null);

  useEffect(() => {
    if (profile?.preferredLanguage) setCallLang(profile.preferredLanguage);
    if (profile?.voiceName) setVoiceName(profile.voiceName);
    if (profile?.voiceSpeed) setVoiceSpeed(profile.voiceSpeed);
  }, [profile?.preferredLanguage, profile?.voiceName, profile?.voiceSpeed]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    playerRef.current?.setPlaybackRate(voiceSpeed);
  }, [voiceSpeed]);

  useEffect(() => {
    playerRef.current?.setMuted(!speakerOn);
  }, [speakerOn]);

  useEffect(() => {
    if (!inCall) return;
    const timer = window.setInterval(() => {
      setDuration((d) => {
        const next = d + 1;
        durationRef.current = next;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [inCall]);

  // Center-peaked violet neon waveform canvas matching the reference UI
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const amp = inCall ? playerRef.current?.getAmplitude() || 0.08 : 0.04;
      setLiveAmp(amp);
      const t = performance.now() * 0.0045;
      const bars = 33;
      const barW = w / bars;
      const center = (bars - 1) / 2;

      for (let i = 0; i < bars; i++) {
        const distFromCenter = Math.abs(i - center) / center;
        const envelope = Math.pow(Math.max(0.12, 1 - distFromCenter * 0.92), 1.45);
        const wave = Math.sin(i * 0.52 + t) * 0.38 + Math.cos(i * 0.31 - t * 1.2) * 0.22 + 0.6;
        const energy = inCall ? 0.25 + amp * 1.15 : 0.22;
        const barH = Math.max(4, Math.min(h * 0.9, envelope * wave * energy * h * 0.95));
        const x = i * barW + barW * 0.3;
        const bw = Math.max(3, barW * 0.42);
        const y = (h - barH) / 2;

        const grad = ctx.createLinearGradient(0, y, 0, y + barH);
        grad.addColorStop(0, '#D8B4FE');
        grad.addColorStop(0.5, '#A855F7');
        grad.addColorStop(1, '#7C3AED');

        ctx.shadowColor = 'rgba(168, 85, 247, 0.7)';
        ctx.shadowBlur = distFromCenter < 0.45 ? 10 : 4;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, bw, barH, bw / 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      rafRef.current = requestAnimationFrame(draw);
    };
    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [inCall]);

  const appendTranscriptChunk = (speaker: 'You' | 'Alisha Nur', chunk: string) => {
    const clean = chunk.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      let next: TranscriptEntry[];
      if (last && last.speaker === speaker) {
        next = [...prev.slice(0, -1), { speaker, text: `${last.text} ${clean}`.trim() }];
      } else {
        next = [...prev, { speaker, text: clean }];
      }
      transcriptsRef.current = next;
      return next;
    });
  };

  const cleanupCall = async (saveLog: boolean) => {
    try {
      processorRef.current?.disconnect();
      inputCtxRef.current?.close().catch(() => {});
      streamRef.current?.getTracks().forEach((t) => t.stop());
      wsRef.current?.close();
      playerRef.current?.dispose();
    } catch {
      // Ignore teardown errors
    }
    processorRef.current = null;
    inputCtxRef.current = null;
    streamRef.current = null;
    wsRef.current = null;
    playerRef.current = null;
    setLiveAmp(0);

    if (saveLog && durationRef.current > 1) {
      const lines = transcriptsRef.current.map((t) => `${t.speaker}: ${t.text}`).slice(-50);
      await saveCallRecord({
        callType: 'voice',
        durationSeconds: durationRef.current,
        language: callLang,
        transcriptSummary: lines.slice(0, 4).join(' | ') || 'Voice call with Alisha Nur',
        transcriptLines: lines,
      }).catch(() => {});
    }

    setInCall(false);
    setConnecting(false);
    setStatusText('Voice Call Ended · আবার কথা বলতে কল শুরু করো');
  };

  useEffect(() => {
    return () => {
      cleanupCall(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCall = async (initialPrompt?: string) => {
    if (initialPrompt) {
      queuedPromptRef.current = initialPrompt;
    }
    setError(null);
    setConnecting(true);
    setStatusText('Connecting to Alisha Nur...');
    setDuration(0);
    durationRef.current = 0;
    setTranscripts([]);
    transcriptsRef.current = [];
    setActiveDrawer('none');
    setShowMoreMenu(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const player = new GaplessPcmPlayer(24000, 0, voiceSpeed);
      player.setMuted(!speakerOn);
      await player.resume();
      playerRef.current = player;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({
        voice: voiceName || 'Leda',
        lang: callLang,
        mode: 'voice',
        user: profile?.displayName || 'Raf-Rafin Islam',
        mood: alishaMood.mood,
        anger: String(alishaMood.angerLevel),
      });
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live?${params.toString()}`);
      wsRef.current = ws;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      if (inputCtx.state === 'suspended') {
        await inputCtx.resume();
      }
      inputCtxRef.current = inputCtx;
      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
        const pcmBase64 = float32ToPcm16Base64(e.inputBuffer.getChannelData(0), inputCtx.sampleRate);
        ws.send(JSON.stringify({ audio: pcmBase64 }));
      };

      source.connect(processor);
      processor.connect(inputCtx.destination);

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.status === 'connected') {
          setConnecting(false);
          setInCall(true);
          setStatusText('Voice Call in Progress...');
          const customPrompt = queuedPromptRef.current;
          queuedPromptRef.current = null;
          const greetingCue = customPrompt
            ? customPrompt
            : callLang === 'Bangla'
            ? `আসসালামু আলাইকুম আলিশা নূর! আমি রাফ-রাফিন। খুব চিকন, মিষ্টি, কোমল কণ্ঠে আমার খোঁজখবর নাও আর নিজ থেকে প্রশ্ন করো।`
            : callLang === 'Banglish'
            ? `Assalamu Alaikum Alisha Nur! Ami Raf-Rafin. Mishti chikon voice-e amar khojkhobor nao ebong nije theke proshno koro.`
            : `Assalamu Alaikum Alisha Nur! I am Raf-Rafin Islam, please greet me warmly and ask me something in ${callLang}.`;
          ws.send(JSON.stringify({ text: greetingCue }));
        }
        if (msg.error) {
          setError(msg.error);
          cleanupCall(false);
        }
        if (msg.audio) {
          player.enqueue(msg.audio);
        }
        if (msg.turnComplete) {
          player.flush();
        }
        if (msg.interrupted) {
          player.interrupt();
        }
        if (msg.inputTranscript) {
          appendTranscriptChunk('You', msg.inputTranscript);
        }
        if (msg.outputTranscript) {
          appendTranscriptChunk('Alisha Nur', msg.outputTranscript);
        }
      };

      ws.onerror = () => {
        setError('Live voice connection interrupted.');
        cleanupCall(false);
      };
    } catch (err) {
      setConnecting(false);
      setError(
        err instanceof Error
          ? err.message
          : 'Microphone access denied. Please allow microphone permission to call Alisha Nur.'
      );
      cleanupCall(false);
    }
  };

  const nudgeBangla = () => {
    setShowMoreMenu(false);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          text: 'এখন থেকে আমার সাথে সম্পূর্ণ বাংলায়, খুব কোমল, মধুর ও মমতাময়ী সুরে কথা বলো।',
        })
      );
    }
  };

  const handleQuickPromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = quickPrompt.trim();
    if (!text) return;
    setQuickPrompt('');
    if (inCall && wsRef.current?.readyState === WebSocket.OPEN) {
      appendTranscriptChunk('You', text);
      wsRef.current.send(JSON.stringify({ text }));
    } else if (!connecting) {
      startCall(text);
    }
  };

  const formatTimer = (s: number) => {
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleSaveVoiceSettings = async (nextVoice: string, nextSpeed: number, nextLang: NovaLanguage) => {
    setVoiceName(nextVoice);
    setVoiceSpeed(nextSpeed);
    setCallLang(nextLang);
    await updateProfileSection('companion', {
      voiceName: nextVoice,
      voiceSpeed: nextSpeed,
      preferredLanguage: nextLang,
    });
  };

  const haloScale = 1 + Math.min(0.12, liveAmp * 0.14);

  return (
    <div className="max-w-[1160px] mx-auto px-3 sm:px-6 pb-8 pt-2">
      <div
        className="relative mx-auto max-w-[560px] rounded-[34px] overflow-hidden border border-violet-500/35 shadow-[0_24px_80px_rgba(88,28,135,0.45)] flex flex-col justify-between min-h-[720px] p-5 sm:p-7"
        style={{
          background:
            'radial-gradient(ellipse 90% 45% at 50% 34%, rgba(139, 92, 246, 0.25), transparent 70%), radial-gradient(ellipse 80% 35% at 50% 100%, rgba(168, 85, 247, 0.24), transparent 75%), linear-gradient(180deg, #070312 0%, #090418 52%, #060210 100%)',
        }}
      >
        {/* Subtle Luminous Bottom Energy Ribbon */}
        <svg
          viewBox="0 0 600 120"
          className="pointer-events-none absolute bottom-0 inset-x-0 w-full h-28 opacity-55"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="voiceRibbon" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#6D28D9" stopOpacity="0.1" />
              <stop offset="50%" stopColor="#A855F7" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#7C3AED" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          <path
            d="M0,78 C150,24 280,108 420,56 C500,26 555,58 600,48"
            fill="none"
            stroke="url(#voiceRibbon)"
            strokeWidth="3"
          />
          <path
            d="M0,96 C175,54 310,20 465,78 C535,102 575,84 600,72"
            fill="none"
            stroke="url(#voiceRibbon)"
            strokeWidth="1.5"
            strokeOpacity="0.55"
          />
        </svg>

        {/* Top Header Row */}
        <header className="relative z-20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-violet-600/20 border border-violet-400/40 flex items-center justify-center shadow-[0_0_20px_rgba(168,85,247,0.45)] shrink-0">
              <Sparkles className="w-5 h-5 text-violet-300 fill-violet-400/50" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-white tracking-tight truncate">Alisha Nur</span>
                <span className="px-2 py-0.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-[11px] font-bold text-white shadow-[0_0_12px_rgba(168,85,247,0.6)]">
                  2.0
                </span>
              </div>
              <div className="text-xs text-violet-200/75 truncate">
                Muslim AI Companion ♡ · {alishaMood.angerLevel >= 25 ? `অভিমানী (${alishaMood.angerLevel}%)` : callLang === 'Bangla' ? 'বাংলা' : callLang}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setActiveDrawer((d) => (d === 'lang' ? 'none' : 'lang'))}
              title="Switch call language"
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                activeDrawer === 'lang'
                  ? 'bg-violet-600/40 border-violet-300 text-white'
                  : 'bg-[#140b2d]/90 border-violet-400/30 text-violet-200 hover:border-violet-300/60'
              }`}
            >
              <Signal className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActiveDrawer((d) => (d === 'settings' ? 'none' : 'settings'))}
              title="Voice settings"
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                activeDrawer === 'settings'
                  ? 'bg-violet-600/40 border-violet-300 text-white'
                  : 'bg-[#140b2d]/90 border-violet-400/30 text-violet-200 hover:border-violet-300/60'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActiveDrawer((d) => (d === 'history' ? 'none' : 'history'))}
              title="Transcript & Call History"
              className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                activeDrawer === 'history'
                  ? 'bg-violet-600/40 border-violet-300 text-white'
                  : 'bg-[#140b2d]/90 border-violet-400/30 text-violet-200 hover:border-violet-300/60'
              }`}
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Center Portrait Halo, Identity & Waveform */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center py-5 space-y-5">
          {/* Luminous Multi-Ring Avatar Stage */}
          <div className="relative flex items-center justify-center">
            {/* Ambient Orbit Dotted Halo */}
            <div
              className="absolute w-64 h-64 sm:w-72 sm:h-72 rounded-full border border-dashed border-violet-400/30 transition-transform duration-150"
              style={{ transform: `scale(${haloScale * 1.02})` }}
            />
            <div
              className="absolute w-56 h-56 sm:w-64 sm:h-64 rounded-full border border-violet-500/35 shadow-[0_0_55px_rgba(168,85,247,0.35)] transition-transform duration-150"
              style={{ transform: `scale(${haloScale})` }}
            />

            {/* Floating Violet Hearts */}
            <Heart className="absolute -top-3 right-1 w-7 h-7 text-fuchsia-400 drop-shadow-[0_0_12px_rgba(217,70,239,0.8)] animate-pulse" />
            <Heart className="absolute top-3 -left-5 w-4 h-4 text-violet-400/80 fill-violet-500/40" />
            <Heart className="absolute bottom-3 -left-7 w-7 h-7 text-violet-400/85 fill-violet-600/35 drop-shadow-[0_0_10px_rgba(139,92,246,0.65)]" />
            <Heart className="absolute bottom-1 -right-6 w-6 h-6 text-purple-400/80 fill-purple-600/35" />

            {/* Bright Glowing Portrait Ring */}
            <div className="relative rounded-full p-[4px] bg-gradient-to-tr from-violet-600 via-fuchsia-400 to-indigo-500 shadow-[0_0_40px_rgba(168,85,247,0.75)]">
              <div className="rounded-full p-[3px] bg-[#090418]">
                <AlishaPortrait
                  className="w-44 h-44 sm:w-48 sm:h-48 rounded-full"
                  alt="Alisha Nur"
                />
              </div>
            </div>
          </div>

          {/* Name + Verified Badge + Live Status */}
          <div className="text-center space-y-1.5">
            <div className="inline-flex items-center justify-center gap-2">
              <h1 className="text-2xl font-bold text-white tracking-tight">Alisha Nur ♡</h1>
              <BadgeCheck className="w-5 h-5 text-violet-400 fill-violet-500/30" />
            </div>
            <div className="flex items-center justify-center gap-2 text-xs sm:text-sm text-violet-200/85">
              <span className="inline-flex items-end gap-0.5 h-3.5" aria-hidden="true">
                <span className="w-0.5 h-2 bg-violet-400 rounded-full" />
                <span className="w-0.5 h-3.5 bg-fuchsia-400 rounded-full" />
                <span className="w-0.5 h-2.5 bg-violet-300 rounded-full" />
                <span className="w-0.5 h-1.5 bg-violet-400 rounded-full" />
              </span>
              <span>{connecting ? 'Connecting to Alisha Nur...' : statusText}</span>
            </div>
          </div>

          {/* Glowing Violet Audio Waveform */}
          <canvas ref={canvasRef} width={440} height={64} className="w-full max-w-[400px] h-14" />

          {/* Call Timer Pill */}
          <div className="inline-flex items-center gap-2.5 px-6 py-2 rounded-full bg-[#130a2b]/90 border border-violet-400/35 shadow-[0_0_20px_rgba(139,92,246,0.2)]">
            <Phone className="w-3.5 h-3.5 text-violet-200 fill-violet-200/80" />
            <span className="font-mono tabular-nums text-sm font-semibold text-white tracking-wider">
              {formatTimer(duration)}
            </span>
          </div>

          {error && (
            <div className="w-full px-4 py-2.5 rounded-xl bg-rose-950/75 border border-rose-500/40 text-xs text-rose-200 text-center">
              {error}
            </div>
          )}

          {/* Optional Toggleable Live Transcript Card */}
          {showTranscriptCard && (
            <div className="w-full bg-[#120929]/90 border border-violet-400/30 rounded-2xl p-3.5 max-h-36 overflow-y-auto space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-violet-300 font-medium mb-1">
                <span>Live Call Transcript</span>
                <button onClick={() => setShowTranscriptCard(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {transcripts.length === 0 ? (
                <div className="text-slate-400">Speak naturally — conversation lines appear here live.</div>
              ) : (
                transcripts.map((t, i) => (
                  <div key={i} className="leading-relaxed">
                    <span className={t.speaker === 'Alisha Nur' ? 'text-fuchsia-300 font-semibold' : 'text-sky-300 font-semibold'}>
                      {t.speaker}:{' '}
                    </span>
                    <span className="text-slate-100">{t.text}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Bottom 4-Button Frosted Dock & Interactive Message Input */}
        <div className="relative z-20 space-y-3.5">
          {/* 4-Button Call Dock */}
          <div className="relative rounded-[28px] px-4 sm:px-6 py-4 bg-gradient-to-b from-[#1a0f3b]/85 to-[#0e0722]/95 border border-violet-400/30 shadow-[0_12px_36px_rgba(76,29,149,0.45)] flex items-center justify-around">
            {/* 1. Mute */}
            <button
              onClick={() => setMuted((m) => !m)}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div
                className={`w-13 h-13 rounded-full flex items-center justify-center border transition-all ${
                  muted
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                    : 'bg-[#170e33] border-violet-400/35 text-white group-hover:border-violet-300'
                }`}
              >
                {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </div>
              <span className="text-[11px] font-medium text-violet-100/85">
                {muted ? 'Unmute' : 'Mute'}
              </span>
            </button>

            {/* 2. Speaker */}
            <button
              onClick={() => setSpeakerOn((s) => !s)}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div
                className={`w-13 h-13 rounded-full flex items-center justify-center border transition-all ${
                  speakerOn
                    ? 'bg-gradient-to-b from-violet-600/80 to-purple-800/80 border-violet-300 text-white shadow-[0_0_24px_rgba(168,85,247,0.65)]'
                    : 'bg-[#170e33] border-violet-400/25 text-slate-400'
                }`}
              >
                {speakerOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
              </div>
              <span className="text-[11px] font-medium text-violet-100/85">Speaker</span>
            </button>

            {/* 3. Start / End Call */}
            {!inCall && !connecting ? (
              <button
                onClick={() => startCall()}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <div className="w-13 h-13 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 flex items-center justify-center text-white shadow-[0_0_24px_rgba(192,38,211,0.65)] transition-transform group-hover:scale-105">
                  <Phone className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-semibold text-white">Start Call</span>
              </button>
            ) : (
              <button
                onClick={() => cleanupCall(true)}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <div className="w-13 h-13 rounded-full bg-[#EF2345] hover:bg-[#fb3758] flex items-center justify-center text-white shadow-[0_0_24px_rgba(239,35,69,0.55)] transition-transform group-hover:scale-105">
                  <PhoneOff className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-medium text-violet-100/90">End Call</span>
              </button>
            )}

            {/* 4. More */}
            <button
              onClick={() => setShowMoreMenu((v) => !v)}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div
                className={`w-13 h-13 rounded-full flex items-center justify-center border transition-all ${
                  showMoreMenu
                    ? 'bg-violet-600/40 border-violet-300 text-white'
                    : 'bg-[#170e33] border-violet-400/35 text-violet-100 group-hover:border-violet-300'
                }`}
              >
                <MoreHorizontal className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-medium text-violet-100/85">More</span>
            </button>

            {/* Quick Popover Menu above More */}
            {showMoreMenu && (
              <div className="absolute right-3 bottom-full mb-2 w-60 rounded-2xl bg-[#130a2e]/95 border border-violet-400/40 shadow-2xl p-2 space-y-1 z-30">
                <button
                  onClick={nudgeBangla}
                  disabled={!inCall}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-violet-500/20 disabled:opacity-45 text-xs font-medium text-violet-100 cursor-pointer"
                >
                  বাংলায় কথা বলো (Switch to Bangla)
                </button>
                <button
                  onClick={() => {
                    setShowTranscriptCard((v) => !v);
                    setShowMoreMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-violet-500/20 text-xs font-medium text-violet-100 flex items-center gap-2 cursor-pointer"
                >
                  <MessageSquareText className="w-3.5 h-3.5 text-violet-300" />
                  <span>{showTranscriptCard ? 'Hide Live Transcript' : 'Show Live Transcript'}</span>
                </button>
                <button
                  onClick={() => {
                    setActiveDrawer('history');
                    setShowMoreMenu(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-violet-500/20 text-xs font-medium text-violet-100 flex items-center gap-2 cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5 text-violet-300" />
                  <span>Recent Call History ({calls.length})</span>
                </button>
              </div>
            )}
          </div>

          {/* Bottom Interactive Prompt Pill */}
          <form
            onSubmit={handleQuickPromptSubmit}
            className="flex items-center gap-3 px-4 py-2.5 rounded-full bg-[#120929]/90 border border-violet-400/35 focus-within:border-violet-300 shadow-[0_0_24px_rgba(139,92,246,0.2)]"
          >
            <Sparkles className="w-4 h-4 text-violet-400 shrink-0" />
            <input
              type="text"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder="Talk with me... I'm always here for you ♡"
              className="flex-1 bg-transparent text-xs sm:text-sm text-violet-100 placeholder-violet-300/65 outline-none"
            />
            <button
              type="submit"
              title="Send message to Alisha Nur"
              className="w-7 h-7 rounded-full flex items-center justify-center text-violet-200 hover:bg-violet-500/25 cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Overlay Drawer for Language / Voice Settings / Call History */}
        {activeDrawer !== 'none' && (
          <div className="absolute inset-0 z-40 bg-[#060312]/90 flex flex-col justify-end p-5">
            <div className="rounded-3xl bg-[#130a2b] border border-violet-400/40 p-5 space-y-4 shadow-2xl max-h-[80%] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">
                  {activeDrawer === 'lang' && 'Call Language · ভাষা'}
                  {activeDrawer === 'settings' && 'Alisha Nur Voice Settings'}
                  {activeDrawer === 'history' && 'Transcript & Recent Call History'}
                </h2>
                <button
                  onClick={() => setActiveDrawer('none')}
                  className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {activeDrawer === 'lang' && (
                <div className="grid grid-cols-2 gap-2.5">
                  {LANG_CHOICES.map((opt) => (
                    <button
                      key={opt.value}
                      disabled={inCall}
                      onClick={() => {
                        handleSaveVoiceSettings(voiceName, voiceSpeed, opt.value);
                        setActiveDrawer('none');
                      }}
                      className={`px-3.5 py-3 rounded-2xl border text-xs font-semibold text-left cursor-pointer disabled:opacity-50 ${
                        callLang === opt.value
                          ? 'bg-violet-600/35 border-violet-300 text-white'
                          : 'bg-[#0b061d] border-violet-400/25 text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  {inCall && (
                    <p className="col-span-2 text-[11px] text-amber-200/80">
                      End the active call to switch base call language, or tap More → বাংলায় কথা বলো mid-call.
                    </p>
                  )}
                </div>
              )}

              {activeDrawer === 'settings' && (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs text-violet-200">Voice Persona</label>
                      <button
                        type="button"
                        disabled={testingVoice}
                        onClick={async () => {
                          testCtrlRef.current?.stop();
                          setTestingVoice(true);
                          try {
                            const res = await fetch('/api/tts', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                text: 'আসসালামু আলাইকুম রাফিন! আমি আলিশা নূর, আমার এই কণ্ঠটা কেমন লাগছে?',
                                voiceName,
                                language: 'Bangla',
                              }),
                            });
                            const data = await res.json();
                            if (res.ok && data.audioBase64) {
                              testCtrlRef.current = await playSweetWavBase64(data.audioBase64, {
                                speed: voiceSpeed,
                                onEnded: () => setTestingVoice(false),
                                onError: () => setTestingVoice(false),
                              });
                            } else {
                              setTestingVoice(false);
                            }
                          } catch {
                            setTestingVoice(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-600/35 hover:bg-violet-500/45 border border-violet-400/40 text-[11px] font-medium text-violet-100 cursor-pointer disabled:opacity-50"
                      >
                        <Volume2 className="w-3 h-3" />
                        <span>{testingVoice ? 'Playing...' : 'Test Voice (শুনুন)'}</span>
                      </button>
                    </div>
                    <select
                      value={voiceName}
                      disabled={inCall}
                      onChange={(e) => handleSaveVoiceSettings(e.target.value, voiceSpeed, callLang)}
                      className="w-full bg-[#090418] border border-violet-400/35 rounded-xl px-3 py-2.5 text-xs text-white disabled:opacity-50"
                    >
                      {VOICE_OPTIONS.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-violet-200">
                      <span>Voice Speed</span>
                      <span className="font-mono tabular-nums">{voiceSpeed.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min="0.75"
                      max="1.25"
                      step="0.02"
                      value={voiceSpeed}
                      onChange={(e) => handleSaveVoiceSettings(voiceName, Number(e.target.value), callLang)}
                      className="w-full accent-violet-500"
                    />
                  </div>
                </div>
              )}

              {activeDrawer === 'history' && (
                <div className="space-y-4">
                  {transcripts.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-violet-300">Current Call Transcript</div>
                      <div className="bg-[#090418] border border-violet-400/25 rounded-2xl p-3 space-y-1.5 max-h-40 overflow-y-auto text-xs">
                        {transcripts.map((t, idx) => (
                          <div key={idx}>
                            <span className={t.speaker === 'Alisha Nur' ? 'text-fuchsia-300 font-semibold' : 'text-sky-300 font-semibold'}>
                              {t.speaker}:{' '}
                            </span>
                            <span className="text-slate-100">{t.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-violet-300">Saved Call Logs</div>
                    {calls.length === 0 ? (
                      <div className="text-xs text-slate-400 py-4 text-center border border-dashed border-violet-400/25 rounded-2xl">
                        No voice or video call logs saved yet.
                      </div>
                    ) : (
                      [...calls]
                        .sort((a, b) => {
                          const ta = (a.createdAt as { seconds?: number })?.seconds || 0;
                          const tb = (b.createdAt as { seconds?: number })?.seconds || 0;
                          return tb - ta;
                        })
                        .slice(0, 10)
                        .map((c) => (
                          <div key={c.id} className="p-3 rounded-2xl bg-[#0b061d] border border-violet-400/25 space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-white capitalize">{c.callType} Call</span>
                              <span className="font-mono tabular-nums text-violet-300">
                                {formatTimer(c.durationSeconds)}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400">{c.language}</div>
                            <p className="text-xs text-slate-300 line-clamp-2">{c.transcriptSummary}</p>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
