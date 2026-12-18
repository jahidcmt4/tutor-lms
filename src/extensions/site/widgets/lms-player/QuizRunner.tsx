/**
 * Quiz attempt screen (QZ-04): timer, one question per page with Back / Next, a question list that shows
 * answered state as text and shape (not colour only, NFR-05), and "Submit quiz", which asks first when
 * questions are unanswered. Answers live in the parent (`QuizSlot`), which keeps them in session storage.
 */
import { useEffect, useId, useRef, useState, type FC } from 'react';
import type { Answer, PublicQuestion } from '../../../../lib/types.ts';
import { Button } from '../../../../site/ui/parts.tsx';
import { isAnswered, unanswered, type Answers } from './quiz-player.logic.ts';
import { QuestionView } from './QuestionView.tsx';
import { Timer } from './Timer.tsx';
import { QUIZ } from './lms-player.strings.ts';
import { ArrowRightIcon } from '../../../../site/ui/icons.tsx';
import { ArrowLeftIcon } from './player-icons.tsx';
import styles from './lms-player.module.css';

export interface QuizRunnerProps {
  questions: readonly PublicQuestion[];
  answers: Answers;
  page: number;
  deadlineAt: string | null;
  offsetMs: number;
  submitting: boolean;
  error: string;
  onAnswer: (questionId: string, answer: Answer) => void;
  onPage: (page: number) => void;
  onSubmit: () => void;
  onExpire: () => void;
}

export const QuizRunner: FC<QuizRunnerProps> = ({ questions, answers, page, deadlineAt, offsetMs, submitting, error, onAnswer, onPage, onSubmit, onExpire }) => {
  const [confirming, setConfirming] = useState(false);
  const confirmTitleId = useId();
  const confirmRef = useRef<HTMLDivElement>(null);
  const total = questions.length;
  const at = Math.min(Math.max(page, 0), Math.max(total - 1, 0));
  const q = questions[at];
  const missing = unanswered(questions, answers);
  const answeredCount = total - missing.length;

  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);

  const submit = () => {
    if (missing.length > 0) setConfirming(true);
    else onSubmit();
  };

  const go = (n: number) => {
    setConfirming(false);
    onPage(n);
  };

  if (!q) return null;

  return (
    <div className={styles.quiz}>
      <div className={styles.runnerHead}>
        <div className={styles.runnerProgress}>
          <span className={styles.runnerCount}>{QUIZ.answeredCount(answeredCount, total)}</span>
          <div className={styles.runnerTrack} aria-hidden="true">
            <div className={styles.runnerFill} style={{ width: `${total > 0 ? Math.round((answeredCount / total) * 100) : 0}%` }} />
          </div>
        </div>
        {deadlineAt && <Timer deadlineAt={deadlineAt} offsetMs={offsetMs} onExpire={onExpire} />}
      </div>

      <nav aria-label={QUIZ.questionList}>
        <ol className={styles.qList}>
          {questions.map((item, i) => {
            const done = isAnswered(item, answers[item.id]);
            const current = i === at;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={styles.qDot}
                  data-answered={done}
                  data-current={current}
                  aria-current={current ? 'step' : undefined}
                  aria-label={QUIZ.goToQuestion(i + 1, done, current)}
                  onClick={() => go(i)}
                >
                  {i + 1}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <QuestionView key={q.id} question={q} index={at} total={total} answer={answers[q.id]} onChange={(a) => onAnswer(q.id, a)} />

      {confirming && (
        <div ref={confirmRef} tabIndex={-1} className={styles.confirm} role="alertdialog" aria-labelledby={confirmTitleId}>
          <p id={confirmTitleId} className={styles.confirmTitle}>
            {QUIZ.unansweredTitle(missing.length)}
          </p>
          <p className={styles.muted}>{QUIZ.unansweredText}</p>
          <div className={styles.confirmActions}>
            <Button
              onClick={() => {
                setConfirming(false);
                onSubmit();
              }}
              disabled={submitting}
            >
              {QUIZ.submitAnyway}
            </Button>
            <Button variant="secondary" onClick={() => go(missing[0] ?? at)}>
              {QUIZ.keepAnswering}
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p className={styles.actionError} role="alert">
          {error}
        </p>
      )}

      <div className={styles.runnerNav}>
        {at > 0 ? (
          <Button variant="secondary" onClick={() => go(at - 1)}>
            <ArrowLeftIcon size={18} />
            {QUIZ.back}
          </Button>
        ) : (
          <span />
        )}
        <div className={styles.runnerNavEnd}>
          {at < total - 1 && (
            <Button variant="secondary" onClick={() => go(at + 1)}>
              {QUIZ.next}
              <ArrowRightIcon size={18} />
            </Button>
          )}
          <Button onClick={submit} disabled={submitting} aria-busy={submitting}>
            {submitting ? QUIZ.submitting : QUIZ.submit}
          </Button>
        </div>
      </div>
    </div>
  );
};
