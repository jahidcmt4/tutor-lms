/**
 * Quiz timer (QZ-04, NFR-05). Runs from the server deadline: `offsetMs` = server clock - browser clock
 * when the start answer arrived, so a wrong browser clock does not change the time left. Calls `onExpire`
 * once at 0. The visible clock is `role="timer"` (not read on every tick); a polite live region reads
 * the time left at 10, 5 and 1 minute, 30 and 10 seconds, and "Time is up".
 */
import { useEffect, useRef, useState, type FC } from 'react';
import { crossedMark, formatClock, remainingMs } from './quiz-player.logic.ts';
import { QUIZ } from './lms-player.strings.ts';
import { ClockIcon } from '../../../../site/ui/icons.tsx';
import styles from './lms-player.module.css';

export interface TimerProps {
  deadlineAt: string;
  offsetMs: number;
  onExpire: () => void;
}

export const Timer: FC<TimerProps> = ({ deadlineAt, offsetMs, onExpire }) => {
  const [left, setLeft] = useState(() => remainingMs(deadlineAt, offsetMs, Date.now()) ?? 0);
  const [announce, setAnnounce] = useState('');
  const prev = useRef<number | null>(null);
  const expired = useRef(false);
  const expire = useRef(onExpire);
  expire.current = onExpire;

  useEffect(() => {
    expired.current = false;
    prev.current = null;
    const tick = () => {
      const ms = remainingMs(deadlineAt, offsetMs, Date.now()) ?? 0;
      const mark = crossedMark(prev.current, ms);
      prev.current = ms;
      setLeft(ms);
      if (mark !== null) setAnnounce(QUIZ.timeAnnounce(mark));
      if (ms <= 0 && !expired.current) {
        expired.current = true;
        setAnnounce(QUIZ.timeUp);
        expire.current();
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [deadlineAt, offsetMs]);

  const low = left <= 60_000;
  return (
    <div className={styles.timer} data-low={low}>
      <ClockIcon className={styles.timerIcon} size={16} />
      <span role="timer" aria-label={QUIZ.timerLabel} className={styles.timerClock}>
        {formatClock(left)}
      </span>
      <span className="lms-sr-only" aria-live="polite" aria-atomic="true">
        {announce}
      </span>
    </div>
  );
};
