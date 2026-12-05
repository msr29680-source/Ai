import { useEffect, useRef, useState } from 'react';
import { Check, LogOut, ShieldCheck, Smartphone, Trash2, Volume2 } from 'lucide-react';
import { useNova } from '../context/NovaContext';
import { playSweetWavBase64, SweetWavController } from '../lib/audioUtils';
import { CompanionTone, NovaLanguage } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

export function SettingsView() {
  const { profile, updateProfileSection, signOut, deleteAllUserData } = useNova();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [preferredLanguage, setPreferredLanguage] = useState<NovaLanguage>(
    profile?.preferredLanguage || 'Bangla'
  );
  const [companionTone, setCompanionTone] = useState<CompanionTone>(
    profile?.companionTone || 'affectionate'
  );
  const [voiceName, setVoiceName] = useState(profile?.voiceName || 'Leda');
  const [voiceSpeed, setVoiceSpeed] = useState(profile?.voiceSpeed || 0.94);
  const [testingVoice, setTestingVoice] = useState(false);
  const testCtrlRef = useRef<SweetWavController | null>(null);

  const [proactiveEnabled, setProactiveEnabled] = useState(profile?.proactiveEnabled ?? true);
  const [proactiveMorning, setProactiveMorning] = useState(profile?.proactiveMorning ?? true);
  const [proactiveEvening, setProactiveEvening] = useState(profile?.proactiveEvening ?? true);
  const [proactiveProjects, setProactiveProjects] = useState(profile?.proactiveProjects ?? true);
  const [proactiveStudy, setProactiveStudy] = useState(profile?.proactiveStudy ?? true);

  const [savedFlag, setSavedFlag] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName);
    setPreferredLanguage(profile.preferredLanguage);
    setCompanionTone(profile.companionTone);
    setVoiceName(profile.voiceName);
    setVoiceSpeed(profile.voiceSpeed);
    setProactiveEnabled(profile.proactiveEnabled);
    setProactiveMorning(profile.proactiveMorning);
    setProactiveEvening(profile.proactiveEvening);
    setProactiveProjects(profile.proactiveProjects);
    setProactiveStudy(profile.proactiveStudy);
  }, [profile]);

  const saveCompanion = async () => {
    await updateProfileSection('companion', {
      displayName: displayName.trim() || 'Raf-Rafin Islam',
      preferredLanguage,
      companionTone,
      voiceName,
      voiceSpeed,
    });
    setSavedFlag('companion');
    window.setTimeout(() => setSavedFlag(null), 2500);
  };

  const saveProactive = async () => {
    await updateProfileSection('proactive', {
      proactiveEnabled,
      proactiveMorning,
      proactiveEvening,
      proactiveProjects,
      proactiveStudy,
    });
    setSavedFlag('proactive');
    window.setTimeout(() => setSavedFlag(null), 2500);
  };

  const handleDeleteAll = async () => {
    setDeleting(true);
    try {
      await deleteAllUserData();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pb-8 pt-2 space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-white">Alisha Nur Settings &amp; Privacy</h1>
        <p className="text-sm text-slate-400 mt-1">
          Configure Alisha Nur&apos;s personality, languages, natural female voice, proactive check-ins, and your data controls.
        </p>
      </div>

      {/* Companion & Voice Preferences */}
      <section className="nova-panel-cyan rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Companion Identity &amp; Voice</h2>
          {savedFlag === 'companion' && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
              <Check className="w-3.5 h-3.5" />
              <span>Saved</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Your Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Preferred Language</label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as NovaLanguage)}
              className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
            >
              <option value="Banglish">Banglish (Mixed Bangla + English)</option>
              <option value="Bangla">Bangla (বাংলা)</option>
              <option value="English">English</option>
              <option value="Russian">Russian (Русский)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Conversational Tone</label>
            <select
              value={companionTone}
              onChange={(e) => setCompanionTone(e.target.value as CompanionTone)}
              className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
            >
              <option value="warm">Warm &amp; Caring</option>
              <option value="playful">Playful &amp; Curious</option>
              <option value="professional">Engineering &amp; Scientific</option>
              <option value="affectionate">Sweet &amp; Affectionate (Respectful Fictional)</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs text-slate-400">Female Voice Persona</label>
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
                className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200 cursor-pointer disabled:opacity-50"
              >
                <Volume2 className="w-3 h-3" />
                <span>{testingVoice ? 'Playing...' : 'Test Voice (শুনুন)'}</span>
              </button>
            </div>
            <select
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value)}
              className="w-full bg-[#060913] border border-white/10 rounded-lg px-3 py-2 text-sm text-white"
            >
              <option value="Leda">Leda (Youthful, Soft &amp; Sweet · মিষ্টি ও কোমল)</option>
              <option value="Aoede">Aoede (Melodious &amp; Cheerful · সুরেলা)</option>
              <option value="Kore">Kore (Warm &amp; Clear · মমতাময়ী)</option>
              <option value="Zephyr">Zephyr (Light &amp; Breezy · হালকা)</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Voice Speed</span>
            <span className="font-mono tabular-nums">{voiceSpeed.toFixed(2)}x</span>
          </div>
          <input
            type="range"
            min="0.75"
            max="1.25"
            step="0.02"
            value={voiceSpeed}
            onChange={(e) => setVoiceSpeed(Number(e.target.value))}
            className="w-full accent-violet-500"
          />
        </div>

        <button
          onClick={saveCompanion}
          className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
        >
          Save Companion Preferences
        </button>
      </section>

      {/* Proactive Conversation Scheduler */}
      <section className="nova-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Proactive Conversation Scheduler</h2>
          {savedFlag === 'proactive' && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
              <Check className="w-3.5 h-3.5" />
              <span>Saved</span>
            </span>
          )}
        </div>

        <div className="space-y-3 text-sm text-slate-200">
          {[
            { label: 'Enable proactive Alisha Nur check-ins', value: proactiveEnabled, set: setProactiveEnabled },
            { label: 'Morning greetings & daily plan check-ins', value: proactiveMorning, set: setProactiveMorning },
            { label: 'Reminders about unfinished projects', value: proactiveProjects, set: setProactiveProjects },
            { label: 'Science & aviation learning topic suggestions', value: proactiveStudy, set: setProactiveStudy },
            { label: 'Evening reflection check-in', value: proactiveEvening, set: setProactiveEvening },
          ].map((item) => (
            <label key={item.label} className="flex items-center justify-between gap-4 cursor-pointer">
              <span className="text-xs sm:text-sm text-slate-300">{item.label}</span>
              <input
                type="checkbox"
                checked={item.value}
                onChange={(e) => item.set(e.target.checked)}
                className="w-4 h-4 accent-violet-500"
              />
            </label>
          ))}
        </div>

        <button
          onClick={saveProactive}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
        >
          Save Scheduler Settings
        </button>
      </section>

      {/* Mobile App & Android APK Guide */}
      <section className="nova-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-white">
          <Smartphone className="w-5 h-5 text-violet-400" />
          <h2 className="text-base font-semibold">Phone App &amp; Android APK Install</h2>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">
          Install Alisha Nur directly on your Android or iPhone home screen as a full-screen app with offline UI caching (no Google Cloud billing required), or view the 2-step guide to package a standalone <code className="text-sky-300">.apk</code> file.
        </p>
        <PWAInstallButton variant="card" />
      </section>

      {/* Account & Data Privacy */}
      <section className="nova-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-white">
          <ShieldCheck className="w-5 h-5 text-blue-400" />
          <h2 className="text-base font-semibold">Security, Account &amp; Data Deletion</h2>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Signed in as <span className="text-slate-200">{profile?.email}</span>. All memories, conversations, 3D assemblies, and projects are strictly isolated to your authenticated account.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            onClick={signOut}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>

          {!confirmDelete ? (
            <button
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/30 text-xs font-medium text-rose-300 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete All My Data</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2">
              <span className="text-xs text-rose-200">Permanently erase all memories, chats &amp; models?</span>
              <button
                onClick={handleDeleteAll}
                disabled={deleting}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Confirm Erase'}
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="px-2.5 py-1 rounded-lg text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
