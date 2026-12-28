import {Download, FolderUp, Play, Search, Trash2} from 'lucide-react';
import {useMemo, useRef, useState} from 'react';
import {formatBytes, formatMediaExtension, formatRelativeDate} from '../lib/mediaUtils';
import type {LibraryItem} from '../types';
import {MediaThumbnail} from './MediaThumbnail';

interface LibraryViewProps {
  items: LibraryItem[];
  onPlay: (item: LibraryItem) => void;
  onExport: (item: LibraryItem) => void;
  onDelete: (item: LibraryItem) => void;
  onClearAll: () => void;
  onImportFiles: (files: FileList) => void;
  onGoHome: () => void;
}

type MediaFilter = 'all' | 'video' | 'audio';
type SortOption = 'newest' | 'name' | 'largest';

export function LibraryView({
  items,
  onPlay,
  onExport,
  onDelete,
  onClearAll,
  onImportFiles,
  onGoHome,
}: LibraryViewProps) {
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortOption>('newest');
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const totalBytes = useMemo(
    () => items.reduce((sum, item) => sum + (item.sizeBytes || 0), 0),
    [items]
  );

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (filter !== 'all' && item.mediaType !== filter) return false;
      if (query && !item.filename.toLowerCase().includes(query)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'name') return a.filename.localeCompare(b.filename);
      if (sort === 'largest') return b.sizeBytes - a.sizeBytes;
      return b.savedAt - a.savedAt;
    });
  }, [items, filter, search, sort]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Offline library
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            <span className="font-mono tabular-nums">{items.length}</span>{' '}
            {items.length === 1 ? 'file' : 'files'}
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">{formatBytes(totalBytes)}</span> stored on this
            device
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,audio/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onImportFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-[#283040] dark:bg-[#131720] dark:text-slate-200 dark:hover:bg-[#1B212C] cursor-pointer"
          >
            <FolderUp size={16} />
            <span>Import file</span>
          </button>

          {items.length > 0 &&
            (confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="inline-flex min-h-[44px] items-center rounded-xl bg-rose-600 px-4 text-sm font-medium text-white transition-colors hover:bg-rose-500 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="inline-flex min-h-[44px] items-center rounded-xl px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:text-slate-300 dark:hover:bg-[#1B212C] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-[#283040] dark:text-slate-200 dark:hover:bg-[#1B212C] cursor-pointer"
              >
                <Trash2 size={15} />
                <span>Clear all</span>
              </button>
            ))}
        </div>
      </div>

      {items.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 self-start dark:bg-[#161B25]">
            {(
              [
                {id: 'all', label: 'All'},
                {id: 'video', label: 'Video'},
                {id: 'audio', label: 'Audio'},
              ] as Array<{id: MediaFilter; label: string}>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[40px] rounded-lg px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#252E3F] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-1 items-center gap-2.5 sm:max-w-md sm:justify-end">
            <div className="relative flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <label htmlFor="library-search" className="sr-only">
                Search offline library
              </label>
              <input
                id="library-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search saved files"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-[#283040] dark:bg-[#131720] dark:text-white dark:placeholder:text-slate-500"
              />
            </div>

            <label htmlFor="library-sort" className="sr-only">
              Sort saved files
            </label>
            <select
              id="library-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortOption)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-amber-500 focus:outline-none dark:border-[#283040] dark:bg-[#131720] dark:text-slate-100"
            >
              <option value="newest">Newest</option>
              <option value="name">Name</option>
              <option value="largest">Largest</option>
            </select>
          </div>
        </div>
      )}

      {filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-[#1E2430] dark:bg-[#131720]">
          <p className="text-base font-medium text-slate-900 dark:text-white">
            {items.length === 0 ? 'No offline files saved yet' : 'No matching files'}
          </p>
          <p className="mt-1.5 max-w-sm text-sm text-slate-600 dark:text-slate-400">
            {items.length === 0
              ? 'Save any video or audio file for offline playback, or import an existing file from your device.'
              : 'Try a different search term or filter.'}
          </p>
          {items.length === 0 && (
            <button
              type="button"
              onClick={onGoHome}
              className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-amber-500 px-5 text-sm font-semibold text-[#0B0D11] transition-colors hover:bg-amber-400 cursor-pointer"
            >
              Browse & download
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <article
              key={item.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[#1E2430] dark:bg-[#131720]"
            >
              <button
                type="button"
                onClick={() => onPlay(item)}
                className="relative aspect-video w-full overflow-hidden bg-slate-900 text-left cursor-pointer"
                aria-label={`Play ${item.filename}`}
              >
                <MediaThumbnail
                  src={item.thumbnail}
                  alt={item.filename}
                  mediaType={item.mediaType}
                  className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                  iconSize={28}
                />
                <div className="pointer-events-none absolute inset-0 bg-black/25 transition-colors group-hover:bg-black/40" />
                <span className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-amber-500 text-[#0B0D11] shadow-md transition-transform group-hover:scale-105">
                  <Play size={20} className="ml-0.5 fill-current" />
                </span>
              </button>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {item.filename}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>{formatMediaExtension(item.filename, item.contentType)}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">{formatBytes(item.sizeBytes)}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{formatRelativeDate(item.savedAt)}</span>
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-[#1E2430]">
                  <button
                    type="button"
                    onClick={() => onPlay(item)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-amber-700 transition-colors hover:bg-amber-500/10 whitespace-nowrap shrink-0 dark:text-amber-400 cursor-pointer"
                  >
                    <Play size={14} />
                    <span>Play</span>
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onExport(item)}
                      aria-label={`Save ${item.filename} to device`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-[#1E2533] dark:hover:text-white cursor-pointer"
                    >
                      <Download size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item)}
                      aria-label={`Delete ${item.filename}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
