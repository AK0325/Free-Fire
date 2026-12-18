import { useMemo } from 'react';
import { generateQrMatrix } from '../utils/qrCode';

interface QrCodeSvgProps {
  value: string;
  size?: number;
  className?: string;
  label?: string;
}

export function QrCodeSvg({
  value,
  size = 132,
  className = '',
  label = 'Scan UPI QR code to pay',
}: QrCodeSvgProps) {
  const { pathData, viewSize } = useMemo(() => {
    const matrix = generateQrMatrix(value);
    const n = matrix.length;
    const quiet = 3;
    const parts: string[] = [];
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        if (matrix[r][c]) {
          parts.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
        }
      }
    }
    return { pathData: parts.join(''), viewSize: n + quiet * 2 };
  }, [value]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={label}
      className={`rounded bg-white shrink-0 ${className}`}
    >
      <rect width={viewSize} height={viewSize} fill="#ffffff" />
      <path d={pathData} fill="#09090B" />
    </svg>
  );
}

/**
 * Renders the QR matrix onto a crisp high-DPI PNG canvas and triggers download
 * so mobile players can save the QR to gallery and scan inside GPay/PhonePe/Paytm.
 */
export function downloadQrPng(value: string, filename = 'inferno-arena-upi-qr.png'): void {
  const matrix = generateQrMatrix(value);
  const n = matrix.length;
  const quiet = 4;
  const scale = 10;
  const total = (n + quiet * 2) * scale;

  const canvas = document.createElement('canvas');
  canvas.width = total;
  canvas.height = total;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, total, total);
  ctx.fillStyle = '#09090b';

  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (matrix[r][c]) {
        ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
  }

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
