import { useState } from 'react';
import { Download, MonitorSmartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'kissuu-btn-secondary w-full py-2 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap'
            : 'kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install Desktop App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1c1410]/45 backdrop-blur-xs"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md kissuu-card rounded-2xl p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="KISSUU App Icon"
                  className="w-12 h-12 rounded-xl border border-[var(--border-hairline)]"
                />
                <div>
                  <h3 className="font-display text-2xl font-semibold text-[var(--text-primary)]">
                    Install KISSUU App
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">Add KISSUU icon to your desktop or home screen</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="text-sm text-[var(--text-secondary)] space-y-2 leading-relaxed">
                <p>1. Open this link in <strong>Safari</strong> on iPhone or iPad.</p>
                <p>2. Tap the <strong>Share</strong> icon in the toolbar.</p>
                <p>3. Choose <strong>Add to Home Screen</strong> to place the KISSUU icon.</p>
              </div>
            ) : (
              <div className="text-sm text-[var(--text-secondary)] space-y-2.5 leading-relaxed">
                <p className="flex items-start gap-2">
                  <MonitorSmartphone className="w-4 h-4 mt-0.5 text-[var(--accent)] shrink-0" />
                  <span>
                    In <strong>Chrome</strong> or <strong>Edge</strong> on your laptop, open the standalone preview URL in a new browser tab, then click the <strong>Install icon</strong> in the right side of the address bar (or Menu → <em>Save and share / Apps → Install KISSUU</em>).
                  </span>
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  It will appear on your Desktop and Taskbar with your custom <strong>KISSUU</strong> monogram icon and open in its own clean app window!
                </p>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="kissuu-btn-primary px-4 py-2 rounded-xl text-xs font-medium"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
