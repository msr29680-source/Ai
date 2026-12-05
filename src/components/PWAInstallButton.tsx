import React, { useState } from 'react';
import { Check, Copy, Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'card' }> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled && variant === 'compact') {
    return null;
  }

  const appUrl =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://ais-pre-oiqumya5yr2wyxlai5dgmo-72604827231.asia-east1.run.app';

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) setShowGuide(true);
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          onClick={handlePrimaryClick}
          title="Install Alisha Nur App on Phone / Get APK Guide"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-violet-600/80 to-fuchsia-600/80 hover:from-violet-500 hover:to-fuchsia-500 border border-violet-300/40 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer shadow-[0_0_16px_rgba(168,85,247,0.35)]"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{isInstallable ? 'Install App' : 'App / APK'}</span>
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {!isInstalled && (
            <button
              onClick={handlePrimaryClick}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-xs font-semibold text-white cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{isInstallable ? 'Install Alisha Nur App Now' : 'Install on Phone / APK Guide'}</span>
            </button>
          )}
          <button
            onClick={() => setShowGuide(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <Smartphone className="w-4 h-4 text-sky-300" />
            <span>How to Package .APK</span>
          </button>
        </div>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#0D132B] border border-violet-400/40 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-violet-300" />
                <h3 className="text-sm font-bold text-white">Install Alisha Nur on Android / APK</h3>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="rounded-xl bg-[#070B1A] border border-indigo-400/25 p-3.5 text-xs text-slate-200 space-y-1.5 leading-relaxed">
                <div className="font-semibold text-sky-300">iPhone / iPad (Safari):</div>
                <p>1. Tap the <strong>Share</strong> icon in Safari toolbar.</p>
                <p>2. Scroll down and tap <strong>Add to Home Screen</strong>.</p>
              </div>
            ) : (
              <div className="rounded-xl bg-[#070B1A] border border-indigo-400/25 p-3.5 text-xs text-slate-200 space-y-1.5 leading-relaxed">
                <div className="font-semibold text-sky-300">১. সরাসরি Android ফোনে App ইনস্টল (ফ্রি):</div>
                <p>
                  এই অ্যাপ লিংকটি ফোনের <strong>Google Chrome</strong>-এ খুলে উপরে <strong>⋮</strong> মেনু থেকে{' '}
                  <strong>Install app / Add to Home screen</strong> চাপুন—সাথে সাথে ফোনে ফুল-স্ক্রিন আলিশা নূর অ্যাপ ইনস্টল হয়ে যাবে!
                </p>
              </div>
            )}

            <div className="rounded-xl bg-[#070B1A] border border-violet-400/25 p-3.5 text-xs text-slate-200 space-y-2 leading-relaxed">
              <div className="font-semibold text-violet-300">২. আলাদা `.apk` ফাইল বানাতে চাইলে:</div>
              <p className="text-slate-300">
                এই ওয়েব এনভায়রনমেন্টে Android SDK/Gradle না থাকায় সরাসরি `.apk` বাইনারি কম্পাইল করা যায় না। নিচের অ্যাপ লিংক কপি করে{' '}
                <strong className="text-white">pwabuilder.com</strong>-এ পেস্ট করলে আসল Android <code className="text-sky-300">.apk</code> ডাউনলোড করতে পারবেন।
              </p>
              <div className="flex items-center gap-2 pt-1">
                <input
                  readOnly
                  value={appUrl}
                  className="flex-1 bg-[#040712] border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-sky-200 outline-none"
                />
                <button
                  onClick={copyUrl}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-[11px] font-semibold text-white shrink-0 cursor-pointer"
                >
                  {copiedUrl ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
                </button>
              </div>
            </div>

            <button
              onClick={() => setShowGuide(false)}
              className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
