/**
 * Player-only line icons (decorative: `aria-hidden`, `currentColor`), same drawing style as
 * `src/site/ui/icons.tsx`. Kept here so the shared icon file stays untouched.
 */
import type { FC, ReactNode } from 'react';
import type { IconProps } from '../../../../site/ui/icons.tsx';

const make =
  (paths: ReactNode, strokeWidth = 2): FC<IconProps> =>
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

export const CheckIcon = make(<path d="M20 6 9 17l-5-5" />, 2.6);
export const CloseIcon = make(<path d="M18 6 6 18M6 6l12 12" />, 2.6);
export const PartialIcon = make(<path d="M6 12h12" />, 2.6);
export const MoreIcon = make(
  <>
    <path d="M7 12h.01" />
    <path d="M12 12h.01" />
    <path d="M17 12h.01" />
  </>,
  3,
);

export const PlayIcon = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M10 8.8v6.4l5-3.2z" fill="currentColor" />
  </>,
  1.8,
);

export const HelpIcon = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.4 9.3a2.7 2.7 0 0 1 5.2 1c0 1.8-2.6 2.4-2.6 2.4" />
    <path d="M12 16.5h.01" />
  </>,
  1.8,
);

export const ArrowLeftIcon = make(
  <>
    <path d="M19 12H5" />
    <path d="M11 6l-6 6 6 6" />
  </>,
);

export const ListIcon = make(
  <>
    <path d="M9 6h11" />
    <path d="M9 12h11" />
    <path d="M9 18h11" />
    <path d="M4.5 6h.01" />
    <path d="M4.5 12h.01" />
    <path d="M4.5 18h.01" />
  </>,
);

export const RetryIcon = make(
  <>
    <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
    <path d="M3 21v-5h5" />
  </>,
  1.8,
);

export const TargetIcon = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
  </>,
  1.8,
);

export const TrophyIcon = make(
  <>
    <path d="M8 21h8" />
    <path d="M12 17v4" />
    <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
    <path d="M17 6h3a3 3 0 0 1-3 4" />
    <path d="M7 6H4a3 3 0 0 0 3 4" />
  </>,
  1.8,
);
