import {Download, FolderOpen, Home, Smartphone, WifiOff} from 'lucide-react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {AndroidAppView} from './components/AndroidAppView';
import {HomeView} from './components/HomeView';
import {LibraryView} from './components/LibraryView';
import {MediaPlayerModal} from './components/MediaPlayerModal';
import {PWAInstallButton} from './components/PWAInstallButton';
import {QueueView} from './components/QueueView';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {createId, triggerBlobDownload} from './lib/mediaUtils';
import {
  clearAllMediaBlobs,
  deleteMediaBlob,
  getMediaBlob,
  saveMediaBlob,
} from './lib/offlineDb';
import {SAMPLE_CLIPS} from './lib/samples';
import type {
  AppSettings,
  DownloadTask,
  InspectedMedia,
  LibraryItem,
  NavTab,
  SaveDestination,
} from './types';

const LIBRARY_STORAGE_KEY = 'clippocket_library_v1';
const SETTINGS_STORAGE_KEY = 'clippocket_settings_v1';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  maxConcurrent: 2,
  defaultDestination: 'offline',
};

function loadLibrary(): LibraryItem[] {
  try {
    const raw = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      maxConcurrent:
        typeof parsed.maxConcurrent === 'number' && parsed.maxConcurrent >= 1 && parsed.maxConcurrent <= 4
          ? parsed.maxConcurrent
          : 2,
      defaultDestination: parsed.defaultDestination === 'device' ? 'device' : 'offline',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [activeTab, setActiveTab] = useState<NavTab>('android');
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [library, setLibrary] = useState<LibraryItem[]>(loadLibrary);
  const [tasks, setTasks] = useState<DownloadTask[]>([]);
  const [inspected, setInspected] = useState<InspectedMedia | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [playingItem, setPlayingItem] = useState<LibraryItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', settings.theme === 'dark' ? '#0B0D11' : '#F6F7F9');
    }
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(library));
    } catch {
      // Ignore storage quota errors
    }
  }, [library]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({...prev, ...patch}));
  }, []);

  const inspectUrl = useCallback(async (url: string, thumbnail?: string): Promise<void> => {
    setInspecting(true);
    setInspectError(null);
    setInspected(null);

    try {
      const response = await fetch('/api/inspect', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({url}),
      });
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const payload = (await response.json()) as InspectedMedia & {error?: string};
        if (!response.ok) {
          setInspectError(payload.error || 'Could not inspect that link.');
          return;
        }
        setInspected({...payload, thumbnail: thumbnail ?? payload.thumbnail});
        return;
      }
      throw new Error('non-json');
    } catch {
      const sample = SAMPLE_CLIPS.find((clip) => clip.url === url);
      if (sample) {
        setInspected({
          url: sample.url,
          filename: sample.filename,
          contentType: sample.contentType,
          mediaType: sample.mediaType,
          sizeBytes: null,
          acceptRanges: true,
          host: 'Built-in open sample',
          thumbnail: thumbnail ?? sample.thumbnail,
        });
        return;
      }
      setInspectError('Could not reach the media inspection server.');
    } finally {
      setInspecting(false);
    }
  }, []);

  const runTask = useCallback(
    async (task: DownloadTask) => {
      const controller = new AbortController();
      controllersRef.current.set(task.id, controller);

      setTasks((prev) =>
        prev.map((item) =>
          item.id === task.id
            ? {...item, status: 'downloading', error: undefined, receivedBytes: 0, speedBps: 0}
            : item
        )
      );

      try {
        const isBundledSample = task.url.startsWith('/samples/');
        const endpoint = `/api/download?url=${encodeURIComponent(task.url)}&filename=${encodeURIComponent(
          task.filename
        )}`;
        let response = await fetch(endpoint, {signal: controller.signal});
        if (!response.ok && isBundledSample) {
          response = await fetch(task.url, {signal: controller.signal});
        }

        if (!response.ok) {
          let message = `Download failed (status ${response.status}).`;
          try {
            const errData = (await response.json()) as {error?: string};
            if (errData.error) message = errData.error;
          } catch {
            // Non-JSON error body
          }
          throw new Error(message);
        }

        const headerLength = response.headers.get('content-length');
        const totalBytes =
          headerLength && /^\d+$/.test(headerLength) ? Number(headerLength) : task.totalBytes;
        const contentType =
          response.headers.get('content-type')?.split(';')[0].trim() || task.contentType;

        if (totalBytes !== task.totalBytes) {
          setTasks((prev) =>
            prev.map((item) => (item.id === task.id ? {...item, totalBytes} : item))
          );
        }

        const chunks: BlobPart[] = [];
        let receivedBytes = 0;
        const startedAt = performance.now();
        let lastTick = startedAt;

        if (response.body) {
          const reader = response.body.getReader();
          while (true) {
            const {done, value} = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              receivedBytes += value.byteLength;
              const now = performance.now();
              if (now - lastTick >= 100) {
                lastTick = now;
                const elapsedSec = Math.max(0.05, (now - startedAt) / 1000);
                const speedBps = Math.round(receivedBytes / elapsedSec);
                setTasks((prev) =>
                  prev.map((item) =>
                    item.id === task.id ? {...item, receivedBytes, speedBps} : item
                  )
                );
              }
            }
          }
        } else {
          const buf = await response.arrayBuffer();
          chunks.push(buf);
          receivedBytes = buf.byteLength;
        }

        const blob = new Blob(chunks, {type: contentType});
        const finalSize = blob.size || receivedBytes;
        let libraryItemId: string | undefined;

        if (task.destination === 'offline') {
          libraryItemId = createId();
          await saveMediaBlob(libraryItemId, blob);
          const entry: LibraryItem = {
            id: libraryItemId,
            filename: task.filename,
            sourceUrl: task.url,
            contentType,
            mediaType: contentType.startsWith('audio/') ? 'audio' : task.mediaType,
            sizeBytes: finalSize,
            savedAt: Date.now(),
            thumbnail: task.thumbnail,
          };
          setLibrary((prev) => [entry, ...prev]);
          showToast(`Saved ${task.filename} to offline library`);
        } else {
          triggerBlobDownload(blob, task.filename);
          showToast(`Downloaded ${task.filename}`);
        }

        setTasks((prev) =>
          prev.map((item) =>
            item.id === task.id
              ? {
                  ...item,
                  status: 'completed',
                  receivedBytes: finalSize,
                  totalBytes: finalSize,
                  speedBps: 0,
                  completedAt: Date.now(),
                  libraryItemId,
                }
              : item
          )
        );
      } catch (err) {
        const isAbort = (err as Error).name === 'AbortError' || controller.signal.aborted;
        const message = err instanceof Error ? err.message : 'Download failed.';
        setTasks((prev) =>
          prev.map((item) =>
            item.id === task.id
              ? {
                  ...item,
                  status: isAbort ? 'canceled' : 'failed',
                  speedBps: 0,
                  error: isAbort ? undefined : message,
                }
              : item
          )
        );
        if (!isAbort) {
          showToast(`Could not download ${task.filename}`);
        }
      } finally {
        controllersRef.current.delete(task.id);
      }
    },
    [showToast]
  );

  // Schedule queued downloads up to settings.maxConcurrent
  useEffect(() => {
    const activeCount = tasks.filter((t) => t.status === 'downloading').length;
    if (activeCount >= settings.maxConcurrent) return;
    const queued = tasks.filter((t) => t.status === 'queued');
    if (queued.length === 0) return;

    const slots = settings.maxConcurrent - activeCount;
    for (const nextTask of queued.slice(0, slots)) {
      if (!controllersRef.current.has(nextTask.id)) {
        void runTask(nextTask);
      }
    }
  }, [tasks, settings.maxConcurrent, runTask]);

  const handleStartDownload = useCallback(
    (media: InspectedMedia, destination: SaveDestination, customFilename: string) => {
      const task: DownloadTask = {
        id: createId(),
        url: media.url,
        filename: customFilename || media.filename,
        contentType: media.contentType,
        mediaType: media.mediaType,
        destination,
        totalBytes: media.sizeBytes,
        receivedBytes: 0,
        speedBps: 0,
        status: 'queued',
        createdAt: Date.now(),
        thumbnail: media.thumbnail,
      };
      setTasks((prev) => [task, ...prev]);
      showToast(`Added ${task.filename} to queue`);
    },
    [showToast]
  );

  const handleQueueBatch = useCallback(
    async (urls: string[], destination: SaveDestination) => {
      let queued = 0;
      let skipped = 0;
      const newTasks: DownloadTask[] = [];

      for (const raw of urls) {
        try {
          const response = await fetch('/api/inspect', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({url: raw}),
          });
          if (!response.ok) {
            skipped += 1;
            continue;
          }
          const media = (await response.json()) as InspectedMedia;
          newTasks.push({
            id: createId(),
            url: media.url,
            filename: media.filename,
            contentType: media.contentType,
            mediaType: media.mediaType,
            destination,
            totalBytes: media.sizeBytes,
            receivedBytes: 0,
            speedBps: 0,
            status: 'queued',
            createdAt: Date.now(),
          });
          queued += 1;
        } catch {
          skipped += 1;
        }
      }

      if (newTasks.length > 0) {
        setTasks((prev) => [...newTasks, ...prev]);
      }
      return {queued, skipped};
    },
    []
  );

  const handleCancelTask = useCallback((id: string) => {
    const controller = controllersRef.current.get(id);
    if (controller) {
      controller.abort();
    } else {
      setTasks((prev) =>
        prev.map((item) => (item.id === id ? {...item, status: 'canceled'} : item))
      );
    }
  }, []);

  const handleRetryTask = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((item) =>
        item.id === id
          ? {...item, status: 'queued', error: undefined, receivedBytes: 0, speedBps: 0}
          : item
      )
    );
  }, []);

  const handleRemoveTask = useCallback((id: string) => {
    setTasks((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleClearFinished = useCallback(() => {
    setTasks((prev) => prev.filter((item) => item.status === 'queued' || item.status === 'downloading'));
  }, []);

  const handleExportLibraryItem = useCallback(
    async (item: LibraryItem) => {
      try {
        const blob = await getMediaBlob(item.id);
        if (!blob) {
          showToast('File not found in offline storage');
          return;
        }
        triggerBlobDownload(blob, item.filename);
      } catch {
        showToast('Could not export that file');
      }
    },
    [showToast]
  );

  const handleDeleteLibraryItem = useCallback(
    async (item: LibraryItem) => {
      await deleteMediaBlob(item.id).catch(() => {});
      setLibrary((prev) => prev.filter((entry) => entry.id !== item.id));
      showToast(`Removed ${item.filename}`);
    },
    [showToast]
  );

  const handleClearAllLibrary = useCallback(async () => {
    await clearAllMediaBlobs().catch(() => {});
    setLibrary([]);
    setPlayingItem(null);
    showToast('Cleared offline library');
  }, [showToast]);

  const handleImportFiles = useCallback(
    async (files: FileList) => {
      const added: LibraryItem[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('video/') && !file.type.startsWith('audio/')) {
          continue;
        }
        const id = createId();
        await saveMediaBlob(id, file);
        added.push({
          id,
          filename: file.name,
          sourceUrl: 'local-import',
          contentType: file.type,
          mediaType: file.type.startsWith('audio/') ? 'audio' : 'video',
          sizeBytes: file.size,
          savedAt: Date.now(),
        });
      }
      if (added.length > 0) {
        setLibrary((prev) => [...added, ...prev]);
        showToast(`Imported ${added.length} ${added.length === 1 ? 'file' : 'files'}`);
      } else {
        showToast('Select a video or audio file to import');
      }
    },
    [showToast]
  );

  const handlePlayLibraryId = useCallback(
    (libraryId: string) => {
      const found = library.find((item) => item.id === libraryId);
      if (found) {
        setPlayingItem(found);
      } else {
        showToast('File was removed from the offline library');
      }
    },
    [library, showToast]
  );

  const activeDownloadsCount = useMemo(
    () => tasks.filter((t) => t.status === 'downloading' || t.status === 'queued').length,
    [tasks]
  );

  const navItems: Array<{id: NavTab; label: string; icon: typeof Home; count?: number}> = [
    {id: 'home', label: 'Home', icon: Home},
    {id: 'queue', label: 'Queue', icon: Download, count: activeDownloadsCount},
    {id: 'library', label: 'Library', icon: FolderOpen, count: library.length},
    {id: 'android', label: 'Android app', icon: Smartphone},
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F7F9] text-[#111318] dark:bg-[#0B0D11] dark:text-[#F3F4F6]">
      <header className="sticky top-0 z-30 h-[56px] border-b border-slate-200 bg-[#F6F7F9]/90 backdrop-blur-md md:h-16 dark:border-[#1B212C] dark:bg-[#0B0D11]/90">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white cursor-pointer"
          >
            ClipPocket
          </button>

          <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <span>
                    {item.label}
                    {item.id === 'queue' && item.count ? ` (${item.count})` : ''}
                  </span>
                  {isActive && (
                    <span className="absolute inset-x-0 -bottom-[19px] h-0.5 bg-amber-500" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <PWAInstallButton onOpenGuide={() => setActiveTab('android')} />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-7 sm:px-6 sm:pt-10 md:pb-14">
        {activeTab === 'home' && (
          <HomeView
            inspected={inspected}
            inspecting={inspecting}
            inspectError={inspectError}
            defaultDestination={settings.defaultDestination}
            recentTasks={tasks}
            onInspect={inspectUrl}
            onClearInspected={() => {
              setInspected(null);
              setInspectError(null);
            }}
            onStartDownload={handleStartDownload}
            onQueueBatch={handleQueueBatch}
            onNavigate={setActiveTab}
            onPlayLibraryId={handlePlayLibraryId}
          />
        )}

        {activeTab === 'queue' && (
          <QueueView
            tasks={tasks}
            onCancel={handleCancelTask}
            onRetry={handleRetryTask}
            onRemove={handleRemoveTask}
            onClearFinished={handleClearFinished}
            onPlayLibraryId={handlePlayLibraryId}
            onGoHome={() => setActiveTab('home')}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView
            items={library}
            onPlay={setPlayingItem}
            onExport={handleExportLibraryItem}
            onDelete={handleDeleteLibraryItem}
            onClearAll={handleClearAllLibrary}
            onImportFiles={handleImportFiles}
            onGoHome={() => setActiveTab('home')}
          />
        )}

        {activeTab === 'android' && (
          <AndroidAppView settings={settings} onUpdateSettings={updateSettings} />
        )}
      </main>

      <footer className="hidden border-t border-slate-200 py-6 md:block dark:border-[#1B212C]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 text-xs text-slate-500 dark:text-slate-400">
          <span>ClipPocket · Ad-free direct media saver</span>
          <span>Only download files you own or have permission to save</span>
        </div>
      </footer>

      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden dark:border-[#1B212C] dark:bg-[#0E1117]/95"
      >
        <div className="grid h-[58px] grid-cols-4 items-center pb-safe">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon size={20} strokeWidth={isActive ? 2.25 : 1.75} />
                <span className="text-[11px] font-medium whitespace-nowrap">
                  {item.id === 'android' ? 'Android' : item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-[70px] left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500 px-3.5 py-2 text-xs font-semibold text-[#0B0D11] shadow-lg md:bottom-4"
        >
          <WifiOff size={14} />
          <span>Offline · Saved library remains playable</span>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[70px] right-4 z-50 max-w-xs truncate rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg md:bottom-5 dark:border-[#2C3546] dark:bg-[#1B2230]"
        >
          {toast}
        </div>
      )}

      <MediaPlayerModal
        item={playingItem}
        onClose={() => setPlayingItem(null)}
        onExport={handleExportLibraryItem}
        onDelete={handleDeleteLibraryItem}
      />
    </div>
  );
}
