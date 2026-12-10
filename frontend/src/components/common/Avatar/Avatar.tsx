import { UserRound } from 'lucide-react';
import { useState } from 'react';

export interface AvatarProps {
  imageUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'default' | 'secondary';
}

const avatarSizeClasses = {
  sm: 'size-6',
  md: 'size-10',
  lg: 'size-16',
} as const;

const avatarIconSizes = {
  sm: 14,
  md: 20,
  lg: 28,
} as const;

/** Displays a decorative profile photo with a consistent missing or failed-image fallback.
 * @param props - Optional image URL, size, and semantic background treatment.
 * @returns A circular avatar; the surrounding user label supplies its accessible name.
 */
export const Avatar = ({
  imageUrl,
  size = 'sm',
  tone = 'default',
}: AvatarProps) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const hasPhoto = Boolean(imageUrl && imageUrl !== failedUrl);

  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full ${avatarSizeClasses[size]} ${tone === 'secondary' ? 'bg-secondary-container text-on-secondary-container' : 'bg-surface-container-high text-on-surface-variant'}`}
    >
      {hasPhoto && (
        <img
          data-cy="avatar-image"
          src={imageUrl!}
          alt=""
          className="size-full object-cover"
          onError={() => setFailedUrl(imageUrl!)}
        />
      )}
      {!hasPhoto && (
        <UserRound
          data-cy="avatar-fallback"
          aria-hidden
          size={avatarIconSizes[size]}
        />
      )}
    </span>
  );
};
