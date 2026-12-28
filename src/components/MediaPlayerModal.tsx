import {Download, Music, Repeat, Trash2, X} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {formatBytes, formatMediaExtension, formatRelativeDate} from '../lib/mediaUtils';
import {getMediaBlob} from '../lib/offlineDb';
import type {LibraryItem} from '../types';
import {MediaThumbnail} from './MediaThumbnail';

interface MediaPlayerModalProps {
  item: LibraryItem | null;
  onClose: () => void;
  onExport: (item: LibraryItem) => void;
  onDelete: (item: LibraryItem) => void;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export function MediaPlayerModal({item, onClose, onExport, onDelete}: MediaPlayerModalProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!item) {
      setObjectUrl(null);
      setLoadError(null);
      setConfirmDelete(false);
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    setLoadError(null);
    setConfirmDelete(false);
    setSpeed(1);

    getMediaBlob(item.id)
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setLoadError('This file is no longer in offline browser storage.');
          return;
        }
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) {
          setLoadError('Could not open this offline file.');
        }
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [item]);

  useEffect(() => {
    if (mediaRef.current) {
      mediaRef.current.playbackRate = speed;
    }
  }, [speed, objectUrl]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const ext = formatMediaExtension(item.filename, item.contentType);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 sm:rounded-2xl dark:border-[#232A36] dark:bg-[#131720] dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-[#202632]">
          <div className="min-w-0">
            <h2 id="player-title" className="truncate font-display text-base font-semibold sm:text-lg">
              {item.filename}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span>{ext}</span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono tabular-nums">{formatBytes(item.sizeBytes)}</span>
              <span aria-hidden="true"> · </span>
              <span>Saved {formatRelativeDate(item.savedAt)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player"
            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1C222E] dark:hover:text-white cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-950">
          {loadError ? (
            <div className="flex min-h-[240px] items-center justify-center p-8 text-center text-sm text-rose-300">
              {loadError}
            </div>
          ) : !objectUrl ? (
            <div className="flex min-h-[240px] items-center justify-center p-8 text-sm text-slate-400">
              Loading offline media...
            </div>
          ) : item.mediaType === 'video' ? (
            <video
              ref={(el) => {
                mediaRef.current = el;
              }}
              src={objectUrl}
              controls
              autoPlay
              loop={loop}
              playsInline
              className="mx-auto max-h-[58vh] w-full bg-black"
            />
          ) : (
            <div className="flex flex-col items-center gap-6 px-6 py-10">
              <div className="h-40 w-40 overflow-hidden rounded-2xl border border-white/10">
                {item.thumbnail ? (
                  <MediaThumbnail
                    src={item.thumbnail}
                    alt={item.filename}
                    mediaType="audio"
                    className="h-full w-full"
                    iconSize={40}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#181E29] text-amber-400">
                    <Music size={40} />
                  </div>
                )}
              </div>
              <audio
                ref={(el) => {
                  mediaRef.current = el;
                }}
                src={objectUrl}
                controls
                autoPlay
                loop={loop}
                className="w-full max-w-md"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 pb-safe sm:pb-3.5 dark:border-[#202632]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-lg bg-slate-100 p-1 dark:bg-[#1B212C]">
              {SPEEDS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSpeed(value)}
                  className={`min-h-[36px] rounded-md px-2.5 text-xs font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    speed === value
                      ? 'bg-white font-medium text-slate-900 shadow-xs dark:bg-[#2A3344] dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {value}×
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setLoop((prev) => !prev)}
              aria-pressed={loop}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                loop
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1B212C]'
              }`}
            >
              <Repeat size={14} />
              <span>Loop</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onExport(item)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 dark:bg-amber-500 dark:font-semibold dark:text-[#0B0D11] dark:hover:bg-amber-400 cursor-pointer"
            >
              <Download size={14} />
              <span>Save to device</span>
            </button>
            {confirmDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(item);
                  onClose();
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-medium text-white transition-colors hover:bg-rose-500 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Confirm delete
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete offline file"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
