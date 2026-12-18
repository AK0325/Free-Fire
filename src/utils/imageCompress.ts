/**
 * Client-side screenshot compressor for UPI payment proofs.
 * Resizes images on an offscreen canvas and encodes to JPEG so every
 * payment screenshot stays sharp for UTR verification while fitting
 * comfortably inside a Firestore document (~45–150 KB).
 */

const MAX_BYTES = 280_000; // ~280 KB data-URL ceiling (well under Firestore's 1 MB doc cap)

export async function compressPaymentScreenshot(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload an image file (JPG, PNG, or WebP screenshot).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Screenshot file is too large (max 15 MB).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unsupported or corrupted screenshot image.'));
    image.src = dataUrl;
  });

  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 900, quality: 0.72 },
    { maxDim: 760, quality: 0.62 },
    { maxDim: 640, quality: 0.52 },
    { maxDim: 520, quality: 0.45 },
  ];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Your browser does not support image processing.');
  }

  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const encoded = canvas.toDataURL('image/jpeg', quality);
    if (encoded.length <= MAX_BYTES) {
      return encoded;
    }
  }

  throw new Error('Could not compress this screenshot small enough. Please crop or try another image.');
}

export function estimateDataUrlKb(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64Len = commaIdx >= 0 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
  return Math.max(1, Math.round((base64Len * 3) / 4 / 1024));
}
