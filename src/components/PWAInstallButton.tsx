import React, { useState } from 'react';
import { Download, Monitor, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Automatically hide once running as an installed Home Screen / Standalone app
  if (isInstalled) {
    return null;
  }

  async function handleClick() {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
          isInstallable
            ? 'bg-[#17593B] text-white hover:bg-[#124830]'
            : 'border border-[#D4E2DA] bg-white text-[#17593B] hover:bg-[#F1F8F4]'
        }`}
      >
        {isInstallable ? (
          <Download className="h-3.5 w-3.5" />
        ) : (
          <Smartphone className="h-3.5 w-3.5" />
        )}
        Install App
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white p-6 shadow-xl border border-[#DCE7E0]">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#D4E2DA] sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111D17]">Install Full-Screen Mobile App</h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#54675D] hover:bg-[#F1F8F4]"
                aria-label="Close install instructions"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-[#54675D]">
              Install Surj Gym Fitness on your home screen so it launches completely full-screen
              with no browser address bar.
            </p>

            {isInIframe && (
              <div className="mt-3 rounded-xl border border-[#D4E2DA] bg-[#EEF7F1] p-3 text-xs text-[#17593B]">
                <strong>Open directly on your phone:</strong> Browsers only allow full-screen app
                installation from a top-level Chrome (Android) or Safari (iPhone) tab, not inside an
                embedded preview.
              </div>
            )}

            <div className="mt-4 space-y-3 text-xs text-[#304439]">
              <div
                className={`rounded-xl border p-3.5 ${
                  isAndroid ? 'border-[#17593B] bg-[#EEF7F1]' : 'border-[#E4ECE7] bg-[#F8FBF9]'
                }`}
              >
                <p className="flex items-center gap-1.5 font-semibold text-[#111D17]">
                  <Smartphone className="h-3.5 w-3.5 text-[#17593B]" />
                  Android (Chrome)
                </p>
                <p className="mt-1 leading-relaxed text-[#54675D]">
                  Open the app link in <strong className="text-[#111D17]">Chrome</strong>, tap{' '}
                  <strong className="text-[#111D17]">Install App</strong> (or tap{' '}
                  <strong className="text-[#111D17]">⋮ → Add to Home screen → Install</strong>). It
                  will appear in your app drawer and open full-screen.
                </p>
              </div>

              <div
                className={`rounded-xl border p-3.5 ${
                  isIOS ? 'border-[#17593B] bg-[#EEF7F1]' : 'border-[#E4ECE7] bg-[#F8FBF9]'
                }`}
              >
                <p className="flex items-center gap-1.5 font-semibold text-[#111D17]">
                  <Share className="h-3.5 w-3.5 text-[#17593B]" />
                  iPhone &amp; iPad (Safari)
                </p>
                <p className="mt-1 leading-relaxed text-[#54675D]">
                  Open the app link in <strong className="text-[#111D17]">Safari</strong>, tap the{' '}
                  <strong className="text-[#111D17]">Share</strong> icon at the bottom, then tap{' '}
                  <strong className="text-[#111D17]">Add to Home Screen → Add</strong>.
                </p>
              </div>

              <div className="rounded-xl border border-[#E4ECE7] bg-[#F8FBF9] p-3.5">
                <p className="flex items-center gap-1.5 font-semibold text-[#111D17]">
                  <Monitor className="h-3.5 w-3.5 text-[#17593B]" />
                  Desktop (Chrome / Edge)
                </p>
                <p className="mt-1 leading-relaxed text-[#54675D]">
                  Click the <strong className="text-[#111D17]">Install</strong> icon in the right
                  side of the address bar to launch in its own app window.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#17593B] py-2.5 text-sm font-semibold text-white hover:bg-[#124830] transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};
