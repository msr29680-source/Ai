import { useState } from 'react';
import { ArrowRight, Heart, ShieldCheck, Sparkles } from 'lucide-react';
import { useNova } from '../context/NovaContext';
import { AlishaPortrait } from './AlishaPortrait';

export function AuthGate() {
  const { signIn } = useNova();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 nova-panel-cyan rounded-2xl p-8 md:p-10 flex flex-col justify-between">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 text-xs font-medium tracking-wide text-violet-300">
              <Sparkles className="w-3.5 h-3.5 text-violet-300" />
              <span>Alisha Nur 2.0 · Personal Intelligence &amp; 3D Engineering</span>
            </div>

            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-white leading-tight [text-wrap:balance]">
              Meet Alisha Nur — your warm AI companion, research partner, and 3D engineering studio.
            </h1>

            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              Speak naturally with Alisha Nur in Bangla, English, Banglish, or Russian. Maintain semantic long-term memory across sessions, explore science and aviation engineering, and design modular 3D assemblies in a live CAD workspace.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 text-sm text-slate-300">
              <div className="border border-white/10 rounded-xl p-4 bg-white/[0.02]">
                <div className="font-semibold text-white mb-1">Voice &amp; Video Calls</div>
                <div className="text-slate-400 text-xs leading-relaxed">
                  Real-time conversational speech in sweet natural Bangla &amp; English with optional visual camera Q&amp;A.
                </div>
              </div>
              <div className="border border-white/10 rounded-xl p-4 bg-white/[0.02]">
                <div className="font-semibold text-white mb-1">14-Category Vector Memory</div>
                <div className="text-slate-400 text-xs leading-relaxed">
                  User-approved semantic memory with full search, editing, and instant deletion controls.
                </div>
              </div>
            </div>
          </div>

          <div className="pt-8 mt-8 border-t border-white/10 space-y-4">
            {error && (
              <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <button
              onClick={handleSignIn}
              disabled={loading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-white font-semibold text-sm transition-all disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{loading ? 'Connecting account...' : 'Continue with Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-400">
              <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Private Firestore isolation · Encrypted transport · You control every saved memory</span>
            </div>
          </div>
        </div>

        <div
          className="lg:col-span-5 relative rounded-2xl overflow-hidden nova-panel min-h-[380px] flex flex-col items-center justify-between p-7 text-center"
          style={{
            background:
              'radial-gradient(circle at 50% 35%, rgba(168, 85, 247, 0.24), rgba(6, 9, 25, 0.96) 72%)',
          }}
        >
          <div className="text-xs font-medium text-violet-300">Your AI Companion ♡</div>

          <div className="relative my-4">
            <div className="rounded-full p-1 bg-gradient-to-tr from-violet-600 via-fuchsia-400 to-indigo-500 shadow-[0_0_40px_rgba(168,85,247,0.6)]">
              <div className="rounded-full p-1 bg-[#080416]">
                <AlishaPortrait className="w-48 h-48 rounded-full" alt="Alisha Nur portrait" />
              </div>
            </div>
            <Heart className="absolute -top-2 -right-2 w-6 h-6 text-fuchsia-400 drop-shadow-[0_0_10px_rgba(217,70,239,0.8)]" />
          </div>

          <div className="space-y-1.5">
            <div className="text-xl font-bold text-white">Alisha Nur ♡</div>
            <p className="text-xs text-violet-100/80 leading-relaxed max-w-xs mx-auto">
              &ldquo;আজ তোমার দিনটা কেমন গেল? কথা বলার সময় যেন মনে হয় আমি তোমার খুব কাছের একজন, যে সবসময় মিষ্টি সুরে কথা বলে।&rdquo;
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
