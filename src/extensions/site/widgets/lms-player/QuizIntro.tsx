/**
 * Quiz start screen (QZ-04): summary, question count, time limit, attempts left, passing grade, the
 * member's last result and "Start quiz" ("Continue quiz" when an attempt is open). The server refuses a
 * start without attempts left (409 NO_ATTEMPTS_LEFT); this screen only hides the button.
 */
import type { FC, ReactNode } from 'react';
import type { AttemptRow, QuizSettings } from '../../../../lib/types.ts';
import { ArrowRightIcon, ClockIcon, QuizIcon } from '../../../../site/ui/icons.tsx';
import { Button } from '../../../../site/ui/parts.tsx';
import { canRetry, resultTone } from './quiz-player.logic.ts';
import { PLAYER, QUIZ } from './lms-player.strings.ts';
import { RetryIcon, TargetIcon } from './player-icons.tsx';
import styles from './lms-player.module.css';

export interface QuizIntroProps {
  summary: string;
  questionCount: number;
  settings: QuizSettings;
  attemptsLeft: number | null;
  last: Pick<AttemptRow, 'result' | 'pct'> | null;
  inProgress: boolean;
  preview: boolean;
  busy: boolean;
  error: string;
  onStart: () => void;
}

const TONE_TEXT = { pass: PLAYER.quizPass, fail: PLAYER.quizFail, pending: PLAYER.quizPending } as const;

export const QuizIntro: FC<QuizIntroProps> = ({ summary, questionCount, settings, attemptsLeft, last, inProgress, preview, busy, error, onStart }) => {
  const allowed = preview || inProgress || canRetry(attemptsLeft);
  const stats: { key: string; icon: ReactNode; label: string; value: string; text: string }[] = [
    { key: 'q', icon: <QuizIcon size={18} />, label: QUIZ.statQuestions, value: String(questionCount), text: PLAYER.quizQuestions(questionCount) },
    {
      key: 't',
      icon: <ClockIcon size={18} />,
      label: QUIZ.statTime,
      value: settings.timeLimitMin > 0 ? QUIZ.minutes(settings.timeLimitMin) : QUIZ.statNone,
      text: settings.timeLimitMin > 0 ? QUIZ.timeLimit(settings.timeLimitMin) : QUIZ.noTimeLimit,
    },
    ...(preview
      ? []
      : [
          {
            key: 'a',
            icon: <RetryIcon size={18} />,
            label: QUIZ.statAttempts,
            value: attemptsLeft === null ? QUIZ.statUnlimited : String(Math.max(0, attemptsLeft)),
            text: attemptsLeft === null ? QUIZ.unlimitedAttempts : attemptsLeft > 0 ? PLAYER.quizAttemptsLeft(attemptsLeft) : PLAYER.quizNoAttemptsLeft,
          },
        ]),
    { key: 'p', icon: <TargetIcon size={18} />, label: QUIZ.statPass, value: `${settings.passPct}%`, text: QUIZ.passGrade(settings.passPct) },
  ];
  const lastTone = last ? resultTone(last.result) : null;

  return (
    <div className={styles.quiz}>
      {summary && <p className={styles.quizSummary}>{summary}</p>}
      <ul className={styles.quizStats}>
        {stats.map((st) => (
          <li key={st.key} className={styles.quizStat}>
            <span className={styles.quizStatIcon}>{st.icon}</span>
            <span className={styles.quizStatText} aria-hidden="true">
              <span className={styles.quizStatValue}>{st.value}</span>
              <span className={styles.quizStatLabel}>{st.label}</span>
            </span>
            <span className="lms-sr-only">{st.text}</span>
          </li>
        ))}
      </ul>
      {last && lastTone && (
        <p className={styles.quizResult}>
          {PLAYER.quizLastResult}:{' '}
          <strong className={styles.badge} data-tone={lastTone}>
            {TONE_TEXT[lastTone]}
          </strong>{' '}
          <span className={styles.quizResultPct}>{Math.round(last.pct)}%</span>
        </p>
      )}
      {preview && <p className={styles.quizNote}>{QUIZ.previewNote}</p>}
      {inProgress && <p className={styles.quizNote}>{QUIZ.inProgressNote}</p>}
      {error && (
        <p className={styles.actionError} role="alert">
          {error}
        </p>
      )}
      {allowed && questionCount > 0 ? (
        <div className={styles.quizStart}>
          <Button onClick={onStart} disabled={busy} aria-busy={busy}>
            {busy ? QUIZ.starting : inProgress ? QUIZ.continue : QUIZ.start}
            {!busy && <ArrowRightIcon size={18} />}
          </Button>
        </div>
      ) : (
        !allowed && <p className={styles.quizNote}>{QUIZ.noAttemptsText}</p>
      )}
    </div>
  );
};
