import {Download, Smartphone, X} from 'lucide-react';
import {useState} from 'react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onOpenGuide?: () => void;
  variant?: 'header' | 'prominent';
}

export function PWAInstallButton({onOpenGuide, variant = 'header'}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'prominent') {
      return (
        <span className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
          Installed on this device
        </span>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    if (onOpenGuide) {
      onOpenGuide();
    }
  };

  const buttonClasses =
    variant === 'prominent'
      ? 'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-[#0B0D11] transition-colors hover:bg-amber-400 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer'
      : 'inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-[#0B0D11] transition-colors hover:bg-amber-400 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer';

  const label = isInstallable ? 'Install app' : isIOS ? 'Install on iOS' : 'Get Android app';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClasses}>
        {isInstallable ? <Download size={16} /> : <Smartphone size={16} />}
        <span>{label}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-xs sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="animate-sheet-up w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 dark:border-[#232A36] dark:bg-[#131720] dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h3 id="ios-install-title" className="font-display text-lg font-semibold">
                Install on iPhone or iPad
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install instructions"
                className="-mr-2 -mt-2 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1C222E] dark:hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <ol className="mt-4 space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              <li>1. Tap the Share button in the Safari toolbar.</li>
              <li>2. Scroll down and choose Add to Home Screen.</li>
              <li>3. Tap Add to launch ClipPocket full screen with no browser bar.</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-6 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-[#222938] dark:hover:bg-[#2B3447] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}
