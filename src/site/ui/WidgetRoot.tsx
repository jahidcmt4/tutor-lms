/**
 * Root of every LMS widget: the `.lms-widget` scope from `theme.css`, the accent/radius custom
 * properties, a labelled region, and the not-awaited `/site/ping` once per page load (ADM-05) outside
 * the Editor.
 */
import { useEffect, type FC, type ReactNode } from 'react';
import { pingOnce } from '../api.ts';
import { viewMode } from '../location.ts';
import { themeStyle } from './props.ts';
import '../theme.css';

export const WidgetRoot: FC<{ label: string; accent: string; radius: number; className?: string; children: ReactNode }> = ({
  label,
  accent,
  radius,
  className,
  children,
}) => {
  useEffect(() => {
    let live = true;
    void viewMode().then((mode) => {
      if (live && mode !== 'Editor') pingOnce();
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <section className={['lms-widget', className].filter(Boolean).join(' ')} style={themeStyle(accent, radius)} aria-label={label}>
      {children}
    </section>
  );
};
