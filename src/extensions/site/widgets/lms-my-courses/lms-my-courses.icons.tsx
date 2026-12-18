/** Extra line icons for My Courses (same style as src/site/ui/icons.tsx: decorative, currentColor). */
import type { FC, ReactNode } from 'react';
import type { IconProps } from '../../../../site/ui/icons.tsx';

const make =
  (paths: ReactNode, strokeWidth = 1.8): FC<IconProps> =>
  ({ size = 16, className }) => (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths}
    </svg>
  );

export const PlayIcon = make(<path d="M7 4.5v15l12-7.5z" />, 2);

export const CheckIcon = make(<path d="M5 12.5l4.5 4.5L19 7.5" />, 2.4);

export const ReplayIcon = make(
  <>
    <path d="M3 12a9 9 0 1 0 3-6.7" />
    <path d="M3 4v5h5" />
  </>,
  2,
);

export const LockIcon = make(
  <>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </>,
);

export const UserIcon = make(
  <>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </>,
  2,
);

export const TrophyIcon = make(
  <>
    <path d="M8 21h8" />
    <path d="M12 17v4" />
    <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
    <path d="M17 6h3v2a3 3 0 0 1-3 3" />
    <path d="M7 6H4v2a3 3 0 0 0 3 3" />
  </>,
);
