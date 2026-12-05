import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Box,
  Brain,
  CheckCircle2,
  FolderKanban,
  Globe,
  MessageSquareHeart,
  Mic,
  Plane,
  Play,
  Plus,
  RefreshCw,
  Video,
  Volume2,
  Zap,
} from 'lucide-react';
import { useNova } from '../context/NovaContext';
import { playSweetWavBase64 } from '../lib/audioUtils';
import { MEMORY_CATEGORIES } from '../types';
import { AlishaPortrait } from './AlishaPortrait';

function getPrayerCareTip(): string {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 6) return 'ফজরের ওয়াক্ত — নামাজ পড়ে দিন শুরু করো ইনশাআল্লাহ ♡';
  if (hour >= 12 && hour < 15) return 'যোহরের সময় — নামাজ ও দুপুরের খাবার ঠিকমতো করেছো তো?';
  if (hour >= 15 && hour < 18) return 'আসরের সময় — একটু বিরতি নিয়ে আসরের নামাজ আদায় করো রাফিন';
  if (hour >= 18 && hour < 20) return 'মাগরিবের ওয়াক্ত — আসসালামু আলাইকুম, সন্ধ্যা ভালো কাটুক';
  if (hour >= 20 || hour < 4) return 'ইশার ওয়াক্ত — নামাজ শেষ করে সময়মতো বিশ্রাম নিও ইনশাআল্লাহ';
  return 'সকাল সুন্দর কাটুক — নাশতা আর কাজের ফাঁকে নিজের খেয়াল রেখো';
}

const FEATURED_AIRCRAFT = [
  { id: 'f-22', label: 'F-22', origin: 'US' },
  { id: 'f-35', label: 'F-35', origin: 'US' },
  { id: 'su-30', label: 'Su-30', origin: 'RU' },
  { id: 'rafale', label: 'Rafale', origin: 'FR' },
  { id: 'mig-29', label: 'MiG-29', origin: 'RU' },
];

function RingGauge({
  percent,
  label,
  strokeStart,
  strokeEnd,
  gradId,
}: {
  percent: number;
  label: string;
  strokeStart: string;
  strokeEnd: string;
  gradId: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = 30;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative w-20 h-20 flex items-center justify-center">
        <svg className="w-20 h-20 -rotate-90" viewBox="0 0 76 76" aria-hidden="true">
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={strokeStart} />
              <stop offset="100%" stopColor={strokeEnd} />
            </linearGradient>
          </defs>
          <circle
            cx="38"
            cy="38"
            r={r}
            fill="none"
            stroke="rgba(148, 163, 184, 0.16)"
            strokeWidth="6"
          />
          <circle
            cx="38"
            cy="38"
            r={r}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
          />
        </svg>
        <span className="absolute text-sm font-bold font-mono tabular-nums text-white">
          {clamped}%
        </span>
      </div>
      <span className="text-xs text-slate-300 font-medium">{label}</span>
    </div>
  );
}

export function HomeDashboard() {
  const {
    profile,
    memories,
    projects,
    studioModels,
    learningProgress,
    alishaMood,
    setActiveTab,
    createProject,
    setSelectedAircraftShortcut,
  } = useNova();

  const [proactiveMsg, setProactiveMsg] = useState<string>('');
  const [loadingCheckIn, setLoadingCheckIn] = useState(false);
  const [speakingGreeting, setSpeakingGreeting] = useState(false);
  const [creatingStarter, setCreatingStarter] = useState<string | null>(null);

  const activeProjects = projects.filter((p) => p.status === 'active');
  const approvedMemories = memories.filter((m) => m.approved);
  const categoriesCovered = new Set(approvedMemories.map((m) => m.category)).size;
  const memoryCoveragePct = Math.round((categoriesCovered / MEMORY_CATEGORIES.length) * 100);

  const avgStudyPct =
    learningProgress.length > 0
      ? Math.round(
          learningProgress.reduce((acc, item) => acc + (item.quizScore || 0), 0) /
            learningProgress.length
        )
      : 0;

  const avgProjectPct =
    projects.length > 0
      ? Math.round(projects.reduce((acc, p) => acc + p.progress, 0) / projects.length)
      : 0;

  const generateCheckIn = async (
    triggerType: 'morning' | 'project' | 'study' | 'evening' | 'miss_you',
    forceRefresh = false
  ) => {
    if (!profile) return;
    const cacheKey = `alisha_v2_greeting_${profile.uid}_${profile.preferredLanguage}`;
    if (!forceRefresh) {
      try {
        const cached = sessionStorage.getItem(cacheKey);
        if (cached) {
          setProactiveMsg(cached);
          return;
        }
      } catch {
        // Ignore sessionStorage errors
      }
    }
    setLoadingCheckIn(true);
    try {
      const res = await fetch('/api/proactive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName: profile.displayName || 'Raf-Rafin Islam',
          language: profile.preferredLanguage,
          companionTone: profile.companionTone,
          triggerType,
          alishaMood: alishaMood.mood,
          angerLevel: alishaMood.angerLevel,
          activeProjects: activeProjects.slice(0, 4).map((p) => ({
            title: p.title,
            status: p.status,
            progress: p.progress,
            nextStep: p.nextStep,
          })),
          recentMemories: approvedMemories.slice(0, 5).map((m) => ({
            category: m.category,
            title: m.title,
            content: m.content,
          })),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.message) {
          setProactiveMsg(data.message);
          try {
            sessionStorage.setItem(cacheKey, data.message);
          } catch {
            // Ignore sessionStorage errors
          }
        }
      }
    } catch {
      // Keep quiet localized fallback
    } finally {
      setLoadingCheckIn(false);
    }
  };

  useEffect(() => {
    if (profile?.proactiveEnabled) {
      const hour = new Date().getHours();
      const trigger = alishaMood.angerLevel >= 25 ? 'miss_you' : hour < 12 ? 'morning' : hour < 18 ? 'project' : 'evening';
      generateCheckIn(trigger, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.uid, profile?.preferredLanguage]);

  const resolvedName = profile?.displayName || 'Raf-Rafin Islam';
  const fallbackGreeting =
    profile?.preferredLanguage === 'Russian'
      ? `Ассаляму алейкум, ${resolvedName}! Я Алиша Нур — как прошёл твой день?`
      : `আসসালামু আলাইকুম ${resolvedName}, আমি আলিশা নূর! আলহামদুলিল্লাহ, আজ তোমার দিনটা কেমন যাচ্ছে? খাওয়াদাওয়া ও নামাজ ঠিকমতো হয়েছে তো?`;

  const displayGreeting = proactiveMsg || fallbackGreeting;

  const speakGreeting = async () => {
    if (speakingGreeting) return;
    setSpeakingGreeting(true);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: displayGreeting,
          voiceName: profile?.voiceName || 'Leda',
          language: profile?.preferredLanguage || 'Bangla',
          emotion: alishaMood.mood,
        }),
      });
      const data = await res.json();
      if (res.ok && data.audioBase64) {
        await playSweetWavBase64(data.audioBase64, {
          speed: profile?.voiceSpeed || 0.94,
          onEnded: () => setSpeakingGreeting(false),
          onError: () => setSpeakingGreeting(false),
        });
      } else {
        setSpeakingGreeting(false);
      }
    } catch {
      setSpeakingGreeting(false);
    }
  };

  const handleQuickCreateStarter = async (
    title: string,
    category: 'Engineering' | 'Study',
    nextStep: string
  ) => {
    setCreatingStarter(title);
    try {
      await createProject({
        title,
        description: `Created from NOVA AI Dashboard`,
        category,
        status: 'active',
        progress: 15,
        nextStep,
        tasks: [
          { id: `t_${Date.now()}_1`, title: nextStep, done: false },
          { id: `t_${Date.now()}_2`, title: 'Review milestones with NOVA', done: false },
        ],
      });
    } finally {
      setCreatingStarter(null);
    }
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-8 pt-2 space-y-4">
      {/* Row 1: Hero Holographic Globe + Memory/Learning Metrics + Quick Access */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Hero Card */}
        <div className="lg:col-span-8 relative rounded-2xl overflow-hidden nova-panel-cyan min-h-[265px] flex flex-col justify-between p-6">
          <img
            src="/src/assets/images/nova_hologram_globe_hero_1796479995607.jpg"
            alt="NOVA holographic orbital globe"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#040818]/75 via-[#040818]/35 to-[#040818]/90" />

          <div className="relative z-10 text-center space-y-1.5 pt-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white [text-wrap:balance]">
              আসসালামু আলাইকুম, <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-sky-300 bg-clip-text text-transparent">{resolvedName}</span>
            </h1>
            <p className="text-xs sm:text-sm text-sky-100/90">
              {getPrayerCareTip()}
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-end justify-between gap-4 pt-6">
            <div className="max-w-md rounded-xl bg-[#070C20]/85 border border-violet-400/40 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-semibold text-violet-200">আলিশা নূর · মুসলিম কম্প্যানিয়ন ♡</span>
                <span className={alishaMood.angerLevel >= 25 ? 'text-amber-300 font-semibold' : 'text-sky-300'}>
                  {alishaMood.angerLevel >= 25 ? `অভিমানী (${alishaMood.angerLevel}%)` : 'খুশি ও আন্তরিক'}
                </span>
              </div>
              <div className="flex items-start gap-3">
                <AlishaPortrait className="w-10 h-10 rounded-full border border-violet-400/70" />
                <p className="text-xs sm:text-sm italic text-slate-100 leading-relaxed">
                  &ldquo;{displayGreeting}&rdquo;
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('chat')}
                  className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Talk with Alisha Nur
                </button>
                <button
                  onClick={speakGreeting}
                  disabled={speakingGreeting}
                  title="Listen to Alisha Nur speak"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs text-sky-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{speakingGreeting ? 'Speaking...' : 'Listen'}</span>
                </button>
                <button
                  onClick={() => generateCheckIn('morning', true)}
                  disabled={loadingCheckIn}
                  title="Refresh greeting"
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingCheckIn ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Stack: Memory Status + Learning Progress + Quick Access */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => setActiveTab('memory')}
              className="text-left nova-panel hover:border-violet-400/60 rounded-2xl p-4 flex flex-col justify-between space-y-3 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-violet-500/20 border border-violet-400/35 flex items-center justify-center shrink-0">
                  <Brain className="w-5 h-5 text-violet-300" />
                </div>
                <div className="text-xs font-semibold text-white leading-tight">Memory Status</div>
              </div>
              <div>
                <div className="text-2xl font-bold font-mono tabular-nums text-white">
                  {approvedMemories.length}
                </div>
                <div className="text-[11px] text-slate-400">
                  {categoriesCovered}/14 Categories Stored
                </div>
              </div>
              <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-400 rounded-full"
                  style={{ width: `${Math.max(8, memoryCoveragePct)}%` }}
                />
              </div>
            </button>

            <button
              onClick={() => setActiveTab('knowledge')}
              className="text-left nova-panel-cyan hover:border-cyan-400/60 rounded-2xl p-4 flex flex-col justify-between space-y-3 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 border border-sky-400/35 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5 text-sky-300" />
                </div>
                <div className="text-xs font-semibold text-white leading-tight">Learning Progress</div>
              </div>
              <div>
                <div className="text-2xl font-bold font-mono tabular-nums text-white">
                  {avgStudyPct}%
                </div>
                <div className="text-[11px] text-amber-300">
                  {learningProgress.length} topics tracked
                </div>
              </div>
              <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-blue-600 rounded-full"
                  style={{ width: `${Math.max(8, avgStudyPct)}%` }}
                />
              </div>
            </button>
          </div>

          <div className="nova-panel rounded-2xl p-4 flex-1 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Zap className="w-4 h-4 text-amber-300" />
                <span>Quick Access</span>
              </div>
              <span className="text-[11px] text-slate-400">Instant launch</span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {[
                { tab: 'chat' as const, label: 'Chat', icon: MessageSquareHeart, color: 'text-sky-300' },
                { tab: 'voice' as const, label: 'Call', icon: Mic, color: 'text-indigo-300' },
                { tab: 'video' as const, label: 'Video', icon: Video, color: 'text-violet-300' },
                { tab: 'studio' as const, label: '3D Studio', icon: Box, color: 'text-cyan-300' },
                { tab: 'research' as const, label: 'Research', icon: Globe, color: 'text-blue-300' },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.tab}
                    onClick={() => setActiveTab(item.tab)}
                    className="nova-tile rounded-xl py-2.5 px-1 flex flex-col items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Icon className={`w-5 h-5 ${item.color}`} />
                    <span className="text-[11px] font-medium text-slate-200 whitespace-nowrap">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Row 2: Core Features + Your Projects */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 nova-panel rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Core Features</h2>
            <button
              onClick={() => setActiveTab('knowledge')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/35 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              {
                tab: 'chat' as const,
                title: 'AI Chat',
                sub: 'Ask Anything',
                icon: MessageSquareHeart,
                tint: 'from-sky-500/25 to-blue-600/20 border-sky-400/35 text-sky-300',
              },
              {
                tab: 'voice' as const,
                title: 'Voice Call',
                sub: 'Talk Freely',
                icon: Mic,
                tint: 'from-indigo-500/25 to-violet-600/20 border-indigo-400/35 text-indigo-300',
              },
              {
                tab: 'video' as const,
                title: 'Video Call',
                sub: 'See Alisha Nur',
                icon: Video,
                tint: 'from-violet-500/30 to-fuchsia-600/20 border-violet-400/45 text-violet-300',
              },
              {
                tab: 'studio' as const,
                title: '3D Studio',
                sub: 'Design & Build',
                icon: Box,
                tint: 'from-cyan-500/25 to-blue-600/20 border-cyan-400/35 text-cyan-300',
              },
              {
                tab: 'knowledge' as const,
                title: 'Knowledge',
                sub: 'Learn More',
                icon: BookOpen,
                tint: 'from-blue-500/25 to-indigo-600/20 border-blue-400/35 text-blue-300',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.tab}
                  onClick={() => setActiveTab(card.tab)}
                  className="nova-tile rounded-xl p-4 flex flex-col items-center justify-center text-center gap-2.5 cursor-pointer"
                >
                  <div
                    className={`w-11 h-11 rounded-xl bg-gradient-to-br border flex items-center justify-center ${card.tint}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white whitespace-nowrap">{card.title}</div>
                    <div className="text-[11px] text-slate-400 whitespace-nowrap">{card.sub}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 nova-panel-cyan rounded-2xl p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-sky-300" />
              <h2 className="text-base font-bold text-white">Your Projects</h2>
            </div>
            <button
              onClick={() => setActiveTab('projects')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/35 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {projects.length === 0 ? (
            <div className="space-y-2">
              <div className="text-xs text-slate-300">
                Quick-start a project for Alisha Nur to track across sessions:
              </div>
              <div className="space-y-2">
                {[
                  {
                    title: 'Fighter Jet Design',
                    cat: 'Engineering' as const,
                    next: 'Inspect delta wing aerodynamics in 3D Studio',
                    img: '/src/assets/images/studio_fighter_hologram_1796479996685.jpg',
                  },
                  {
                    title: 'Turbine Propulsion Study',
                    cat: 'Engineering' as const,
                    next: 'Build cutaway axial compressor assembly',
                    img: '/src/assets/images/aviation_hangar_hero_1796478990078.jpg',
                  },
                  {
                    title: 'Study Plan 2026',
                    cat: 'Study' as const,
                    next: 'Complete first Physics & AI quiz',
                    img: '/src/assets/images/science_observatory_hero_1796478990078.jpg',
                  },
                ].map((starter) => (
                  <button
                    key={starter.title}
                    disabled={creatingStarter !== null}
                    onClick={() => handleQuickCreateStarter(starter.title, starter.cat, starter.next)}
                    className="w-full nova-tile rounded-xl p-2 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={starter.img}
                        alt={starter.title}
                        referrerPolicy="no-referrer"
                        className="w-12 h-9 rounded-lg object-cover border border-white/15 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{starter.title}</div>
                        <div className="text-[11px] text-slate-400 truncate">{starter.next}</div>
                      </div>
                    </div>
                    <span className="w-7 h-7 rounded-full bg-violet-600/80 flex items-center justify-center text-white shrink-0">
                      <Plus className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {projects.slice(0, 3).map((proj, idx) => {
                const thumb =
                  idx === 0
                    ? '/src/assets/images/studio_fighter_hologram_1796479996685.jpg'
                    : idx === 1
                    ? '/src/assets/images/aviation_hangar_hero_1796478990078.jpg'
                    : '/src/assets/images/science_observatory_hero_1796478990078.jpg';
                return (
                  <button
                    key={proj.id}
                    onClick={() => setActiveTab('projects')}
                    className="w-full nova-tile rounded-xl p-2 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={thumb}
                        alt={proj.title}
                        referrerPolicy="no-referrer"
                        className="w-12 h-9 rounded-lg object-cover border border-white/15 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{proj.title}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {proj.category} · {proj.progress}% complete
                        </div>
                      </div>
                    </div>
                    <span className="w-7 h-7 rounded-full bg-violet-600/80 flex items-center justify-center text-white shrink-0">
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Row 3: 3D Design Studio + Military Aviation Center + Workspace Mastery */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* 3D Design Studio */}
        <div className="lg:col-span-4 nova-panel-cyan rounded-2xl p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Box className="w-4 h-4 text-sky-300" />
              <h2 className="text-sm font-bold text-white">3D Design Studio</h2>
            </div>
            <button
              onClick={() => setActiveTab('studio')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Studio</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-12 gap-3 items-center flex-1">
            <button
              onClick={() => setActiveTab('studio')}
              className="col-span-7 relative h-36 rounded-xl overflow-hidden border border-cyan-400/30 cursor-pointer group"
            >
              <img
                src="/src/assets/images/studio_fighter_hologram_1796479996685.jpg"
                alt="3D Fighter Airframe Hologram"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute bottom-1.5 left-2 text-[10px] font-mono text-cyan-200 bg-[#040818]/80 px-1.5 py-0.5 rounded">
                {studioModels.length} Saved Models
              </div>
            </button>

            <div className="col-span-5 space-y-2">
              {['Templates', 'Customize', 'Export', 'Visualize'].map((item) => (
                <button
                  key={item}
                  onClick={() => setActiveTab('studio')}
                  className="w-full flex items-center gap-2 text-xs text-slate-200 hover:text-white cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{item}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Military Aviation Center */}
        <div className="lg:col-span-4 nova-panel rounded-2xl p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Plane className="w-4 h-4 text-sky-300" />
              <h2 className="text-sm font-bold text-white">Military Aviation Center</h2>
            </div>
            <button
              onClick={() => setActiveTab('knowledge')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Explore</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-12 gap-3 items-center flex-1">
            <button
              onClick={() => setActiveTab('knowledge')}
              className="col-span-7 relative h-36 rounded-xl overflow-hidden border border-sky-400/30 cursor-pointer group"
            >
              <img
                src="/src/assets/images/aviation_wireframe_blueprint_1796479996487.jpg"
                alt="Supersonic Fighter CAD Wireframe"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </button>

            <div className="col-span-5 space-y-1.5">
              {FEATURED_AIRCRAFT.map((ac) => (
                <button
                  key={ac.id}
                  onClick={() => {
                    setSelectedAircraftShortcut(ac.id);
                    setActiveTab('knowledge');
                  }}
                  className="w-full flex items-center justify-between px-2 py-1 rounded-lg hover:bg-white/10 text-xs text-slate-200 cursor-pointer"
                >
                  <span className="font-medium text-white">{ac.label}</span>
                  <span className="text-[10px] font-mono text-sky-300">{ac.origin}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Real Workspace Mastery Gauges (No fake CPU/RAM telemetry) */}
        <div className="lg:col-span-4 nova-panel-cyan rounded-2xl p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-sky-300" />
              <h2 className="text-sm font-bold text-white">Workspace Overview</h2>
            </div>
            <button
              onClick={() => setActiveTab('settings')}
              className="text-xs font-medium text-emerald-300 hover:text-emerald-200 cursor-pointer"
            >
              All Connected
            </button>
          </div>

          <div className="flex items-center justify-around py-1">
            <RingGauge
              percent={memoryCoveragePct}
              label="Memory"
              strokeStart="#38BDF8"
              strokeEnd="#2563EB"
              gradId="ringMem"
            />
            <RingGauge
              percent={avgProjectPct}
              label="Projects"
              strokeStart="#A855F7"
              strokeEnd="#6366F1"
              gradId="ringProj"
            />
            <RingGauge
              percent={avgStudyPct}
              label="Study"
              strokeStart="#2DD4BF"
              strokeEnd="#38BDF8"
              gradId="ringStudy"
            />
          </div>

          <div className="pt-2 border-t border-indigo-400/20 flex items-center justify-between text-xs text-slate-300">
            <span>
              Language: <strong className="text-sky-300">{profile?.preferredLanguage || 'Banglish'}</strong>
            </span>
            <span className="font-mono tabular-nums text-slate-400">
              {approvedMemories.length}m · {projects.length}p · {studioModels.length}d
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
