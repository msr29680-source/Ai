import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MoreHorizontal,
  MoreVertical,
  Phone,
  PhoneOff,
  Signal,
  SlidersHorizontal,
  Sparkles,
  User,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useNova } from '../context/NovaContext';
import { float32ToPcm16Base64, GaplessPcmPlayer } from '../lib/audioUtils';
import { NovaLanguage } from '../types';
import { AlishaLiveCanvas } from './AlishaLiveCanvas';
import { AvatarCanvas } from './AvatarCanvas';

const AVATAR_THEMES = ['Obsidian Violet', 'Sapphire Studio', 'Warm Amber'];
const AVATAR_OUTFITS = ['Tailored Blazer', 'Flight Jacket', 'Lab Coat'];
const AVATAR_BACKGROUNDS = ['Deep Observatory', 'Aerospace Hangar', 'Neural Studio'];

const LANG_OPTIONS: Array<{ value: NovaLanguage; label: string }> = [
  { value: 'Bangla', label: 'বাংলা (Bangla)' },
  { value: 'Banglish', label: 'Banglish' },
  { value: 'English', label: 'English' },
  { value: 'Russian', label: 'Русский' },
];

export function VideoCallView() {
  const { profile, alishaMood, updateProfileSection, saveCallRecord } = useNova();

  const [inCall, setInCall] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [visualMode, setVisualMode] = useState<'portrait' | 'avatar3d'>('portrait');
  const [callLang, setCallLang] = useState<NovaLanguage>(profile?.preferredLanguage || 'Bangla');
  const [showCustomize, setShowCustomize] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [subtitle, setSubtitle] = useState('আসসালামু আলাইকুম রাফিন! ভিডিও কল শুরু করতে নিচে ক্লিক করো...');
  const [error, setError] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [emotion, setEmotion] = useState('warm');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [liveAmp, setLiveAmp] = useState(0);
  const [previewTalking, setPreviewTalking] = useState(false);

  const [avatarTheme, setAvatarTheme] = useState(profile?.avatarTheme || 'Obsidian Violet');
  const [avatarOutfit, setAvatarOutfit] = useState(profile?.avatarOutfit || 'Tailored Blazer');
  const [avatarBackground, setAvatarBackground] = useState(profile?.avatarBackground || 'Deep Observatory');

  const stageRef = useRef<HTMLDivElement | null>(null);
  const amplitudeRef = useRef(0);
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playerRef = useRef<GaplessPcmPlayer | null>(null);
  const userVideoRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const camTimerRef = useRef(0);
  const micEnabledRef = useRef(true);
  const transcriptLinesRef = useRef<string[]>([]);
  const durationRef = useRef(0);
  const lastSpeakerRef = useRef<'Alisha Nur' | 'You' | null>(null);

  useEffect(() => {
    if (profile) {
      setAvatarTheme(profile.avatarTheme);
      setAvatarOutfit(profile.avatarOutfit);
      setAvatarBackground(profile.avatarBackground);
      setCallLang(profile.preferredLanguage);
    }
  }, [profile]);

  useEffect(() => {
    micEnabledRef.current = micEnabled;
  }, [micEnabled]);

  useEffect(() => {
    playerRef.current?.setMuted(!speakerOn);
  }, [speakerOn]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!inCall) return;
    const interval = window.setInterval(() => {
      setDuration((d) => {
        const next = d + 1;
        durationRef.current = next;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [inCall]);

  useEffect(() => {
    let raf = 0;
    const poll = () => {
      const amp = playerRef.current?.getAmplitude() || 0;
      amplitudeRef.current = amp;
      setLiveAmp(amp);
      setIsSpeaking(amp > 0.04);
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, []);

  const stopCamera = () => {
    window.clearInterval(camTimerRef.current);
    camStreamRef.current?.getTracks().forEach((t) => t.stop());
    camStreamRef.current = null;
    if (userVideoRef.current) userVideoRef.current.srcObject = null;
    setCamEnabled(false);
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
      camStreamRef.current = stream;
      if (userVideoRef.current) {
        userVideoRef.current.srcObject = stream;
      }
      setCamEnabled(true);

      if (!captureCanvasRef.current) {
        captureCanvasRef.current = document.createElement('canvas');
        captureCanvasRef.current.width = 480;
        captureCanvasRef.current.height = 360;
      }
      camTimerRef.current = window.setInterval(() => {
        const video = userVideoRef.current;
        const canvas = captureCanvasRef.current;
        const ws = wsRef.current;
        if (!video || !canvas || !ws || ws.readyState !== WebSocket.OPEN || video.readyState < 2) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const jpegBase64 = canvas.toDataURL('image/jpeg', 0.65).split(',')[1];
        if (jpegBase64) {
          ws.send(JSON.stringify({ video: jpegBase64 }));
        }
      }, 1000);
    } catch {
      setError('Camera permission denied or unavailable.');
      setCamEnabled(false);
    }
  };

  const endCall = async (saveLog: boolean) => {
    stopCamera();
    try {
      processorRef.current?.disconnect();
      inputCtxRef.current?.close().catch(() => {});
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      wsRef.current?.close();
      playerRef.current?.dispose();
    } catch {
      // Ignore cleanup errors
    }
    processorRef.current = null;
    inputCtxRef.current = null;
    micStreamRef.current = null;
    wsRef.current = null;
    playerRef.current = null;
    amplitudeRef.current = 0;

    if (saveLog && durationRef.current > 1) {
      await saveCallRecord({
        callType: 'video',
        durationSeconds: durationRef.current,
        language: callLang,
        transcriptSummary: transcriptLinesRef.current.slice(0, 4).join(' | ') || 'Video call with Alisha Nur',
        transcriptLines: transcriptLinesRef.current.slice(-50),
      }).catch(() => {});
    }

    setInCall(false);
    setConnecting(false);
    setSubtitle('Video call ended.');
  };

  useEffect(() => {
    return () => {
      endCall(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateSubtitleStream = (speaker: 'Alisha Nur' | 'You', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    if (lastSpeakerRef.current === speaker && transcriptLinesRef.current.length > 0) {
      const last = transcriptLinesRef.current[transcriptLinesRef.current.length - 1];
      const merged = `${last} ${clean}`;
      transcriptLinesRef.current[transcriptLinesRef.current.length - 1] = merged;
      setSubtitle(merged);
    } else {
      const line = `${speaker}: ${clean}`;
      transcriptLinesRef.current.push(line);
      lastSpeakerRef.current = speaker;
      setSubtitle(line);
    }
  };

  const startCall = async () => {
    setError(null);
    setConnecting(true);
    setSubtitle('Connecting to Alisha Nur...');
    setDuration(0);
    durationRef.current = 0;
    transcriptLinesRef.current = [];
    lastSpeakerRef.current = null;
    setShowMoreMenu(false);
    setShowLangMenu(false);

    try {
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = micStream;

      const player = new GaplessPcmPlayer(24000, 0, profile?.voiceSpeed || 0.94);
      player.setMuted(!speakerOn);
      await player.resume();
      playerRef.current = player;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({
        voice: profile?.voiceName || 'Leda',
        lang: callLang,
        mode: 'video',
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
      const source = inputCtx.createMediaStreamSource(micStream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (!micEnabledRef.current || ws.readyState !== WebSocket.OPEN) return;
        ws.send(JSON.stringify({ audio: float32ToPcm16Base64(e.inputBuffer.getChannelData(0), inputCtx.sampleRate) }));
      };

      source.connect(processor);
      processor.connect(inputCtx.destination);

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.status === 'connected') {
          setConnecting(false);
          setInCall(true);
          setSubtitle('Connected · আলিশা নূর শুনছে, মন খুলে কথা বলো।');
          setEmotion('happy');
          const cue =
            callLang === 'Bangla'
              ? `আসসালামু আলাইকুম আলিশা নূর! আমি রাফ-রাফিন, ভিডিও কলে এসেছি—মিষ্টি চিকন কণ্ঠে বাংলায় আমাকে স্বাগত জানাও আর আমার খোঁজখবর নাও।`
              : `Assalamu Alaikum Alisha Nur! I am Raf-Rafin Islam on video call, please greet me warmly and ask about my day in ${callLang}.`;
          ws.send(JSON.stringify({ text: cue }));
        }
        if (msg.error) {
          setError(msg.error);
          endCall(false);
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
        if (msg.outputTranscript) {
          updateSubtitleStream('Alisha Nur', msg.outputTranscript);
          setEmotion('warm');
        }
        if (msg.inputTranscript) {
          updateSubtitleStream('You', msg.inputTranscript);
          setEmotion('curious');
        }
      };

      ws.onerror = () => {
        setError('Live video call WebSocket disconnected.');
        endCall(false);
      };
    } catch (err) {
      setConnecting(false);
      setError(err instanceof Error ? err.message : 'Microphone permission is required for video calls.');
      endCall(false);
    }
  };

  const nudgeBangla = () => {
    setShowMoreMenu(false);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          text: 'এখন থেকে আমার সাথে সম্পূর্ণ বাংলায়, খুব কোমল, মধুর ও আন্তরিকভাবে কথা বলো।',
        })
      );
    }
  };

  const applyAvatarStyle = async (theme: string, outfit: string, bg: string) => {
    setAvatarTheme(theme);
    setAvatarOutfit(outfit);
    setAvatarBackground(bg);
    await updateProfileSection('avatar', {
      avatarTheme: theme,
      avatarOutfit: outfit,
      avatarBackground: bg,
    });
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && stageRef.current) {
        await stageRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside sandboxed iframes
    }
  };

  const formatDuration = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div className="max-w-[1160px] mx-auto px-3 sm:px-6 pb-8 pt-2 w-full">
      <div
        ref={stageRef}
        className="relative mx-auto max-w-[720px] rounded-[30px] overflow-hidden border border-violet-500/40 shadow-[0_24px_80px_rgba(88,28,135,0.45)] flex flex-col justify-between p-4 sm:p-5 space-y-4"
        style={{
          background:
            'radial-gradient(ellipse 85% 40% at 50% 100%, rgba(168, 85, 247, 0.28), transparent 72%), linear-gradient(180deg, #070312 0%, #090418 55%, #060210 100%)',
        }}
      >
        {/* Top Header Bar */}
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
                Your AI Companion ♡ · {callLang === 'Bangla' ? 'বাংলা' : callLang}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => {
                setShowLangMenu((v) => !v);
                setShowMoreMenu(false);
              }}
              title="Select language"
              className="p-2 rounded-xl text-violet-100 hover:bg-violet-500/20 transition-colors cursor-pointer"
            >
              <Signal className="w-4 h-4" />
            </button>

            <div className="px-3 py-1 rounded-full bg-[#190e38] border border-violet-400/35 text-xs font-mono tabular-nums text-violet-100">
              {formatDuration(duration)}
            </div>

            <button
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="p-2 rounded-xl text-violet-100 hover:bg-violet-500/20 transition-colors cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              onClick={() => {
                setShowMoreMenu((v) => !v);
                setShowLangMenu(false);
              }}
              title="Video options & customization"
              className="p-2 rounded-xl text-violet-100 hover:bg-violet-500/20 transition-colors cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Language Quick Menu */}
        {showLangMenu && (
          <div className="absolute top-16 right-4 w-56 rounded-2xl bg-[#130a2e]/95 border border-violet-400/40 p-2 space-y-1 z-30 shadow-2xl">
            <div className="px-2.5 py-1 text-[11px] font-semibold text-violet-300">Call Language</div>
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                disabled={inCall}
                onClick={() => {
                  setCallLang(opt.value);
                  updateProfileSection('companion', { preferredLanguage: opt.value });
                  setShowLangMenu(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-45 ${
                  callLang === opt.value
                    ? 'bg-violet-600/35 text-white border border-violet-400/40'
                    : 'text-slate-200 hover:bg-violet-500/20'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        {/* Main Rounded Video Feed Stage */}
        <div
          className="relative w-full aspect-[1120/918] rounded-2xl overflow-hidden border border-violet-400/45 bg-[#0a0518]"
          style={{
            boxShadow: isSpeaking
              ? `0 0 ${28 + Math.round(liveAmp * 26)}px rgba(168, 85, 247, 0.55)`
              : '0 0 26px rgba(139, 92, 246, 0.25)',
          }}
        >
          {visualMode === 'portrait' ? (
            <AlishaLiveCanvas
              amplitudeRef={amplitudeRef}
              isSpeaking={isSpeaking}
              emotion={alishaMood.angerLevel >= 25 ? alishaMood.mood : emotion}
              previewTalking={previewTalking}
            />
          ) : (
            <AvatarCanvas
              amplitudeRef={amplitudeRef}
              emotion={alishaMood.angerLevel >= 25 ? alishaMood.mood : emotion}
              avatarTheme={avatarTheme}
              avatarOutfit={avatarOutfit}
              avatarBackground={avatarBackground}
              isSpeaking={isSpeaking}
            />
          )}

          {/* Top-Left In-Frame Badge covering embedded mockup corner label cleanly */}
          <div className="absolute top-[1.8%] left-[1.4%] min-w-[172px] bg-[#120b24]/95 border border-violet-400/35 rounded-lg px-3 py-1.5 inline-flex items-center gap-2 shadow-lg">
            <Video className="w-3.5 h-3.5 text-violet-200 fill-violet-200/80 shrink-0" />
            <span className="text-xs font-semibold text-white whitespace-nowrap">Alisha Nur ♥</span>
          </div>

          {/* Top-Right "You" PiP Frame aligned over the video corner */}
          <div className="absolute top-[1.5%] right-[1.1%] w-[24.2%] h-[36.8%] rounded-xl overflow-hidden border border-violet-400/50 bg-[#070B1E] shadow-xl">
            <video
              ref={userVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${camEnabled ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
            />
            {!camEnabled && (
              <div
                className="absolute inset-0 flex flex-col items-center justify-center"
                style={{
                  background:
                    'radial-gradient(circle at 50% 42%, rgba(56, 189, 248, 0.22), rgba(7, 11, 30, 0.96) 72%)',
                }}
              >
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-indigo-500/20 border border-indigo-400/35 flex items-center justify-center">
                  <User className="w-6 h-6 sm:w-7 sm:h-7 text-sky-200" />
                </div>
              </div>
            )}
            <div className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 bg-black/75 border border-white/10 rounded-md px-2 py-0.5 text-[10px] font-medium text-white">
              {micEnabled ? (
                <Mic className="w-2.5 h-2.5 text-emerald-300" />
              ) : (
                <MicOff className="w-2.5 h-2.5 text-rose-300" />
              )}
              <span>You</span>
            </div>
          </div>

          {/* Bottom Subtitle Strip inside frame */}
          {(inCall || connecting || error) && (
            <div className="absolute bottom-2.5 inset-x-3 flex flex-col items-center gap-1.5 pointer-events-none">
              {error && (
                <div className="px-3 py-1.5 rounded-lg bg-rose-950/90 border border-rose-500/45 text-[11px] text-rose-200 text-center">
                  {error}
                </div>
              )}
              <div className="max-w-[92%] px-3.5 py-1.5 rounded-xl bg-black/70 border border-violet-400/30 text-xs text-slate-100 text-center line-clamp-2">
                {subtitle}
              </div>
            </div>
          )}
        </div>

        {/* 3D Avatar Customization Overlay Drawer */}
        {showCustomize && (
          <div className="absolute top-16 right-4 w-72 bg-[#120929]/95 border border-violet-400/45 rounded-2xl p-4 space-y-4 z-30 shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">3D Avatar Appearance</span>
              <button onClick={() => setShowCustomize(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-violet-200">Lighting Theme</label>
              <select
                value={avatarTheme}
                onChange={(e) => applyAvatarStyle(e.target.value, avatarOutfit, avatarBackground)}
                className="w-full bg-[#070312] border border-violet-400/30 rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                {AVATAR_THEMES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-violet-200">Attire</label>
              <select
                value={avatarOutfit}
                onChange={(e) => applyAvatarStyle(avatarTheme, e.target.value, avatarBackground)}
                className="w-full bg-[#070312] border border-violet-400/30 rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                {AVATAR_OUTFITS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-violet-200">Environment</label>
              <select
                value={avatarBackground}
                onChange={(e) => applyAvatarStyle(avatarTheme, avatarOutfit, e.target.value)}
                className="w-full bg-[#070312] border border-violet-400/30 rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                {AVATAR_BACKGROUNDS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Bottom 5-Button Control Bar */}
        <div className="relative z-20 pt-1 pb-1 flex items-center justify-around sm:justify-center sm:gap-9">
          {/* 1. Mute */}
          <button
            onClick={() => setMicEnabled((m) => !m)}
            className="flex flex-col items-center gap-1.5 group cursor-pointer"
          >
            <div
              className={`w-13 h-13 rounded-full flex items-center justify-center border transition-all ${
                micEnabled
                  ? 'bg-[#191233] border-violet-400/35 text-white group-hover:border-violet-300'
                  : 'bg-amber-500/25 border-amber-400 text-amber-200'
              }`}
            >
              {micEnabled ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
            </div>
            <span className="text-[11px] font-medium text-violet-100/85">
              {micEnabled ? 'Mute' : 'Unmute'}
            </span>
          </button>

          {/* 2. Start / Stop Video (User Camera 1 FPS) */}
          <button
            onClick={() => (camEnabled ? stopCamera() : startCamera())}
            className="flex flex-col items-center gap-1.5 group cursor-pointer"
          >
            <div
              className={`w-13 h-13 rounded-full flex items-center justify-center border transition-all ${
                camEnabled
                  ? 'bg-violet-600/35 border-violet-300 text-white shadow-[0_0_20px_rgba(168,85,247,0.45)]'
                  : 'bg-[#191233] border-violet-400/35 text-white group-hover:border-violet-300'
              }`}
            >
              {camEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
            </div>
            <span className="text-[11px] font-medium text-violet-100/85">
              {camEnabled ? 'Stop Video' : 'Start Video'}
            </span>
          </button>

          {/* 3. Center End Call / Start Call */}
          {!inCall && !connecting ? (
            <button
              onClick={startCall}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-14 h-14 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 flex items-center justify-center text-white shadow-[0_0_26px_rgba(192,38,211,0.65)] transition-transform group-hover:scale-105">
                <Phone className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-semibold text-white">Start Call</span>
            </button>
          ) : (
            <button
              onClick={() => endCall(true)}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-14 h-14 rounded-full bg-[#EF2345] hover:bg-[#fb3758] flex items-center justify-center text-white shadow-[0_0_26px_rgba(239,35,69,0.58)] transition-transform group-hover:scale-105">
                <PhoneOff className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-medium text-violet-100/90">End Call</span>
            </button>
          )}

          {/* 4. Speaker */}
          <button
            onClick={() => setSpeakerOn((s) => !s)}
            className="flex flex-col items-center gap-1.5 group cursor-pointer"
          >
            <div
              className={`w-13 h-13 rounded-full flex items-center justify-center border transition-all ${
                speakerOn
                  ? 'bg-[#191233] border-violet-400/35 text-white group-hover:border-violet-300'
                  : 'bg-[#130b26] border-violet-400/20 text-slate-400'
              }`}
            >
              {speakerOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </div>
            <span className="text-[11px] font-medium text-violet-100/85">Speaker</span>
          </button>

          {/* 5. More */}
          <button
            onClick={() => {
              setShowMoreMenu((v) => !v);
              setShowLangMenu(false);
            }}
            className="flex flex-col items-center gap-1.5 group cursor-pointer"
          >
            <div
              className={`w-13 h-13 rounded-full flex items-center justify-center border transition-all ${
                showMoreMenu
                  ? 'bg-violet-600/40 border-violet-300 text-white'
                  : 'bg-[#191233] border-violet-400/35 text-violet-100 group-hover:border-violet-300'
              }`}
            >
              <MoreHorizontal className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-medium text-violet-100/85">More</span>
          </button>

          {/* More Options Popover */}
          {showMoreMenu && (
            <div className="absolute right-2 bottom-20 w-64 rounded-2xl bg-[#130a2e]/95 border border-violet-400/40 shadow-2xl p-2 space-y-1 z-30">
              <button
                onClick={() => {
                  setVisualMode('portrait');
                  setPreviewTalking((p) => !p);
                  setShowMoreMenu(false);
                }}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-violet-500/20 text-xs font-medium text-violet-100 flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-violet-300" />
                <span>{previewTalking ? 'Stop Motion Preview' : 'Preview Lip-Sync & Motion'}</span>
              </button>
              <button
                onClick={() => {
                  setVisualMode((m) => (m === 'portrait' ? 'avatar3d' : 'portrait'));
                  setShowMoreMenu(false);
                }}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-violet-500/20 text-xs font-medium text-violet-100 flex items-center gap-2 cursor-pointer"
              >
                <Box className="w-3.5 h-3.5 text-violet-300" />
                <span>
                  {visualMode === 'portrait' ? 'Switch to 3D Avatar View' : 'Switch to Alisha Live Video'}
                </span>
              </button>
              <button
                onClick={nudgeBangla}
                disabled={!inCall}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-violet-500/20 disabled:opacity-45 text-xs font-medium text-violet-100 cursor-pointer"
              >
                বাংলায় কথা বলো (Speak Bangla)
              </button>
              <button
                onClick={() => {
                  setVisualMode('avatar3d');
                  setShowCustomize(true);
                  setShowMoreMenu(false);
                }}
                className="w-full text-left px-3 py-2 rounded-xl hover:bg-violet-500/20 text-xs font-medium text-violet-100 flex items-center gap-2 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-violet-300" />
                <span>Customize 3D Avatar</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
