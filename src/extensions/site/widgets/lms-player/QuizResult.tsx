/**
 * Quiz result (QZ-04) and answer review (QZ-03). Shows exactly what the server answered: score %, points,
 * Passed / Not passed / Pending review, "Time ran out", attempts left and "Try again" when allowed. The
 * review list is shown only when the server sent one (quiz setting "Show answers" on); open-ended answers
 * waiting for the owner show "Pending review". Status is text plus an icon, never colour only (NFR-05).
 */
import { useEffect, useRef, type CSSProperties, type FC, type ReactNode } from 'react';
import type { ReviewQuestion } from '../../../../lib/types.ts';
import { Button } from '../../../../site/ui/parts.tsx';
import { canRetry, chosenOptionIds, points, resultTone, reviewState, type QuizSubmitAnswer, type ReviewState } from './quiz-player.logic.ts';
import { PLAYER, QUIZ } from './lms-player.strings.ts';
import { ClockIcon } from '../../../../site/ui/icons.tsx';
import { CheckIcon, CloseIcon, MoreIcon, PartialIcon, RetryIcon } from './player-icons.tsx';
import styles from './lms-player.module.css';

export interface QuizResultProps {
  result: QuizSubmitAnswer;
  passPct: number;
  preview: boolean;
  onRetry: () => void;
}

const TONE_TEXT = { pass: QUIZ.pass, fail: QUIZ.fail, pending: QUIZ.pending } as const;
const STATE_TEXT: Record<ReviewState, string> = {
  correct: QUIZ.stateCorrect,
  partial: QUIZ.statePartial,
  wrong: QUIZ.stateWrong,
  pending: QUIZ.statePending,
};
const STATE_ICON: Record<ReviewState, ReactNode> = {
  correct: <CheckIcon size={12} />,
  partial: <PartialIcon size={12} />,
  wrong: <CloseIcon size={12} />,
  pending: <MoreIcon size={12} />,
};
const TONE_ICON = { pass: <CheckIcon size={14} />, fail: <CloseIcon size={14} />, pending: <ClockIcon size={14} /> } as const;

const ReviewItem: FC<{ item: ReviewQuestion; index: number; attemptPending: boolean }> = ({ item, index, attemptPending }) => {
  const q = item.question;
  const state = reviewState(q, item.mark, attemptPending);
  const chosen = chosenOptionIds(item.answer);
  const correct = new Set(item.correctOptionIds ?? []);
  const feedback = (item.mark as { feedback?: string }).feedback;

  let answer;
  if (q.options) {
    answer = (
      <ul className={styles.reviewOptions}>
        {q.options.map((o) => {
          const mine = chosen.includes(o.id);
          const right = correct.has(o.id);
          if (!mine && !right) return <li key={o.id} className={styles.reviewOption}>{o.text}</li>;
          return (
            <li key={o.id} className={styles.reviewOption} data-mine={mine} data-correct={right}>
              <span>{o.text}</span>
              <span className={styles.reviewTags}>
                {mine && <span className={styles.tag}>{QUIZ.chosen}</span>}
                {right && (
                  <span className={styles.tag} data-correct="true">
                    <CheckIcon size={11} /> {QUIZ.correctTag}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    );
  } else if (q.type === 'fill_blank') {
    const given = item.answer && 'blanks' in item.answer ? item.answer.blanks : [];
    const count = q.blankCount ?? given.length;
    answer = (
      <dl className={styles.reviewDl}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i}>
            <dt>{QUIZ.blankLabel(i + 1)}</dt>
            <dd>
              {QUIZ.yourAnswer}: {given[i]?.trim() ? given[i] : QUIZ.noAnswer}
              {item.acceptedBlanks?.[i] && (
                <>
                  <br />
                  {QUIZ.acceptedAnswers}: {item.acceptedBlanks[i].join(', ')}
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
    );
  } else {
    const text = item.answer && 'text' in item.answer ? item.answer.text : '';
    answer = (
      <div>
        <p className={styles.muted}>{QUIZ.yourAnswer}</p>
        <p className={styles.reviewText}>{text.trim() ? text : QUIZ.noAnswer}</p>
      </div>
    );
  }

  return (
    <li className={styles.reviewItem} data-state={state}>
      <div className={styles.reviewHead}>
        <span className={styles.reviewNumber}>{QUIZ.questionNumber(index + 1)}</span>
        <span className={styles.reviewState} data-state={state}>
          <span className={styles.reviewStateIcon} aria-hidden="true">
            {STATE_ICON[state]}
          </span>
          {STATE_TEXT[state]}
          {state !== 'pending' && ` · ${QUIZ.earnedOf(points(item.mark.earned), points(item.mark.points))}`}
        </span>
      </div>
      <p className={styles.questionText}>{q.text}</p>
      {answer}
      {item.explanation && (
        <p className={styles.reviewNote}>
          <strong>{QUIZ.explanation}:</strong> {item.explanation}
        </p>
      )}
      {feedback && (
        <p className={styles.reviewNote}>
          <strong>{QUIZ.feedback}:</strong> {feedback}
        </p>
      )}
    </li>
  );
};

export const QuizResult: FC<QuizResultProps> = ({ result, passPct, preview, onRetry }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const tone = resultTone(result.result);
  const pct = Math.round(result.pct);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className={styles.quiz}>
      <div className={styles.resultBox} data-tone={tone} role="status">
        <div className={styles.scoreRing} data-tone={tone} style={{ '--score': pct } as CSSProperties} aria-hidden="true">
          <span className={styles.scoreValue}>{pct}%</span>
          <span className={styles.scoreLabel}>{QUIZ.scoreLabel}</span>
        </div>
        <div className={styles.resultBody}>
          <h3 ref={headingRef} tabIndex={-1} className={styles.resultTitle}>
            {QUIZ.resultTitle}
            <span className="lms-sr-only">: </span>
            <span className={styles.badge} data-tone={tone}>
              {TONE_ICON[tone]}
              {TONE_TEXT[tone]}
            </span>
          </h3>
          <p className="lms-sr-only">{QUIZ.score(pct)}</p>
          <ul className={styles.resultMeta}>
            <li>{QUIZ.pointsOf(points(result.earned), points(result.total))}</li>
            <li>{QUIZ.needed(passPct)}</li>
            {!preview && <li>{result.attemptsLeft === null ? QUIZ.unlimitedAttempts : result.attemptsLeft > 0 ? PLAYER.quizAttemptsLeft(result.attemptsLeft) : PLAYER.quizNoAttemptsLeft}</li>}
            {result.timedOut && <li className={styles.timedOut}>{QUIZ.timedOut}</li>}
          </ul>
          {tone === 'pending' && <p className={styles.pendingNote}>{QUIZ.pendingText}</p>}
          {(preview || canRetry(result.attemptsLeft)) && (
            <div className={styles.resultActions}>
              <Button variant="secondary" onClick={onRetry}>
                <RetryIcon size={16} />
                {QUIZ.tryAgain}
              </Button>
            </div>
          )}
        </div>
      </div>

      <section aria-label={QUIZ.reviewTitle} className={styles.review}>
        <h3 className={styles.reviewTitle}>{QUIZ.reviewTitle}</h3>
        {result.review ? (
          <ol className={styles.reviewList}>
            {result.review.map((item, i) => (
              <ReviewItem key={item.question.id} item={item} index={i} attemptPending={tone === 'pending'} />
            ))}
          </ol>
        ) : (
          <p className={styles.muted}>{QUIZ.reviewHidden}</p>
        )}
      </section>
    </div>
  );
};
