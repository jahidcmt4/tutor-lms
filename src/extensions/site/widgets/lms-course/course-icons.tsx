/**
 * Line icons used only by the LMS Course widget (decorative: always `aria-hidden`, drawn with
 * `currentColor`). Shared icons live in `src/site/ui/icons.tsx`.
 */
import type { FC, ReactNode } from 'react';

const make =
  (paths: ReactNode, strokeWidth = 2): FC<{ size?: number }> =>
  ({ size = 16 }) => (
    <svg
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

export const LockIcon = make(
  <>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </>,
);

export const CheckIcon = make(<path d="M20 6 9 17l-5-5" />, 2.5);

export const PlayIcon = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="m10 8.5 5 3.5-5 3.5z" />
  </>,
  1.8,
);

export const QuestionIcon = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6" />
    <path d="M12 17h.01" />
  </>,
  1.8,
);

export const ChevronIcon = make(<path d="M6 9l6 6 6-6" />);

export const InfoIcon = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5" />
    <path d="M12 8h.01" />
  </>,
);

export const UserIcon = make(
  <>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </>,
  1.8,
);

export const PackageIcon = make(
  <>
    <path d="M21 8 12 3 3 8v8l9 5 9-5z" />
    <path d="M3 8l9 5 9-5" />
    <path d="M12 13v8" />
  </>,
  1.8,
);

export const DotIcon = make(<circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />);

export const TagIcon = make(
  <>
    <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
    <path d="M7.5 7.5h.01" />
  </>,
  1.8,
);
