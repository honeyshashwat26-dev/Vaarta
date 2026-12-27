import { useState } from 'react';
import { Bookmark, Users } from 'lucide-react';
import { initialsOf } from '../lib/mediaUtils';

interface AvatarProps {
  name: string;
  color?: string;
  photoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isGroup?: boolean;
  isSelf?: boolean;
  online?: boolean;
  ring?: 'unseen' | 'seen' | 'none';
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export function Avatar({
  name,
  color = '#0F766E',
  photoUrl,
  size = 'md',
  isGroup = false,
  isSelf = false,
  online = false,
  ring = 'none',
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(photoUrl && !imgFailed && !isGroup && !isSelf);

  const ringClass =
    ring === 'unseen'
      ? 'ring-2 ring-teal-600 dark:ring-teal-400 ring-offset-2 ring-offset-white dark:ring-offset-[#111A1D]'
      : ring === 'seen'
        ? 'ring-2 ring-slate-300 dark:ring-slate-600 ring-offset-2 ring-offset-white dark:ring-offset-[#111A1D]'
        : '';

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${SIZE_MAP[size]} ${ringClass} rounded-full overflow-hidden flex items-center justify-center font-display font-semibold text-white select-none`}
        style={showImage ? undefined : { backgroundColor: color }}
      >
        {showImage ? (
          <img
            src={photoUrl}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : isSelf ? (
          <Bookmark className={size === 'xl' ? 'w-8 h-8' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5'} />
        ) : isGroup ? (
          <Users className={size === 'xl' ? 'w-8 h-8' : size === 'lg' ? 'w-6 h-6' : 'w-5 h-5'} />
        ) : (
          <span>{initialsOf(name)}</span>
        )}
      </div>
      {online && !isGroup && !isSelf && (
        <span
          aria-label="Online"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#111A1D] vaarta-online-pulse"
        />
      )}
    </div>
  );
}
