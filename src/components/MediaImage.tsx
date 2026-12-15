import { useState } from 'react';
import { Crosshair } from 'lucide-react';

interface MediaImageProps {
  src: string;
  alt: string;
  fallbackLabel: string;
  className?: string;
}

export function MediaImage({ src, alt, fallbackLabel, className = '' }: MediaImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1C2028] via-[#13161C] to-[#0B0C0E] text-zinc-400 p-6 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Crosshair className="w-8 h-8 text-orange-500/70 mb-2" />
        <span className="font-display text-lg font-semibold tracking-wide text-zinc-300">
          {fallbackLabel}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
