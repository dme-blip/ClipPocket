import {Check, Copy, Download, Moon, Sun} from 'lucide-react';
import {useState} from 'react';
import type {AppSettings} from '../types';
import {PWAInstallButton} from './PWAInstallButton';

interface AndroidAppViewProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

const BUBBLEWRAP_SNIPPET = `npm install -g @bubblewrap/cli
bubblewrap init --manifest=https://your-deployed-url.com/manifest.webmanifest
bubblewrap build`;

const CAPACITOR_LOCAL_SNIPPET = `npm install
npm run cap:sync
npx cap open android`;

const CAPACITOR_CI_SNIPPET = `# Push the extracted folder to GitHub, then open:
# Actions -> "Build Android APK" -> Run workflow
# Download artifact: ClipPocket-debug-apk (app-debug.apk)`;

export function AndroidAppView({settings, onUpdateSettings}: AndroidAppViewProps) {
  const [apkTool, setApkTool] = useState<'capacitor' | 'bubblewrap'>('capacitor');
  const [capMethod, setCapMethod] = useState<'cloud' | 'local'>('cloud');
  const [copied, setCopied] = useState(false);

  const activeSnippet =
    apkTool === 'bubblewrap'
      ? BUBBLEWRAP_SNIPPET
      : capMethod === 'cloud'
        ? CAPACITOR_CI_SNIPPET
        : CAPACITOR_LOCAL_SNIPPET;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-10">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
          Android app & APK package
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Your Capacitor Android project (Option B) is pre-configured with ClipPocket icons, dark
          splash screens, and a GitHub Actions workflow that outputs an installable .apk file.
        </p>
      </div>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E2430] dark:bg-[#131720]">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Download Capacitor APK project
              </h2>
              <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-[#1B212C]">
                <button
                  type="button"
                  onClick={() => setApkTool('capacitor')}
                  className={`min-h-[36px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    apkTool === 'capacitor'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#273041] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  Capacitor
                </button>
                <button
                  type="button"
                  onClick={() => setApkTool('bubblewrap')}
                  className={`min-h-[36px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    apkTool === 'bubblewrap'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#273041] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  Bubblewrap
                </button>
              </div>
            </div>

            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {apkTool === 'capacitor'
                ? 'This cloud workspace does not include Java or the Android SDK, so it cannot compile the final binary .apk directly. Download the complete Capacitor Android project below and build app-debug.apk via GitHub Actions or Android Studio.'
                : 'Bubblewrap wraps your hosted PWA as a Trusted Web Activity and outputs a signed APK.'}
            </p>

            {apkTool === 'capacitor' && (
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <a
                  href="/api/android-project.zip"
                  download="ClipPocket-Android-Capacitor.zip"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-[#0B0D11] transition-colors hover:bg-amber-400 active:scale-[0.98] whitespace-nowrap shrink-0"
                >
                  <Download size={16} />
                  <span>Download Android Project (.zip)</span>
                </a>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  com.clippocket.app · Capacitor 7 · No ads
                </span>
              </div>
            )}

            {apkTool === 'capacitor' && (
              <div className="mt-5 inline-flex rounded-lg bg-slate-100 p-1 dark:bg-[#1B212C]">
                <button
                  type="button"
                  onClick={() => setCapMethod('cloud')}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    capMethod === 'cloud'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#273041] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  Cloud APK (GitHub)
                </button>
                <button
                  type="button"
                  onClick={() => setCapMethod('local')}
                  className={`min-h-[34px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    capMethod === 'local'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#273041] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  Android Studio (Local)
                </button>
              </div>
            )}

            <div className="relative mt-3">
              <pre className="overflow-x-auto rounded-xl bg-slate-950 p-4 pr-12 font-mono text-xs leading-relaxed text-slate-200">
                <code>{activeSnippet}</code>
              </pre>
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copy build commands"
                className="absolute right-2 top-2 flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-white/10 text-slate-200 transition-colors hover:bg-white/20 cursor-pointer"
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
              </button>
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            {apkTool === 'bubblewrap'
              ? 'Requires a publicly deployed HTTPS URL for the web manifest.'
              : capMethod === 'cloud'
                ? 'Includes .github/workflows/build-apk.yml — zero local Android Studio install required.'
                : 'Or open the extracted android/ folder in Android Studio and select Build -> Build APK(s).'}
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E2430] dark:bg-[#131720]">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Install immediately on Android
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              While you build the .apk, you can already use ClipPocket full screen on Android with
              its launcher icon, offline media library, and zero ads.
            </p>
            <ol className="mt-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
              <li>1. Open this page in Chrome on your Android phone.</li>
              <li>2. Tap Install app below, or open the Chrome menu (three dots).</li>
              <li>3. Choose Add to Home screen or Install app.</li>
            </ol>

            <div className="mt-6 border-t border-slate-200 pt-5 dark:border-[#1E2430]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Included in the Android zip
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                <li>· Native android/ Gradle project synced with the built web app</li>
                <li>· Custom ClipPocket launcher icons and dark splash screens</li>
                <li>· Minimal permissions (INTERNET only, zero ad SDKs or trackers)</li>
                <li>· Ready-to-run .github/workflows/build-apk.yml and ANDROID_BUILD.md</li>
              </ul>
            </div>
          </div>
          <div className="mt-6">
            <PWAInstallButton variant="prominent" />
          </div>
        </div>
      </section>

      <section
        aria-labelledby="preferences-heading"
        className="rounded-2xl border border-slate-200 bg-white dark:border-[#1E2430] dark:bg-[#131720]"
      >
        <div className="border-b border-slate-200 px-6 py-4 dark:border-[#1E2430]">
          <h2 id="preferences-heading" className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Preferences
          </h2>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-[#1E2430]">
          <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">Appearance</p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Switch between dark and light themes.
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-[#1B212C]">
              <button
                type="button"
                onClick={() => onUpdateSettings({theme: 'dark'})}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.theme === 'dark'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#273041] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Moon size={15} />
                <span>Dark</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({theme: 'light'})}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.theme === 'light'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#273041] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Sun size={15} />
                <span>Light</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Default batch destination
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Choose where queued batch links are saved by default.
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-[#1B212C]">
              <button
                type="button"
                onClick={() => onUpdateSettings({defaultDestination: 'offline'})}
                className={`min-h-[40px] rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.defaultDestination === 'offline'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#273041] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Offline library
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({defaultDestination: 'device'})}
                className={`min-h-[40px] rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  settings.defaultDestination === 'device'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#273041] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Device downloads
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Concurrent downloads
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Maximum files downloaded at the same time.
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-[#1B212C]">
              {[1, 2, 3, 4].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => onUpdateSettings({maxConcurrent: count})}
                  className={`min-h-[40px] min-w-[44px] rounded-lg px-3 font-mono text-sm font-medium tabular-nums transition-colors cursor-pointer ${
                    settings.maxConcurrent === count
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-[#273041] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

          <div className="px-6 py-5">
            <p className="text-sm font-medium text-slate-900 dark:text-white">Privacy & usage</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              ClipPocket contains no advertisements, analytics, or user accounts. Offline files are
              stored locally in your browser via IndexedDB. Only download media you own or have
              permission to save.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
