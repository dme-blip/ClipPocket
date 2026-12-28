import {Film, Music} from 'lucide-react';
import {useState} from 'react';
import type {MediaKind} from '../types';

interface MediaThumbnailProps {
  src?: string;
  alt: string;
  mediaType: MediaKind;
  className?: string;
  iconSize?: number;
}

export function MediaThumbnail({
  src,
  alt,
  mediaType,
  className = '',
  iconSize = 22,
}: MediaThumbnailProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-slate-200 to-slate-300 text-slate-600 dark:from-[#1B212C] dark:to-[#12161E] dark:text-slate-400 ${className}`}
        aria-label={alt}
      >
        {mediaType === 'audio' ? <Music size={iconSize} /> : <Film size={iconSize} />}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
