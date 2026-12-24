export interface ImageTransformOptions {
  width?: number;
  height?: number;
  quality?: number;
  fit?: 'cover' | 'contain' | 'scale-down' | 'crop';
  format?: 'auto' | 'webp' | 'avif';
}

const DEFAULT_CDN_HOSTS = ['assets.aashvo.in', 'cdn.staging.aashvo.in'];

// Each variable is read by its full static name. A dynamic lookup
// (`import.meta.env[key]`) makes Vite inline the whole env object into the
// public bundle, including build metadata that should not ship.
function getAllowedCdnHosts(): Set<string> {
  const configured: string | undefined = import.meta.env.VITE_CDN_IMAGE_ALLOWED_HOSTS;
  if (!configured) {
    return new Set(DEFAULT_CDN_HOSTS);
  }
  const hosts = configured
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return new Set(hosts.length > 0 ? hosts : DEFAULT_CDN_HOSTS);
}

export function isCdnImageTransformsEnabled(): boolean {
  return import.meta.env.VITE_CDN_IMAGE_TRANSFORMS_ENABLED === 'true';
}

export function isSafeRenderableImageUrl(rawUrl: string | undefined | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) return true;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function toOptimizedImageUrl(
  rawUrl: string | undefined | null,
  options: ImageTransformOptions = {},
): string {
  if (!isSafeRenderableImageUrl(rawUrl)) {
    return '';
  }

  const trimmed = rawUrl!.trim();
  if (trimmed.startsWith('data:image/')) {
    return trimmed;
  }

  const width = Math.min(2400, Math.max(120, Math.round(options.width ?? 800)));
  const quality = Math.min(95, Math.max(40, Math.round(options.quality ?? 80)));
  const fit = options.fit ?? 'cover';
  const format = options.format ?? 'auto';

  if (trimmed.startsWith('/')) {
    if (!isCdnImageTransformsEnabled()) return trimmed;
    const directives = [`width=${width}`, `quality=${quality}`, `format=${format}`, `fit=${fit}`];
    if (options.height) directives.push(`height=${Math.round(options.height)}`);
    return `/cdn-cgi/image/${directives.join(',')}${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();

    if (host === 'images.unsplash.com') {
      parsed.searchParams.set('auto', 'format');
      parsed.searchParams.set('fit', 'crop');
      parsed.searchParams.set('w', String(width));
      parsed.searchParams.set('q', String(quality));
      return parsed.toString();
    }

    if (isCdnImageTransformsEnabled() && getAllowedCdnHosts().has(host)) {
      const directives = [`width=${width}`, `quality=${quality}`, `format=${format}`, `fit=${fit}`];
      if (options.height) directives.push(`height=${Math.round(options.height)}`);
      return `${parsed.origin}/cdn-cgi/image/${directives.join(',')}${parsed.pathname}${parsed.search}`;
    }
  } catch {
    return '';
  }

  return trimmed;
}

export function toOptimizedSrcSet(
  rawUrl: string | undefined | null,
  widths: number[] = [480, 800, 1280],
  quality = 80,
): string | undefined {
  if (!isSafeRenderableImageUrl(rawUrl)) return undefined;
  const trimmed = rawUrl!.trim();
  if (trimmed.startsWith('data:image/')) return undefined;

  const transformed = widths.map((w) => {
    const url = toOptimizedImageUrl(trimmed, { width: w, quality });
    return `${url} ${w}w`;
  });
  return transformed.join(', ');
}
