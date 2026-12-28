import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {Readable} from 'node:stream';
import {fileURLToPath} from 'node:url';
import express from 'express';
import type {NextFunction, Request, Response} from 'express';
import JSZip from 'jszip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_URL_LENGTH = 2048;
const MAX_REDIRECTS = 5;
const MAX_DOWNLOAD_BYTES = 250 * 1024 * 1024; // 250 MB

const RESTRICTED_PLATFORMS: Array<{pattern: RegExp; label: string}> = [
  {pattern: /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/i, label: 'YouTube'},
  {pattern: /(^|\.)(instagram\.com|instagr\.am)$/i, label: 'Instagram'},
  {pattern: /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/i, label: 'Facebook'},
  {pattern: /(^|\.)(tiktok\.com)$/i, label: 'TikTok'},
  {pattern: /(^|\.)(twitter\.com|x\.com)$/i, label: 'X (Twitter)'},
  {pattern: /(^|\.)(netflix\.com|disneyplus\.com|primevideo\.com|hulu\.com|max\.com|spotify\.com)$/i, label: 'this streaming service'},
  {pattern: /(^|\.)(vimeo\.com|twitch\.tv|dailymotion\.com)$/i, label: 'this video platform'},
];

const MEDIA_EXTENSIONS: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.ogv': 'video/ogg',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.flac': 'audio/flac',
};

const rateBucket = new Map<string, {count: number; resetAt: number}>();

function rateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'local';
  const now = Date.now();
  const entry = rateBucket.get(key);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(key, {count: 1, resetAt: now + 60_000});
    next();
    return;
  }
  if (entry.count >= 60) {
    res.status(429).json({error: 'Too many requests. Please wait a minute and try again.'});
    return;
  }
  entry.count += 1;
  next();
}

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateIP(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) {
    return isPrivateIPv4(ip);
  }
  if (kind === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (/^fe[89ab]/.test(normalized)) return true; // link-local
    if (normalized.startsWith('ff')) return true; // multicast
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice(7);
      if (net.isIP(mapped) === 4) {
        return isPrivateIPv4(mapped);
      }
      const hexParts = mapped.split(':');
      if (hexParts.length === 2) {
        const hi = Number.parseInt(hexParts[0], 16);
        const lo = Number.parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
          return isPrivateIPv4(ipv4);
        }
      }
      return true;
    }
    return false;
  }
  return true;
}

function sanitizeFilename(raw: string, fallbackExt = '.mp4'): string {
  const base = raw
    .split(/[\\/]/)
    .pop()
    ?.replace(/[\r\n\0"<>:|?*]/g, '')
    .trim() || 'media';
  const safe = base.replace(/[^a-zA-Z0-9._\-\s()[\]]/g, '_').slice(0, 110).trim();
  if (!safe || safe === '.' || safe === '..') {
    return `media${fallbackExt}`;
  }
  return safe;
}

function getExtensionFromPath(pathname: string): string {
  const ext = path.extname(pathname).toLowerCase();
  return MEDIA_EXTENSIONS[ext] ? ext : '';
}

function extensionForMime(mime: string): string {
  const clean = mime.split(';')[0].trim().toLowerCase();
  for (const [ext, val] of Object.entries(MEDIA_EXTENSIONS)) {
    if (val === clean) return ext;
  }
  if (clean.startsWith('audio/')) return '.mp3';
  return '.mp4';
}

function parseContentDispositionFilename(header: string | null): string | null {
  if (!header) return null;
  const starMatch = header.match(/filename\*=UTF-8''([^;\s]+)/i);
  if (starMatch?.[1]) {
    try {
      return decodeURIComponent(starMatch[1]);
    } catch {
      return starMatch[1];
    }
  }
  const plainMatch = header.match(/filename="?([^";\r\n]+)"?/i);
  return plainMatch?.[1] || null;
}

function isAllowedMediaContentType(contentType: string, pathname: string): string | null {
  const clean = contentType.split(';')[0].trim().toLowerCase();
  if (clean.startsWith('video/') || clean.startsWith('audio/')) {
    return clean;
  }
  if (clean === 'application/octet-stream' || clean === 'binary/octet-stream' || clean === '') {
    const ext = getExtensionFromPath(pathname);
    if (ext) {
      return MEDIA_EXTENSIONS[ext];
    }
  }
  return null;
}

function getSamplesDir(): string {
  const distSamples = path.resolve(__dirname, 'dist', 'samples');
  if (IS_PROD && fs.existsSync(distSamples)) {
    return distSamples;
  }
  return path.resolve(__dirname, 'public', 'samples');
}

function resolveLocalSample(rawUrl: string): {filePath: string; filename: string; mime: string} | null {
  if (!rawUrl.startsWith('/samples/')) return null;
  const requestedName = rawUrl.slice('/samples/'.length);
  if (!requestedName || requestedName.includes('/') || requestedName.includes('\\')) {
    return null;
  }
  const samplesDir = getSamplesDir();
  const resolved = path.resolve(samplesDir, requestedName);
  if (!resolved.startsWith(samplesDir + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolved)) {
    return null;
  }
  const ext = getExtensionFromPath(resolved);
  if (!ext) return null;
  return {filePath: resolved, filename: path.basename(resolved), mime: MEDIA_EXTENSIONS[ext]};
}

async function validatePublicUrl(rawUrl: string): Promise<URL> {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    throw new Error('Please paste a direct video or audio link.');
  }
  if (rawUrl.length > MAX_URL_LENGTH) {
    throw new Error('The link is too long. Please use a shorter direct URL.');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('That does not look like a valid web address.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http and https media links are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Links containing embedded credentials are not supported.');
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new Error('Only standard web ports (80 and 443) are allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Private or local network addresses cannot be downloaded.');
  }

  for (const platform of RESTRICTED_PLATFORMS) {
    if (platform.pattern.test(host)) {
      throw new Error(
        `ClipPocket cannot download directly from ${platform.label}. It only supports direct media file links (.mp4, .webm, .mp3, etc.) that you own or have permission to save.`
      );
    }
  }

  if (net.isIP(host)) {
    if (isPrivateIP(host)) {
      throw new Error('Private or local network addresses cannot be downloaded.');
    }
    return parsed;
  }

  let records: Array<{address: string}>;
  try {
    records = await dns.lookup(host, {all: true, verbatim: true});
  } catch {
    throw new Error('Could not resolve that domain. Please check the link and try again.');
  }

  if (records.length === 0 || records.some((r) => isPrivateIP(r.address))) {
    throw new Error('That host resolves to a restricted network address.');
  }

  return parsed;
}

async function fetchWithValidatedRedirects(
  initialUrl: string,
  method: 'HEAD' | 'GET',
  signal: AbortSignal,
  extraHeaders?: Record<string, string>
): Promise<{response: globalThis.Response; finalUrl: URL}> {
  let currentUrl = await validatePublicUrl(initialUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetch(currentUrl.toString(), {
      method,
      redirect: 'manual',
      signal,
      headers: {
        'User-Agent': 'ClipPocket/1.0 (+direct-media-saver)',
        Accept: 'video/*, audio/*, application/octet-stream;q=0.9',
        ...extraHeaders,
      },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('The server returned an incomplete redirect.');
      }
      if (hop === MAX_REDIRECTS) {
        throw new Error('Too many redirects while following this link.');
      }
      const nextRaw = new URL(location, currentUrl).toString();
      currentUrl = await validatePublicUrl(nextRaw);
      continue;
    }

    return {response, finalUrl: currentUrl};
  }

  throw new Error('Too many redirects while following this link.');
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({limit: '16kb'}));

  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  const PROJECT_ROOT = path.resolve(__dirname);
  const EXPORT_FILES = [
    'package.json',
    'tsconfig.json',
    'vite.config.ts',
    'index.html',
    'metadata.json',
    'capacitor.config.json',
    'ANDROID_BUILD.md',
    'server.ts',
    '.github/workflows/build-apk.yml',
  ];
  const EXPORT_DIRS = ['src', 'public', 'dist', 'android'];
  const SKIP_NAMES = new Set(['node_modules', '.git', '.gradle', '.idea', 'local.properties', '.DS_Store']);

  let cachedZipBuffer: Buffer | null = null;

  function addDirectoryToZip(zip: JSZip, dirPath: string, zipPrefix: string): void {
    const entries = fs.readdirSync(dirPath, {withFileTypes: true});
    for (const entry of entries) {
      if (SKIP_NAMES.has(entry.name) || entry.name.startsWith('.env')) {
        continue;
      }
      const absPath = path.resolve(dirPath, entry.name);
      if (!absPath.startsWith(PROJECT_ROOT + path.sep)) {
        continue;
      }
      const zipPath = `${zipPrefix}/${entry.name}`;
      if (entry.isDirectory()) {
        if (entry.name === 'build' && zipPrefix.startsWith('android')) {
          continue;
        }
        addDirectoryToZip(zip, absPath, zipPath);
      } else if (entry.isFile()) {
        const data = fs.readFileSync(absPath);
        const options = zipPath === 'android/gradlew' ? {unixPermissions: '755'} : undefined;
        zip.file(zipPath, data, options);
      }
    }
  }

  async function buildAndroidProjectZip(): Promise<Buffer> {
    if (cachedZipBuffer) {
      return cachedZipBuffer;
    }
    const zip = new JSZip();
    for (const relPath of EXPORT_FILES) {
      const absPath = path.resolve(PROJECT_ROOT, relPath);
      if (absPath.startsWith(PROJECT_ROOT + path.sep) && fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
        zip.file(relPath, fs.readFileSync(absPath));
      }
    }
    for (const relDir of EXPORT_DIRS) {
      const absDir = path.resolve(PROJECT_ROOT, relDir);
      if (absDir.startsWith(PROJECT_ROOT + path.sep) && fs.existsSync(absDir) && fs.statSync(absDir).isDirectory()) {
        addDirectoryToZip(zip, absDir, relDir);
      }
    }
    const buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: {level: 6},
      platform: 'UNIX',
    });
    cachedZipBuffer = buffer;
    return buffer;
  }

  app.get('/api/android-project.zip', rateLimit, async (_req: Request, res: Response) => {
    try {
      const androidDir = path.resolve(PROJECT_ROOT, 'android');
      if (!fs.existsSync(androidDir)) {
        res.status(404).json({error: 'Capacitor Android project is not generated yet.'});
        return;
      }
      const buffer = await buildAndroidProjectZip();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Length', String(buffer.length));
      res.setHeader('Content-Disposition', 'attachment; filename="ClipPocket-Android-Capacitor.zip"');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch {
      res.status(500).json({error: 'Failed to package the Android project archive.'});
    }
  });

  app.post('/api/inspect', rateLimit, async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';

    const localSample = resolveLocalSample(rawUrl);
    if (localSample) {
      const stat = fs.statSync(localSample.filePath);
      res.json({
        url: rawUrl,
        filename: localSample.filename,
        contentType: localSample.mime,
        mediaType: localSample.mime.startsWith('audio/') ? 'audio' : 'video',
        sizeBytes: stat.size,
        acceptRanges: true,
        host: 'Built-in open sample',
      });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);

    try {
      let result = await fetchWithValidatedRedirects(rawUrl, 'HEAD', controller.signal);

      if (result.response.status === 405 || result.response.status === 403 || result.response.status === 501) {
        result = await fetchWithValidatedRedirects(rawUrl, 'GET', controller.signal, {
          Range: 'bytes=0-0',
        });
      }

      const {response, finalUrl} = result;
      if (!response.ok && response.status !== 206) {
        res.status(400).json({
          error: `The host returned status ${response.status}. Make sure the file is publicly accessible.`,
        });
        return;
      }

      const rawType = response.headers.get('content-type') || '';
      const allowedMime = isAllowedMediaContentType(rawType, finalUrl.pathname);
      if (!allowedMime) {
        res.status(400).json({
          error:
            'This link points to a web page instead of a direct video or audio file. Paste a direct link ending in .mp4, .webm, .mp3, .m4a, or .wav.',
        });
        return;
      }

      let sizeBytes: number | null = null;
      const contentRange = response.headers.get('content-range');
      if (contentRange) {
        const match = contentRange.match(/\/(\d+)$/);
        if (match?.[1]) {
          sizeBytes = Number(match[1]);
        }
      }
      if (sizeBytes === null) {
        const contentLength = response.headers.get('content-length');
        if (contentLength && /^\d+$/.test(contentLength)) {
          sizeBytes = Number(contentLength);
        }
      }

      if (sizeBytes !== null && sizeBytes > MAX_DOWNLOAD_BYTES) {
        res.status(400).json({
          error: 'This file exceeds the 250 MB maximum download size.',
        });
        return;
      }

      const cdName = parseContentDispositionFilename(response.headers.get('content-disposition'));
      let pathName = 'media';
      try {
        pathName = decodeURIComponent(path.basename(finalUrl.pathname)) || 'media';
      } catch {
        pathName = path.basename(finalUrl.pathname) || 'media';
      }

      const fallbackExt = extensionForMime(allowedMime);
      let filename = sanitizeFilename(cdName || pathName, fallbackExt);
      if (!path.extname(filename)) {
        filename = `${filename}${fallbackExt}`;
      }

      await response.body?.cancel().catch(() => {});

      res.json({
        url: finalUrl.toString(),
        filename,
        contentType: allowedMime,
        mediaType: allowedMime.startsWith('audio/') ? 'audio' : 'video',
        sizeBytes,
        acceptRanges: (response.headers.get('accept-ranges') || '').toLowerCase() === 'bytes' || response.status === 206,
        host: finalUrl.hostname,
      });
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        res.status(504).json({error: 'Timed out while inspecting that link.'});
        return;
      }
      const message = err instanceof Error ? err.message : 'Unable to inspect that link.';
      res.status(400).json({error: message});
    } finally {
      clearTimeout(timer);
    }
  });

  app.get('/api/download', rateLimit, async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const requestedName = typeof req.query.filename === 'string' ? req.query.filename : '';

    const localSample = resolveLocalSample(rawUrl);
    if (localSample) {
      const stat = fs.statSync(localSample.filePath);
      const safeName = sanitizeFilename(requestedName || localSample.filename, path.extname(localSample.filename));
      res.setHeader('Content-Type', localSample.mime);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      const stream = fs.createReadStream(localSample.filePath);
      stream.pipe(res);
      return;
    }

    const controller = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    });

    try {
      const {response, finalUrl} = await fetchWithValidatedRedirects(rawUrl, 'GET', controller.signal);

      if (!response.ok || !response.body) {
        res.status(400).json({error: `Could not download file (status ${response.status}).`});
        return;
      }

      const rawType = response.headers.get('content-type') || '';
      const allowedMime = isAllowedMediaContentType(rawType, finalUrl.pathname);
      if (!allowedMime) {
        await response.body.cancel().catch(() => {});
        res.status(400).json({error: 'Only direct video and audio files can be downloaded.'});
        return;
      }

      const contentLength = response.headers.get('content-length');
      if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > MAX_DOWNLOAD_BYTES) {
        await response.body.cancel().catch(() => {});
        res.status(400).json({error: 'This file exceeds the 250 MB maximum download size.'});
        return;
      }

      const fallbackExt = extensionForMime(allowedMime);
      const cdName = parseContentDispositionFilename(response.headers.get('content-disposition'));
      const rawBase = requestedName || cdName || path.basename(finalUrl.pathname) || `media${fallbackExt}`;
      let safeName = sanitizeFilename(rawBase, fallbackExt);
      if (!path.extname(safeName)) {
        safeName = `${safeName}${fallbackExt}`;
      }

      res.setHeader('Content-Type', allowedMime);
      if (contentLength && /^\d+$/.test(contentLength)) {
        res.setHeader('Content-Length', contentLength);
      }
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');

      const nodeStream = Readable.fromWeb(response.body as never);
      let transferred = 0;

      nodeStream.on('data', (chunk: Buffer) => {
        transferred += chunk.length;
        if (transferred > MAX_DOWNLOAD_BYTES) {
          controller.abort();
          nodeStream.destroy(new Error('File size limit exceeded'));
        }
      });

      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).json({error: 'Stream interrupted during download.'});
        } else {
          res.end();
        }
      });

      nodeStream.pipe(res);
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        if (!res.headersSent) {
          res.status(499).json({error: 'Download canceled.'});
        }
        return;
      }
      if (!res.headersSent) {
        const message = err instanceof Error ? err.message : 'Unable to start download.';
        res.status(400).json({error: message});
      } else {
        res.end();
      }
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClipPocket server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
