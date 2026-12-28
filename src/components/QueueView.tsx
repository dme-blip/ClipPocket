import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Play,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {
  formatBytes,
  formatMediaExtension,
  formatRelativeDate,
  formatSpeed,
} from '../lib/mediaUtils';
import type {DownloadTask} from '../types';
import {MediaThumbnail} from './MediaThumbnail';

interface QueueViewProps {
  tasks: DownloadTask[];
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onRemove: (id: string) => void;
  onClearFinished: () => void;
  onPlayLibraryId: (libraryId: string) => void;
  onGoHome: () => void;
}

type QueueFilter = 'all' | 'active' | 'completed' | 'issues';

export function QueueView({
  tasks,
  onCancel,
  onRetry,
  onRemove,
  onClearFinished,
  onPlayLibraryId,
  onGoHome,
}: QueueViewProps) {
  const [filter, setFilter] = useState<QueueFilter>('all');

  const counts = useMemo(() => {
    let active = 0;
    let completed = 0;
    let issues = 0;
    for (const task of tasks) {
      if (task.status === 'queued' || task.status === 'downloading') active += 1;
      else if (task.status === 'completed') completed += 1;
      else issues += 1;
    }
    return {all: tasks.length, active, completed, issues};
  }, [tasks]);

  const visibleTasks = useMemo(() => {
    if (filter === 'active') {
      return tasks.filter((t) => t.status === 'queued' || t.status === 'downloading');
    }
    if (filter === 'completed') {
      return tasks.filter((t) => t.status === 'completed');
    }
    if (filter === 'issues') {
      return tasks.filter((t) => t.status === 'failed' || t.status === 'canceled');
    }
    return tasks;
  }, [tasks, filter]);

  const hasFinished = counts.completed + counts.issues > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            Download queue
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            <span className="font-mono tabular-nums">{counts.active}</span> active
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">{counts.completed}</span> completed
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">{counts.issues}</span> stopped
          </p>
        </div>

        {hasFinished && (
          <button
            type="button"
            onClick={onClearFinished}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-[#283040] dark:text-slate-200 dark:hover:bg-[#1B212C] cursor-pointer"
          >
            Clear finished
          </button>
        )}
      </div>

      <div className="inline-flex max-w-full overflow-x-auto rounded-xl bg-slate-100 p-1 dark:bg-[#161B25]">
        {(
          [
            {id: 'all', label: `All (${counts.all})`},
            {id: 'active', label: `Active (${counts.active})`},
            {id: 'completed', label: `Completed (${counts.completed})`},
            {id: 'issues', label: `Stopped (${counts.issues})`},
          ] as Array<{id: QueueFilter; label: string}>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[40px] rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === tab.id
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#252E3F] dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {visibleTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center dark:border-[#1E2430] dark:bg-[#131720]">
          <p className="text-base font-medium text-slate-900 dark:text-white">
            {tasks.length === 0 ? 'Your download queue is empty' : 'No transfers match this filter'}
          </p>
          <p className="mt-1.5 max-w-sm text-sm text-slate-600 dark:text-slate-400">
            {tasks.length === 0
              ? 'Paste a direct media link or pick an open sample clip to start saving.'
              : 'Switch to another tab to view your remaining downloads.'}
          </p>
          {tasks.length === 0 && (
            <button
              type="button"
              onClick={onGoHome}
              className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-amber-500 px-5 text-sm font-semibold text-[#0B0D11] transition-colors hover:bg-amber-400 cursor-pointer"
            >
              Add a link
            </button>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:divide-[#1E2430] dark:border-[#1E2430] dark:bg-[#131720]">
          {visibleTasks.map((task) => {
            const hasTotal = task.totalBytes !== null && task.totalBytes > 0;
            const percent = hasTotal
              ? Math.min(100, Math.round((task.receivedBytes / task.totalBytes!) * 100))
              : task.status === 'completed'
                ? 100
                : 0;

            return (
              <li key={task.id} className="p-4 sm:p-5">
                <div className="flex items-start gap-4">
                  <MediaThumbnail
                    src={task.thumbnail}
                    alt={task.filename}
                    mediaType={task.mediaType}
                    className="h-14 w-20 shrink-0 rounded-xl"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 sm:text-base dark:text-white">
                          {task.filename}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span>{formatMediaExtension(task.filename, task.contentType)}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{task.destination === 'offline' ? 'Offline library' : 'Device downloads'}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{formatRelativeDate(task.completedAt ?? task.createdAt)}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        {task.status === 'completed' && task.libraryItemId && (
                          <button
                            type="button"
                            onClick={() => onPlayLibraryId(task.libraryItemId!)}
                            aria-label={`Play ${task.filename}`}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-500/25 whitespace-nowrap shrink-0 dark:text-amber-300 cursor-pointer"
                          >
                            <Play size={14} />
                            <span>Play</span>
                          </button>
                        )}
                        {(task.status === 'downloading' || task.status === 'queued') && (
                          <button
                            type="button"
                            onClick={() => onCancel(task.id)}
                            aria-label={`Cancel ${task.filename}`}
                            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1E2533] dark:hover:text-white cursor-pointer"
                          >
                            <X size={16} />
                          </button>
                        )}
                        {(task.status === 'failed' || task.status === 'canceled') && (
                          <button
                            type="button"
                            onClick={() => onRetry(task.id)}
                            aria-label={`Retry ${task.filename}`}
                            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#1E2533] dark:hover:text-white cursor-pointer"
                          >
                            <RotateCw size={16} />
                          </button>
                        )}
                        {task.status !== 'downloading' && (
                          <button
                            type="button"
                            onClick={() => onRemove(task.id)}
                            aria-label={`Remove ${task.filename}`}
                            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-500/10 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </div>

                    {task.status === 'downloading' && (
                      <div className="mt-3 space-y-1.5">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1E2533]">
                          <div
                            className="h-full rounded-full bg-amber-500 transition-all duration-150"
                            style={{width: hasTotal ? `${percent}%` : '45%'}}
                          />
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-mono tabular-nums">
                            {formatBytes(task.receivedBytes)}
                            {hasTotal ? ` / ${formatBytes(task.totalBytes)}` : ''}
                            {hasTotal ? ` · ${percent}%` : ''}
                          </span>
                          <span className="font-mono tabular-nums">{formatSpeed(task.speedBps)}</span>
                        </div>
                      </div>
                    )}

                    {task.status === 'queued' && (
                      <p className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <Clock size={14} />
                        <span>Waiting for an open slot</span>
                      </p>
                    )}

                    {task.status === 'completed' && (
                      <p className="mt-2.5 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 size={14} />
                        <span>
                          Completed ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatBytes(task.totalBytes ?? task.receivedBytes)}
                          </span>
                        </span>
                      </p>
                    )}

                    {task.status === 'canceled' && (
                      <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                        Canceled by user
                      </p>
                    )}

                    {task.status === 'failed' && (
                      <p className="mt-2.5 flex items-start gap-1.5 text-xs text-rose-700 dark:text-rose-400">
                        <AlertCircle size={14} className="mt-0.5 shrink-0" />
                        <span>{task.error || 'Download failed.'}</span>
                      </p>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
