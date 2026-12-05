/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Box,
  Brain,
  Crown,
  FolderKanban,
  Globe,
  Home,
  LogOut,
  Maximize2,
  Menu,
  MessageSquareHeart,
  Mic,
  Minimize2,
  RefreshCw,
  Search,
  Settings,
  Video,
  X,
} from 'lucide-react';
import { AlishaPortrait } from './components/AlishaPortrait';
import { AuthGate } from './components/AuthGate';
import { ChatWorkspace } from './components/ChatWorkspace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeDashboard } from './components/HomeDashboard';
import { KnowledgeCenter } from './components/KnowledgeCenter';
import { MemoryCenter } from './components/MemoryCenter';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ProjectsWorkspace } from './components/ProjectsWorkspace';
import { ResearchCenter } from './components/ResearchCenter';
import { SettingsView } from './components/SettingsView';
import { Studio3DView } from './components/Studio3DView';
import { VideoCallView } from './components/VideoCallView';
import { VoiceCallView } from './components/VoiceCallView';
import { NovaProvider, useNova } from './context/NovaContext';
import { AIRCRAFT_CATALOG, SCIENCE_SUBJECTS } from './data/knowledgeCatalog';
import { NavTab, NovaLanguage } from './types';

interface NavItem {
  id: NavTab;
  label: string;
  subtitle: string;
  icon: typeof Home;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', subtitle: 'Dashboard', icon: Home },
  { id: 'chat', label: 'AI Chat', subtitle: 'Talk with Alisha Nur', icon: MessageSquareHeart },
  { id: 'voice', label: 'Voice Call', subtitle: 'Call Alisha Nur', icon: Mic },
  { id: 'video', label: 'Video Call', subtitle: 'See Alisha Nur', icon: Video },
  { id: 'memory', label: 'Memory', subtitle: 'Your Memories', icon: Brain },
  { id: 'knowledge', label: 'Knowledge', subtitle: 'Learn & Explore', icon: BookOpen },
  { id: 'studio', label: '3D Studio', subtitle: 'Design & Create', icon: Box },
  { id: 'research', label: 'Research', subtitle: 'Search the Web', icon: Globe },
  { id: 'projects', label: 'Projects', subtitle: 'Your Works', icon: FolderKanban },
  { id: 'settings', label: 'Settings', subtitle: 'Customize AI', icon: Settings },
];

const LANG_OPTIONS: Array<{ value: NovaLanguage; short: string }> = [
  { value: 'Bangla', short: 'বাংলা' },
  { value: 'Banglish', short: 'Banglish' },
  { value: 'English', short: 'English' },
  { value: 'Russian', short: 'Рус' },
];

function NovaLogoMark() {
  return (
    <svg viewBox="0 0 40 40" className="w-9 h-9 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="novaGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="55%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#C084FC" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="10" fill="rgba(13, 21, 52, 0.9)" stroke="url(#novaGrad)" strokeWidth="1.5" />
      <path
        d="M12 29V11h3.4l9.2 12.1V11H28v18h-3.4l-9.2-12.1V29H12Z"
        fill="url(#novaGrad)"
      />
      <ellipse
        cx="20"
        cy="20"
        rx="14"
        ry="5.5"
        transform="rotate(-24 20 20)"
        fill="none"
        stroke="#38BDF8"
        strokeOpacity="0.65"
        strokeWidth="1.1"
      />
    </svg>
  );
}

function NovaShell() {
  const {
    user,
    authReady,
    profileReady,
    profile,
    activeTab,
    setActiveTab,
    memories,
    projects,
    alishaMood,
    updateProfileSection,
    setPendingChatPrompt,
    setPendingResearchQuery,
    setSelectedAircraftShortcut,
    signOut,
  } = useNova();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [studioPresetId, setStudioPresetId] = useState<'delta_fighter' | 'twin_jet' | null>(null);
  const [globalQuery, setGlobalQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifMessage, setNotifMessage] = useState('');
  const [notifLoading, setNotifLoading] = useState(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return { memories: [], projects: [], aircraft: [], science: [] };
    return {
      memories: memories
        .filter((m) => m.title.toLowerCase().includes(q) || m.content.toLowerCase().includes(q))
        .slice(0, 3),
      projects: projects
        .filter((p) => p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))
        .slice(0, 3),
      aircraft: AIRCRAFT_CATALOG.filter(
        (a) => a.name.toLowerCase().includes(q) || a.role.toLowerCase().includes(q)
      ).slice(0, 3),
      science: SCIENCE_SUBJECTS.filter((s) => s.toLowerCase().includes(q)).slice(0, 3),
    };
  }, [globalQuery, memories, projects]);

  if (!authReady || (user && !profileReady)) {
    return (
      <div className="min-h-screen bg-[#030614] text-slate-200 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <NovaLogoMark />
          <div className="text-sm text-slate-300">Initializing Alisha Nur workspace...</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const handleLaunchStudioPreset = (presetId: 'delta_fighter' | 'twin_jet') => {
    setStudioPresetId(presetId);
    setActiveTab('studio');
    setMobileMenuOpen(false);
  };

  const handleLanguageQuickSwitch = async (lang: NovaLanguage) => {
    await updateProfileSection('companion', { preferredLanguage: lang });
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside sandboxed iframes
    }
  };

  const fetchProactiveCheckIn = async (triggerType: 'morning' | 'project' | 'study' | 'evening' | 'miss_you' = 'morning') => {
    if (!profile) return;
    setNotifLoading(true);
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
          activeProjects: projects
            .filter((p) => p.status === 'active')
            .slice(0, 3)
            .map((p) => ({
              title: p.title,
              status: p.status,
              progress: p.progress,
              nextStep: p.nextStep,
            })),
          recentMemories: memories
            .filter((m) => m.approved)
            .slice(0, 4)
            .map((m) => ({
              category: m.category,
              title: m.title,
              content: m.content,
            })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        if (data.message) setNotifMessage(data.message);
      } else if (data.error) {
        setNotifMessage(data.error);
      }
    } catch {
      setNotifMessage('Could not reach Alisha Nur right now. Please try again shortly.');
    } finally {
      setNotifLoading(false);
    }
  };

  const handleOpenNotif = () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && !notifMessage) {
      fetchProactiveCheckIn('morning');
    }
  };

  const submitGlobalChat = () => {
    const q = globalQuery.trim();
    if (!q) return;
    setPendingChatPrompt(q);
    setGlobalQuery('');
    setSearchFocused(false);
    setActiveTab('chat');
  };

  const submitGlobalResearch = () => {
    const q = globalQuery.trim();
    if (!q) return;
    setPendingResearchQuery(q);
    setGlobalQuery('');
    setSearchFocused(false);
    setActiveTab('research');
  };

  const activeItem = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const isFullHeightWorkspace = activeTab === 'chat' || activeTab === 'studio' || activeTab === 'video';

  return (
    <div className="min-h-screen lg:h-screen text-slate-100 flex flex-col lg:flex-row overflow-x-hidden">
      {/* Desktop Left Holographic Sidebar Rail */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 p-3 pr-0">
        <div className="nova-panel rounded-2xl flex-1 flex flex-col overflow-hidden">
          <div className="px-4 py-4 flex items-center gap-3 border-b border-indigo-400/20">
            <AlishaPortrait className="w-10 h-10 rounded-full border-2 border-violet-400/70 shadow-[0_0_16px_rgba(168,85,247,0.45)]" />
            <div className="min-w-0">
              <div className="text-base font-bold text-white tracking-tight truncate">Alisha Nur</div>
              <div className="text-[11px] text-violet-200/80 truncate">Muslim AI Companion ♡</div>
            </div>
          </div>

          <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto p-2.5 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'nova-nav-active text-white'
                      : 'text-slate-300 hover:text-white hover:bg-indigo-500/10 border border-transparent'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-white/15 text-white'
                        : 'bg-indigo-500/15 border border-indigo-400/25 text-sky-300'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold leading-tight truncate">{item.label}</div>
                    <div className={`text-[11px] leading-tight truncate ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                      {item.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Bottom NOVA Companion Audio Card */}
          <div className="p-2.5 border-t border-indigo-400/20">
            <div className="nova-tile rounded-xl p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => handleSelectTab('voice')}
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                >
                  <AlishaPortrait className="w-8 h-8 rounded-full border border-violet-400/60" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-emerald-300 truncate">Alisha Nur Ready</div>
                    <div className="text-[11px] text-slate-300 truncate">
                      {profile?.preferredLanguage === 'Bangla' ? 'বাংলা · মিষ্টি ও কোমল কণ্ঠ' : `${profile?.preferredLanguage || 'Bangla'} · ${profile?.voiceName || 'Leda'}`}
                    </div>
                  </div>
                </button>
                <button
                  onClick={() => signOut()}
                  title="Sign out"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Subtle symmetric waveform bar preview */}
              <div className="flex items-center justify-between gap-0.5 h-4 px-1" aria-hidden="true">
                {[35, 65, 90, 50, 80, 100, 60, 85, 45, 70, 95, 55, 75, 40, 85, 60, 45].map((h, i) => (
                  <span
                    key={i}
                    className="w-1 rounded-full bg-gradient-to-t from-violet-500 to-cyan-400 opacity-75"
                    style={{ height: `${Math.max(25, h)}%` }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden h-14 px-4 bg-[#070B1D] border-b border-indigo-400/25 flex items-center justify-between shrink-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <AlishaPortrait className="w-8 h-8 rounded-full border border-violet-400/60" />
          <span className="text-sm font-bold text-white truncate">
            Alisha Nur · {activeItem.label}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton variant="compact" />
          <button
            onClick={() =>
              handleLanguageQuickSwitch(profile?.preferredLanguage === 'Bangla' ? 'Banglish' : 'Bangla')
            }
            className="px-2.5 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/35 text-xs font-medium text-sky-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {profile?.preferredLanguage === 'Bangla' ? 'বাংলা' : profile?.preferredLanguage || 'Banglish'}
          </button>
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="p-2 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Menu */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 top-14 z-40 bg-[#030614]/95 overflow-y-auto p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectTab(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-3 rounded-xl text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'nova-nav-active text-white' : 'nova-tile text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4 text-sky-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{item.label}</div>
                    <div className="text-[10px] text-slate-300/80 truncate">{item.subtitle}</div>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="pt-3 border-t border-indigo-400/20 flex items-center justify-between px-1">
            <div className="text-xs text-slate-300 truncate">
              {profile?.displayName || user.email}
            </div>
            <button
              onClick={() => signOut()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-xs text-white cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}

      {/* Right Main Column (Top Command Bar + Workspace Viewport) */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Desktop Top Utility Bar */}
        <header className="hidden lg:flex items-center justify-between gap-6 px-6 pt-3 pb-2 shrink-0 relative z-20">
          {/* Global Search Input */}
          <div className="relative w-full max-w-md">
            <div className="flex items-center gap-2.5 px-4 py-2 rounded-xl nova-panel-cyan">
              <Search className="w-4 h-4 text-sky-300 shrink-0" />
              <input
                type="text"
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitGlobalChat();
                  }
                }}
                placeholder="Search memories, projects, aircraft, or ask Alisha Nur..."
                className="w-full bg-transparent text-sm text-white placeholder-slate-400 outline-none"
              />
              {globalQuery && (
                <button
                  onClick={() => setGlobalQuery('')}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {searchFocused && globalQuery.trim().length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-2 nova-panel rounded-xl p-3 space-y-2 z-50">
                <button
                  onMouseDown={(e) => {
                    e.preventDefault();
                    submitGlobalChat();
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg bg-violet-600/20 hover:bg-violet-600/35 border border-violet-400/30 text-xs text-white flex items-center justify-between cursor-pointer"
                >
                  <span>Ask Alisha Nur: &ldquo;{globalQuery.trim()}&rdquo;</span>
                  <span className="text-sky-300">AI Chat</span>
                </button>
                <button
                  onMouseDown={(e) => {
                    e.preventDefault();
                    submitGlobalResearch();
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg bg-sky-600/15 hover:bg-sky-600/30 border border-sky-400/25 text-xs text-white flex items-center justify-between cursor-pointer"
                >
                  <span>Web Research: &ldquo;{globalQuery.trim()}&rdquo;</span>
                  <span className="text-sky-300">Research</span>
                </button>

                {searchResults.aircraft.map((a) => (
                  <button
                    key={a.id}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setSelectedAircraftShortcut(a.id);
                      setGlobalQuery('');
                      setActiveTab('knowledge');
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-white/5 text-xs text-slate-200 flex items-center justify-between cursor-pointer"
                  >
                    <span>{a.name}</span>
                    <span className="text-slate-400">Aviation</span>
                  </button>
                ))}
                {searchResults.projects.map((p) => (
                  <button
                    key={p.id}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setGlobalQuery('');
                      setActiveTab('projects');
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-white/5 text-xs text-slate-200 flex items-center justify-between cursor-pointer"
                  >
                    <span>{p.title}</span>
                    <span className="text-slate-400">Project · {p.progress}%</span>
                  </button>
                ))}
                {searchResults.memories.map((m) => (
                  <button
                    key={m.id}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setGlobalQuery('');
                      setActiveTab('memory');
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-white/5 text-xs text-slate-200 flex items-center justify-between cursor-pointer"
                  >
                    <span>{m.title}</span>
                    <span className="text-slate-400">Memory</span>
                  </button>
                ))}
                {searchResults.science.map((s) => (
                  <button
                    key={s}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setGlobalQuery('');
                      setActiveTab('knowledge');
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-white/5 text-xs text-slate-200 flex items-center justify-between cursor-pointer"
                  >
                    <span>{s}</span>
                    <span className="text-slate-400">Science</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Controls: Language Quick Switch, Profile, Proactive Check-In Bell, Fullscreen */}
          <div className="flex items-center gap-3 shrink-0">
            <div
              role="group"
              aria-label="Preferred AI Language"
              className="flex items-center gap-1 p-1 rounded-xl nova-panel"
            >
              {LANG_OPTIONS.map((opt) => {
                const active = profile?.preferredLanguage === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => handleLanguageQuickSwitch(opt.value)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.short}
                  </button>
                );
              })}
            </div>

            <PWAInstallButton variant="compact" />

            <button
              onClick={() => handleSelectTab('settings')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl nova-panel hover:border-cyan-400/50 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5 text-amber-300" />
              <span className="max-w-[140px] truncate">{profile?.displayName || 'Raf-Rafin Islam'}</span>
            </button>

            <div className="relative">
              <button
                onClick={handleOpenNotif}
                title="Alisha Nur Proactive Check-in"
                className="p-2.5 rounded-xl nova-panel hover:border-cyan-400/50 text-slate-200 hover:text-white cursor-pointer"
              >
                <Bell className="w-4 h-4 text-sky-300" />
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 nova-panel rounded-2xl p-4 space-y-3 z-50">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">Alisha Nur Check-In</span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => fetchProactiveCheckIn('miss_you')}
                        disabled={notifLoading}
                        title="Refresh check-in"
                        className="p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${notifLoading ? 'animate-spin' : ''}`} />
                      </button>
                      <button
                        onClick={() => setNotifOpen(false)}
                        className="p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {notifLoading
                      ? 'Preparing message...'
                      : notifMessage || 'Tap refresh for a personalized Alisha Nur check-in.'}
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-indigo-400/20">
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        handleSelectTab('chat');
                      }}
                      className="text-xs text-sky-300 hover:text-sky-200 font-medium cursor-pointer"
                    >
                      Reply in AI Chat
                    </button>
                    <button
                      onClick={() => {
                        setNotifOpen(false);
                        handleSelectTab('settings');
                      }}
                      className="text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Schedule settings
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="p-2.5 rounded-xl nova-panel hover:border-cyan-400/50 text-slate-200 hover:text-white cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4 text-sky-300" /> : <Maximize2 className="w-4 h-4 text-sky-300" />}
            </button>
          </div>
        </header>

        {/* Main Workspace Container */}
        <main
          className={`flex-1 min-w-0 min-h-0 ${
            isFullHeightWorkspace ? 'lg:overflow-hidden flex flex-col' : 'lg:overflow-y-auto'
          }`}
        >
          {activeTab === 'home' && <HomeDashboard />}
          {activeTab === 'chat' && <ChatWorkspace />}
          {activeTab === 'voice' && <VoiceCallView />}
          {activeTab === 'video' && <VideoCallView />}
          {activeTab === 'memory' && <MemoryCenter />}
          {activeTab === 'knowledge' && (
            <KnowledgeCenter onLaunchStudioPreset={handleLaunchStudioPreset} />
          )}
          {activeTab === 'studio' && <Studio3DView initialPresetId={studioPresetId} />}
          {activeTab === 'research' && <ResearchCenter />}
          {activeTab === 'projects' && <ProjectsWorkspace />}
          {activeTab === 'settings' && <SettingsView />}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NovaProvider>
        <NovaShell />
        <OfflineIndicator />
      </NovaProvider>
    </ErrorBoundary>
  );
}
