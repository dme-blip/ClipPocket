import {
  AlertCircle,
  ArrowRight,
  ClipboardPaste,
  Download,
  HardDriveDownload,
  Loader2,
  Play,
  Search,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {
  detectRestrictedPlatform,
  formatBytes,
  formatMediaExtension,
} from '../lib/mediaUtils';
import {SAMPLE_CLIPS} from '../lib/samples';
import type {
  DownloadTask,
  InspectedMedia,
  NavTab,
  SampleClip,
  SaveDestination,
} from '../types';
import {MediaThumbnail} from './MediaThumbnail';

interface HomeViewProps {
  inspected: InspectedMedia | null;
  inspecting: boolean;
  inspectError: string | null;
  defaultDestination: SaveDestination;
  recentTasks: DownloadTask[];
  onInspect: (url: string, thumbnail?: string) => Promise<void>;
  onClearInspected: () => void;
  onStartDownload: (media: InspectedMedia, destination: SaveDestination, customFilename: string) => void;
  onQueueBatch: (urls: string[], destination: SaveDestination) => Promise<{queued: number; skipped: number}>;
  onNavigate: (tab: NavTab) => void;
  onPlayLibraryId: (libraryId: string) => void;
}

export function HomeView({
  inspected,
  inspecting,
  inspectError,
  defaultDestination,
  recentTasks,
  onInspect,
  onClearInspected,
  onStartDownload,
  onQueueBatch,
  onNavigate,
  onPlayLibraryId,
}: HomeViewProps) {
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [urlInput, setUrlInput] = useState('');
  const [batchInput, setBatchInput] = useState('');
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchSummary, setBatchSummary] = useState<string | null>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [customFilename, setCustomFilename] = useState('');

  useEffect(() => {
    setCustomFilename(inspected?.filename ?? '');
  }, [inspected]);

  const restrictedHint = mode === 'single' ? detectRestrictedPlatform(urlInput) : null;

  const handlePaste = async () => {
    setPasteNotice(null);
    if (!navigator.clipboard?.readText) {
      setPasteNotice('Paste directly into the field using your keyboard or long-press menu.');
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setPasteNotice('Clipboard is empty.');
        return;
      }
      if (mode === 'single') {
        setUrlInput(text.trim());
      } else {
        setBatchInput((prev) => (prev.trim() ? `${prev.trim()}\n${text.trim()}` : text.trim()));
      }
    } catch {
      setPasteNotice('Clipboard permission blocked. Long-press or press Ctrl+V to paste.');
    }
  };

  const handleSingleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!urlInput.trim() || inspecting) return;
    await onInspect(urlInput.trim());
  };

  const handleBatchSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const lines = batchInput
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0 || batchBusy) return;
    setBatchBusy(true);
    setBatchSummary(null);
    try {
      const result = await onQueueBatch(lines, defaultDestination);
      setBatchSummary(
        `Queued ${result.queued} ${result.queued === 1 ? 'link' : 'links'}${
          result.skipped > 0 ? ` · Skipped ${result.skipped} unsupported or invalid` : ''
        }.`
      );
      if (result.queued > 0) {
        setBatchInput('');
      }
    } finally {
      setBatchBusy(false);
    }
  };

  const handleQuickSaveSample = (sample: SampleClip) => {
    onStartDownload(
      {
        url: sample.url,
        filename: sample.filename,
        contentType: sample.contentType,
        mediaType: sample.mediaType,
        sizeBytes: null,
        acceptRanges: true,
        host: 'Built-in open sample',
        thumbnail: sample.thumbnail,
      },
      'offline',
      sample.filename
    );
  };

  return (
    <div className="space-y-12">
      <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7 dark:border-[#1E2430] dark:bg-[#131720]">
          <div>
            <h1 className="max-w-xl text-balance font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Save direct video and audio without ads
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
              Paste any public direct media link you own or have permission to save. Inspect the
              file, track progress, and play offline inside your library.
            </p>

            <div className="mt-6 inline-flex items-center rounded-xl bg-slate-100 p-1 dark:bg-[#1B212C]">
              <button
                type="button"
                onClick={() => {
                  setMode('single');
                  setPasteNotice(null);
                }}
                className={`min-h-[40px] rounded-lg px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'single'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#273041] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Single link
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('batch');
                  setPasteNotice(null);
                  setBatchSummary(null);
                }}
                className={`min-h-[40px] rounded-lg px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'batch'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#273041] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Batch queue
              </button>
            </div>

            {mode === 'single' ? (
              <form onSubmit={handleSingleSubmit} className="mt-4 space-y-3">
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <div className="relative flex-1">
                    <label htmlFor="media-url-input" className="sr-only">
                      Direct media URL
                    </label>
                    <input
                      id="media-url-input"
                      type="text"
                      inputMode="url"
                      autoComplete="off"
                      spellCheck={false}
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://example.com/clip.mp4 or .mp3"
                      className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-slate-50 pl-4 pr-11 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-amber-500 focus:bg-white focus:outline-none dark:border-[#283040] dark:bg-[#0D1016] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-amber-500"
                    />
                    {urlInput && (
                      <button
                        type="button"
                        onClick={() => {
                          setUrlInput('');
                          onClearInspected();
                        }}
                        aria-label="Clear link"
                        className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handlePaste}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-[#283040] dark:bg-[#181D27] dark:text-slate-200 dark:hover:bg-[#202736] cursor-pointer"
                    >
                      <ClipboardPaste size={16} />
                      <span>Paste</span>
                    </button>
                    <button
                      type="submit"
                      disabled={!urlInput.trim() || inspecting}
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-[#0B0D11] transition-colors hover:bg-amber-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 sm:flex-none cursor-pointer"
                    >
                      {inspecting ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Search size={16} />
                      )}
                      <span>{inspecting ? 'Checking...' : 'Inspect'}</span>
                    </button>
                  </div>
                </div>
              </form>
            ) : (
              <form onSubmit={handleBatchSubmit} className="mt-4 space-y-3">
                <label htmlFor="batch-url-input" className="sr-only">
                  Multiple direct media URLs, one per line
                </label>
                <textarea
                  id="batch-url-input"
                  rows={4}
                  value={batchInput}
                  onChange={(e) => setBatchInput(e.target.value)}
                  placeholder={'Paste one direct media link per line:\nhttps://example.com/episode-1.mp3\nhttps://example.com/reel-2.mp4'}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 p-4 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-amber-500 focus:bg-white focus:outline-none dark:border-[#283040] dark:bg-[#0D1016] dark:text-white dark:placeholder:text-slate-500 dark:focus:border-amber-500"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handlePaste}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-[#283040] dark:bg-[#181D27] dark:text-slate-200 dark:hover:bg-[#202736] cursor-pointer"
                  >
                    <ClipboardPaste size={16} />
                    <span>Paste list</span>
                  </button>
                  <button
                    type="submit"
                    disabled={!batchInput.trim() || batchBusy}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-[#0B0D11] transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {batchBusy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                    <span>{batchBusy ? 'Checking links...' : 'Add all to queue'}</span>
                  </button>
                </div>
                {batchSummary && (
                  <div className="flex items-center justify-between gap-3 pt-1 text-sm text-slate-700 dark:text-slate-200">
                    <span>{batchSummary}</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('queue')}
                      className="inline-flex items-center gap-1 font-medium text-amber-700 hover:underline whitespace-nowrap shrink-0 dark:text-amber-400 cursor-pointer"
                    >
                      <span>View queue</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                )}
              </form>
            )}

            {pasteNotice && (
              <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">{pasteNotice}</p>
            )}

            {restrictedHint && !inspectError && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-sm text-amber-900 dark:text-amber-200">
                <AlertCircle size={18} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
                <p>
                  ClipPocket cannot download directly from {restrictedHint}. It only supports direct
                  file URLs ending in formats like .mp4, .webm, or .mp3 that you own or have
                  permission to save.
                </p>
              </div>
            )}

            {inspectError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-800 dark:text-rose-200"
              >
                <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
                <p>{inspectError}</p>
              </div>
            )}
          </div>

          <p className="mt-8 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-[#1E2430] dark:text-slate-400">
            MP4 · WebM · MOV · MP3 · M4A · WAV · OGG · FLAC · Up to 250 MB per file · No ads
          </p>
        </div>

        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 lg:col-span-5 dark:border-[#1E2430] dark:bg-[#131720]">
          {inspected ? (
            <div className="flex h-full flex-col justify-between gap-6">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Ready to download
                  </h2>
                  <button
                    type="button"
                    onClick={onClearInspected}
                    aria-label="Dismiss inspected file"
                    className="-mr-2 flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#1C222E] dark:hover:text-white cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="mt-4 flex items-center gap-4">
                  <MediaThumbnail
                    src={inspected.thumbnail}
                    alt={inspected.filename}
                    mediaType={inspected.mediaType}
                    className="h-16 w-24 shrink-0 rounded-xl"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {inspected.host}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      <span>{formatMediaExtension(inspected.filename, inspected.contentType)}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono tabular-nums">{formatBytes(inspected.sizeBytes)}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{inspected.mediaType === 'audio' ? 'Audio' : 'Video'}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {inspected.acceptRanges ? 'Byte-range streaming supported' : 'Standard stream'}
                    </p>
                  </div>
                </div>

                <div className="mt-5">
                  <label
                    htmlFor="custom-filename-input"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    File name
                  </label>
                  <input
                    id="custom-filename-input"
                    type="text"
                    value={customFilename}
                    onChange={(e) => setCustomFilename(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-amber-500 focus:bg-white focus:outline-none dark:border-[#283040] dark:bg-[#0D1016] dark:text-white"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() =>
                    onStartDownload(inspected, 'offline', customFilename.trim() || inspected.filename)
                  }
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-semibold text-[#0B0D11] transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <HardDriveDownload size={16} />
                  <span>Save offline</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStartDownload(inspected, 'device', customFilename.trim() || inspected.filename)
                  }
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-[#283040] dark:bg-[#181D27] dark:text-slate-100 dark:hover:bg-[#202736] cursor-pointer"
                >
                  <Download size={16} />
                  <span>Save to device</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Recent transfers
                  </h2>
                  {recentTasks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onNavigate('queue')}
                      className="text-xs font-medium text-amber-700 hover:underline whitespace-nowrap shrink-0 dark:text-amber-400 cursor-pointer"
                    >
                      Open queue
                    </button>
                  )}
                </div>

                {recentTasks.length === 0 ? (
                  <div className="mt-8 space-y-2 text-sm text-slate-600 dark:text-slate-400">
                    <p>No downloads yet.</p>
                    <p className="leading-relaxed">
                      Inspect a link on the left or pick one of the built-in open test clips below
                      to try offline playback right away.
                    </p>
                  </div>
                ) : (
                  <ul className="mt-4 divide-y divide-slate-200 dark:divide-[#1E2430]">
                    {recentTasks.slice(0, 4).map((task) => {
                      const pct =
                        task.totalBytes && task.totalBytes > 0
                          ? Math.min(100, Math.round((task.receivedBytes / task.totalBytes) * 100))
                          : task.status === 'completed'
                            ? 100
                            : 0;
                      return (
                        <li key={task.id} className="flex items-center justify-between gap-3 py-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                              {task.filename}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              <span className="capitalize">{task.status}</span>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono tabular-nums">
                                {task.status === 'downloading'
                                  ? `${pct}%`
                                  : formatBytes(task.totalBytes ?? task.receivedBytes)}
                              </span>
                            </p>
                          </div>
                          {task.status === 'completed' && task.libraryItemId && (
                            <button
                              type="button"
                              onClick={() => onPlayLibraryId(task.libraryItemId!)}
                              aria-label={`Play ${task.filename}`}
                              className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-amber-600 hover:bg-amber-500/10 dark:text-amber-400 cursor-pointer"
                            >
                              <Play size={16} />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-[#1E2430] dark:text-slate-400">
                <span>Want an app icon on Android?</span>
                <button
                  type="button"
                  onClick={() => onNavigate('android')}
                  className="inline-flex items-center gap-1 font-medium text-slate-900 hover:underline whitespace-nowrap shrink-0 dark:text-white cursor-pointer"
                >
                  <span>Android guide</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="samples-heading">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="samples-heading" className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Ready-to-try open clips
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Bundled sample files you can inspect, save offline, and play immediately.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {SAMPLE_CLIPS.map((sample) => (
            <article
              key={sample.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[#1E2430] dark:bg-[#131720]"
            >
              <div className="relative aspect-video overflow-hidden bg-slate-900">
                <MediaThumbnail
                  src={sample.thumbnail}
                  alt={sample.title}
                  mediaType={sample.mediaType}
                  className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/75 to-transparent" />
                <span className="absolute bottom-2.5 right-3 font-mono text-xs font-medium text-white tabular-nums">
                  {sample.duration}
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {sample.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>{sample.mediaType === 'audio' ? 'MP3' : 'MP4'}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{sample.resolution}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">{sample.sizeLabel}</span>
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('single');
                      setUrlInput(sample.url);
                      void onInspect(sample.url, sample.thumbnail);
                      window.scrollTo({top: 0, behavior: 'smooth'});
                    }}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-[#283040] dark:text-slate-200 dark:hover:bg-[#1C222E] cursor-pointer"
                  >
                    Inspect
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickSaveSample(sample)}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 dark:bg-amber-500 dark:font-semibold dark:text-[#0B0D11] dark:hover:bg-amber-400 cursor-pointer"
                  >
                    <Download size={13} />
                    <span>Save</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="sources-heading"
        className="grid grid-cols-1 gap-8 border-t border-slate-200 pt-10 md:grid-cols-2 dark:border-[#1E2430]"
      >
        <div>
          <h2 id="sources-heading" className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            What works in ClipPocket
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Direct public links to video and audio files you own or have permission to save, such as
            personal cloud exports, podcast MP3 feeds, Creative Commons media archives, and open
            test streams. Files stay in your browser or Downloads folder with zero ads or tracking.
          </p>
        </div>
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Why social watch pages are blocked
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            YouTube, Instagram, Facebook, TikTok, and subscription streaming apps do not provide
            direct downloadable file links for third-party tools. ClipPocket skips those pages
            instead of failing or bypassing platform protections.
          </p>
        </div>
      </section>
    </div>
  );
}
