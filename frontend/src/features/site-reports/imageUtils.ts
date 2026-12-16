export const ALLOWED_PHOTO_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
export const ALLOWED_PHOTO_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;

export interface PreparedPhotoItem {
  localId: string;
  file: File;
  thumbnailBlob: Blob | null;
  previewUrl: string;
  originalName: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  caption: string;
  category: string;
  boqItemId: string;
  gpsLat: number | null;
  gpsLng: number | null;
  gpsAccuracy: number | null;
  capturedAt: string;
  uploadStatus: 'pending' | 'uploading' | 'uploaded' | 'error';
  uploadProgress: number;
  errorMessage?: string;
}

export function validatePhotoFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.includes('.') ? `.${file.name.split('.').pop()!.toLowerCase()}` : '';
  if (!ALLOWED_PHOTO_MIMES.has(mime) && !ALLOWED_PHOTO_EXTS.has(ext)) {
    return `${file.name}: Unsupported image format. Only JPG, JPEG, PNG, and WEBP are allowed.`;
  }
  if (file.size <= 0) {
    return `${file.name}: File is empty.`;
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return `${file.name}: Exceeds 15 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`;
  }
  return null;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = window.setTimeout(() => reject(new Error('Image decode timeout')), 2500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Image load failed'));
    };
    img.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), mime, quality);
  });
}

/**
 * Generates a lightweight gallery thumbnail and optionally optimizes oversized camera photos (> 2.5 MB)
 * without destroying archival clarity, falling back safely if Canvas is unavailable (e.g. test jsdom).
 */
export async function processSitePhoto(
  file: File,
  optimizeLargePhotos = true
): Promise<{
  finalFile: File;
  thumbnailBlob: Blob | null;
  width: number | null;
  height: number | null;
  previewUrl: string;
}> {
  const previewUrl = URL.createObjectURL(file);
  if (typeof document === 'undefined' || typeof HTMLCanvasElement === 'undefined') {
    return { finalFile: file, thumbnailBlob: null, width: null, height: null, previewUrl };
  }

  // Skip canvas processing cleanly in headless/test environments without 2D canvas support
  const probeCanvas = document.createElement('canvas');
  if (!probeCanvas.getContext('2d')) {
    return { finalFile: file, thumbnailBlob: null, width: null, height: null, previewUrl };
  }

  try {
    const img = await loadImageElement(previewUrl);
    const width = img.naturalWidth || null;
    const height = img.naturalHeight || null;

    if (!width || !height) {
      return { finalFile: file, thumbnailBlob: null, width, height, previewUrl };
    }

    // Generate <= 480px thumbnail for fast historical gallery rendering
    const thumbMax = 480;
    const thumbScale = Math.min(1, thumbMax / Math.max(width, height));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = Math.max(1, Math.round(width * thumbScale));
    thumbCanvas.height = Math.max(1, Math.round(height * thumbScale));
    const thumbCtx = thumbCanvas.getContext('2d');
    let thumbnailBlob: Blob | null = null;
    if (thumbCtx) {
      thumbCtx.drawImage(img, 0, 0, thumbCanvas.width, thumbCanvas.height);
      thumbnailBlob = await canvasToBlob(thumbCanvas, 'image/jpeg', 0.8);
    }

    // Optimize oversized images (> 2.5 MB) to high-resolution 2200px JPEG while preserving detail
    let finalFile = file;
    if (optimizeLargePhotos && file.size > 2.5 * 1024 * 1024) {
      const maxDim = 2200;
      const scale = Math.min(1, maxDim / Math.max(width, height));
      const archCanvas = document.createElement('canvas');
      archCanvas.width = Math.max(1, Math.round(width * scale));
      archCanvas.height = Math.max(1, Math.round(height * scale));
      const archCtx = archCanvas.getContext('2d');
      if (archCtx) {
        archCtx.drawImage(img, 0, 0, archCanvas.width, archCanvas.height);
        const outMime = file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
        const compressed = await canvasToBlob(archCanvas, outMime, 0.88);
        if (compressed && compressed.size > 0 && compressed.size < file.size) {
          finalFile = new File([compressed], file.name, {
            type: outMime,
            lastModified: file.lastModified,
          });
        }
      }
    }

    return { finalFile, thumbnailBlob, width, height, previewUrl };
  } catch {
    return { finalFile: file, thumbnailBlob: null, width: null, height: null, previewUrl };
  }
}

export function tryCaptureGpsCoordinates(): Promise<{
  lat: number;
  lng: number;
  accuracy: number;
} | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(7)),
          lng: Number(pos.coords.longitude.toFixed(7)),
          accuracy: Number((pos.coords.accuracy || 0).toFixed(2)),
        });
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 4000, maximumAge: 60000 }
    );
  });
}
