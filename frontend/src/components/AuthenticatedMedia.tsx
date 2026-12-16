import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';

const blobUrlCache = new Map<string, string>();

export function useAuthenticatedMediaUrl(url: string | null, lazy = true): {
  objectUrl: string | null;
  loading: boolean;
  error: boolean;
  ref: React.RefObject<HTMLDivElement | null>;
} {
  const [objectUrl, setObjectUrl] = useState<string | null>(() => (url ? blobUrlCache.get(url) || null : null));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [visible, setVisible] = useState(!lazy || typeof IntersectionObserver === 'undefined');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!lazy || visible || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '120px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [lazy, visible]);

  useEffect(() => {
    if (!url || !visible) return;
    const cached = blobUrlCache.get(url);
    if (cached) {
      setObjectUrl(cached);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(false);

    api
      .get(url, { responseType: 'blob' })
      .then((res) => {
        if (cancelled) return;
        const blobUrl = URL.createObjectURL(res.data);
        blobUrlCache.set(url, blobUrl);
        setObjectUrl(blobUrl);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [url, visible]);

  return { objectUrl, loading, error, ref: containerRef };
}

export function AuthenticatedImage({
  src,
  alt,
  className = '',
  lazy = true,
}: {
  src: string;
  alt: string;
  className?: string;
  lazy?: boolean;
}) {
  const { objectUrl, loading, error, ref } = useAuthenticatedMediaUrl(src, lazy);

  return (
    <div ref={ref} className="w-full h-full flex items-center justify-center bg-slate-100 overflow-hidden">
      {objectUrl ? (
        <img src={objectUrl} alt={alt} className={className} loading="lazy" />
      ) : error ? (
        <span className="text-[11px] text-red-700 px-2 text-center">Failed to load image</span>
      ) : (
        <span className="text-[11px] text-slate-500 px-2">{loading ? 'Loading...' : 'Queued'}</span>
      )}
    </div>
  );
}

export function AuthenticatedAudio({
  src,
  title,
}: {
  src: string;
  title?: string;
}) {
  const { objectUrl, loading, error, ref } = useAuthenticatedMediaUrl(src, false);

  return (
    <div ref={ref} className="flex items-center gap-2">
      {objectUrl ? (
        <audio controls src={objectUrl} aria-label={title || 'Recorded voice note'} className="h-9 max-w-full" />
      ) : error ? (
        <span className="text-xs text-red-700">Audio unavailable</span>
      ) : (
        <span className="text-xs text-slate-500">{loading ? 'Loading audio...' : 'Audio ready'}</span>
      )}
    </div>
  );
}

export async function downloadAuthenticatedMedia(url: string, filename: string): Promise<void> {
  const res = await api.get(url, { responseType: 'blob' });
  const blobUrl = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
