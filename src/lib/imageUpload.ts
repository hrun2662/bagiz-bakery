import { validateImageFile } from './validation';

export async function compressImageForUpload(
  file: File,
  options: { maxWidth?: number; maxHeight?: number; quality?: number; maxBytes?: number } = {},
): Promise<{ blob: Blob; mimeType: string; ext: string }> {
  const maxBytes = options.maxBytes ?? 5 * 1024 * 1024;
  const validationError = validateImageFile(file, maxBytes);
  if (validationError) {
    throw new Error(validationError);
  }

  const maxWidth = options.maxWidth ?? 1280;
  const maxHeight = options.maxHeight ?? 1280;
  const quality = options.quality ?? 0.82;

  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;

      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Gagal memproses gambar di browser.'));
        return;
      }

      ctx.drawImage(img, 0, 0, width, height);

      const targetMime = file.type === 'image/png' ? 'image/png' : 'image/webp';
      const targetExt = targetMime === 'image/png' ? 'png' : 'webp';

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Gagal mengompres gambar.'));
            return;
          }
          resolve({ blob, mimeType: targetMime, ext: targetExt });
        },
        targetMime,
        quality,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('File gambar rusak atau tidak dapat dibuka.'));
    };

    img.src = objectUrl;
  });
}
