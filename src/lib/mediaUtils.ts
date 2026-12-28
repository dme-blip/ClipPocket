export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes) || bytes < 0) {
    return 'Unknown size';
  }
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  return `${value >= 100 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatSpeed(bps: number): string {
  if (!bps || bps <= 0) return '0 KB/s';
  return `${formatBytes(bps)}/s`;
}

export function formatRelativeDate(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatMediaExtension(filename: string, contentType: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot !== -1 && dot < filename.length - 1) {
    return filename.slice(dot + 1).toUpperCase().slice(0, 5);
  }
  const slash = contentType.indexOf('/');
  if (slash !== -1) {
    const sub = contentType.slice(slash + 1).split(';')[0].toUpperCase();
    return sub === 'MPEG' ? 'MP3' : sub.slice(0, 5);
  }
  return 'FILE';
}

const RESTRICTED_HOST_HINTS: Array<{pattern: RegExp; name: string}> = [
  {pattern: /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i, name: 'YouTube'},
  {pattern: /(^|\.)(instagram\.com|instagr\.am)$/i, name: 'Instagram'},
  {pattern: /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/i, name: 'Facebook'},
  {pattern: /(^|\.)(tiktok\.com)$/i, name: 'TikTok'},
  {pattern: /(^|\.)(twitter\.com|x\.com)$/i, name: 'X'},
  {pattern: /(^|\.)(netflix\.com|disneyplus\.com|primevideo\.com|hulu\.com|spotify\.com)$/i, name: 'this streaming platform'},
];

export function detectRestrictedPlatform(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('/samples/')) return null;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const match = RESTRICTED_HOST_HINTS.find((entry) => entry.pattern.test(host));
    return match ? match.name : null;
  } catch {
    return null;
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
}

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
