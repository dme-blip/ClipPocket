export type MediaKind = 'video' | 'audio';

export type SaveDestination = 'device' | 'offline';

export type NavTab = 'home' | 'queue' | 'library' | 'android';

export interface InspectedMedia {
  url: string;
  filename: string;
  contentType: string;
  mediaType: MediaKind;
  sizeBytes: number | null;
  acceptRanges: boolean;
  host: string;
  thumbnail?: string;
}

export type DownloadStatus = 'queued' | 'downloading' | 'completed' | 'canceled' | 'failed';

export interface DownloadTask {
  id: string;
  url: string;
  filename: string;
  contentType: string;
  mediaType: MediaKind;
  destination: SaveDestination;
  totalBytes: number | null;
  receivedBytes: number;
  speedBps: number;
  status: DownloadStatus;
  error?: string;
  createdAt: number;
  completedAt?: number;
  libraryItemId?: string;
  thumbnail?: string;
}

export interface LibraryItem {
  id: string;
  filename: string;
  sourceUrl: string;
  contentType: string;
  mediaType: MediaKind;
  sizeBytes: number;
  savedAt: number;
  thumbnail?: string;
}

export interface SampleClip {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  filename: string;
  mediaType: MediaKind;
  contentType: string;
  duration: string;
  resolution: string;
  sizeLabel: string;
  thumbnail: string;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  maxConcurrent: number;
  defaultDestination: SaveDestination;
}
