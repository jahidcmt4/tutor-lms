/**
 * Quiz player inside the course player (SITE-03, QZ-04, QZ-05, NFR-05; chunk 027).
 *
 * intro → `POST /site/quiz-start` → questions (one per page, timer from the server deadline) →
 * `POST /site/quiz-submit` → result + review. The server fixes the question set and deadline, grades and
 * stores the attempt (LMS-ADR-09); the browser only shows what it answered.
 *
 * - Timer: `deadlineAt` and `serverNow` from the start answer (offset to the browser clock); at 0 the
 *   answers are submitted automatically (the server takes them until deadline + 30 s).
 * - Reload: the attempt id, deadline, page and answers are kept in session storage until submit. On
 *   open, a stored draft resumes the same attempt (quiz-start returns the open attempt); a draft past
 *   deadline + 30 s is submitted at once (graded as "Time ran out"). Owner preview stores nothing.
 * - Contract with `lms-player.tsx`: `onProgress(progress)` after a member submit, `onPassed()` on a pass.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FC } from 'react';
import type { Answer, AttemptRow, LearnQuizResponse, ProgressResponse, PublicQuestion } from '../../../../lib/types.ts';
import { SiteApiError, siteErrorMessage, siteRequest } from '../../../../site/api.ts';
import { Spinner } from '../../../../site/ui/parts.tsx';
import {
  answersToSend,
  clearDraft,
  clockOffset,
  draftAction,
  draftKey,
  readDraft,
  sessionStore,
  writeDraft,
  type Answers,
  type QuizStartAnswer,
  type QuizSubmitAnswer,
} from './quiz-player.logic.ts';
import { QuizIntro } from './QuizIntro.tsx';
import { QuizResult } from './QuizResult.tsx';
import { QuizRunner } from './QuizRunner.tsx';
import { QUIZ } from './lms-player.strings.ts';

export interface QuizSlotProps {
  courseId: string;
  quiz: LearnQuizResponse;
  preview: boolean;
  onProgress: (progress: ProgressResponse) => void;
  onPassed: () => void;
}

interface Running {
  attemptId: string;
  questions: PublicQuestion[];
  deadlineAt: string | null;
  offsetMs: number;
  passPct: number;
}

type Stage = { kind: 'booting' } | { kind: 'intro' } | { kind: 'running'; run: Running } | { kind: 'result'; result: QuizSubmitAnswer; passPct: number };

export const QuizSlot: FC<QuizSlotProps> = ({ courseId, quiz, preview, onProgress, onPassed }) => {
  const quizId = quiz.item.id;
  const key = draftKey(courseId, quizId);
  const store = useMemo(() => (preview ? null : sessionStore()), [preview]);

  const [stage, setStage] = useState<Stage>({ kind: 'booting' });
  const [answers, setAnswers] = useState<Answers>({});
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(quiz.attemptsLeft);
  const [last, setLast] = useState<Pick<AttemptRow, 'result' | 'pct'> | null>(() => quiz.attempts.find((a) => a.status !== 'in_progress') ?? null);
  const [inProgress, setInProgress] = useState(() => !preview && quiz.attempts.some((a) => a.status === 'in_progress'));

  const live = useRef(true);
  const sending = useRef(false);
  const answersRef = useRef<Answers>({});
  answersRef.current = answers;
  const callbacks = useRef({ onProgress, onPassed });
  callbacks.current = { onProgress, onPassed };

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const showResult = useCallback(
    (result: QuizSubmitAnswer, passPct: number) => {
      clearDraft(store, key);
      setAttemptsLeft(result.attemptsLeft);
      setLast({ result: result.result, pct: result.pct });
      setInProgress(false);
      setStage({ kind: 'result', result, passPct });
      if (!result.preview) callbacks.current.onProgress(result.progress);
      if (result.result === 'pass') callbacks.current.onPassed();
    },
    [store, key],
  );

  const submitNow = useCallback(
    async (attemptId: string, questions: readonly PublicQuestion[] | null, sent: Answers, passPct: number) => {
      if (sending.current) return;
      sending.current = true;
      setSubmitting(true);
      setError('');
      try {
        const body = { attemptId, answers: questions ? answersToSend(questions, sent) : sent, courseId, quizId };
        const result = await siteRequest<QuizSubmitAnswer>('site/quiz-submit', { method: 'POST', body });
        if (live.current) showResult(result, passPct);
      } catch (err) {
        if (!live.current) return;
        if (err instanceof SiteApiError && err.code === 'ATTEMPT_NOT_FOUND') {
          clearDraft(store, key);
          setStage({ kind: 'intro' });
          setError(siteErrorMessage(err));
        } else {
          setError(err instanceof SiteApiError && err.status > 0 ? siteErrorMessage(err) : QUIZ.submitFailed);
        }
      } finally {
        sending.current = false;
        if (live.current) setSubmitting(false);
      }
    },
    [courseId, quizId, showResult, store, key],
  );

  const start = useCallback(
    async (restore: { attemptId: string; answers: Answers; page: number } | null) => {
      setBusy(true);
      setError('');
      try {
        const sentAt = Date.now();
        const data = await siteRequest<QuizStartAnswer>('site/quiz-start', { method: 'POST', body: { courseId, quizId } });
        if (!live.current) return;
        const receivedAt = Date.now();
        const run: Running = {
          attemptId: data.attemptId,
          questions: Array.isArray(data.questions) ? data.questions : [],
          deadlineAt: data.deadlineAt ?? null,
          // Middle of the request: closest browser time to the server's `serverNow`.
          offsetMs: clockOffset(data.serverNow, Math.round((sentAt + receivedAt) / 2)),
          passPct: typeof data.passPct === 'number' ? data.passPct : quiz.item.settings.passPct,
        };
        const same = restore && restore.attemptId === data.attemptId;
        if (!same) clearDraft(store, key);
        setAnswers(same ? restore.answers : {});
        setPage(same ? Math.min(restore.page, Math.max(run.questions.length - 1, 0)) : 0);
        if (data.attemptsLeft !== undefined) setAttemptsLeft(data.attemptsLeft);
        setStage({ kind: 'running', run });
      } catch (err) {
        if (!live.current) return;
        if (err instanceof SiteApiError && err.code === 'NO_ATTEMPTS_LEFT') setAttemptsLeft(0);
        clearDraft(store, key);
        setStage({ kind: 'intro' });
        setError(siteErrorMessage(err));
      } finally {
        if (live.current) setBusy(false);
      }
    },
    [courseId, quizId, quiz.item.settings.passPct, store, key],
  );

  // Open: resume or submit a stored draft (reload during an attempt), else the start screen.
  useEffect(() => {
    const draft = readDraft(store, key);
    const action = draftAction(draft, Date.now());
    if (draft && action === 'submit') {
      setStage({ kind: 'intro' });
      void submitNow(draft.attemptId, null, draft.answers, quiz.item.settings.passPct);
    } else if (draft && action === 'resume') {
      void start({ attemptId: draft.attemptId, answers: draft.answers, page: draft.page });
    } else {
      setStage({ kind: 'intro' });
    }
    // Runs once per quiz item (the parent keys this component by item id).
  }, []);

  // Keep the draft in session storage while an attempt runs (QZ-04).
  const running = stage.kind === 'running' ? stage.run : null;
  useEffect(() => {
    if (!running) return;
    writeDraft(store, key, { attemptId: running.attemptId, deadlineAt: running.deadlineAt, page, answers });
  }, [running, answers, page, store, key]);

  const setAnswer = useCallback((questionId: string, answer: Answer) => {
    setAnswers((old) => ({ ...old, [questionId]: answer }));
  }, []);

  if (stage.kind === 'booting' || (stage.kind === 'intro' && submitting)) {
    return <Spinner label={submitting ? QUIZ.submitting : undefined} />;
  }

  if (stage.kind === 'running') {
    const run = stage.run;
    return (
      <QuizRunner
        questions={run.questions}
        answers={answers}
        page={page}
        deadlineAt={run.deadlineAt}
        offsetMs={run.offsetMs}
        submitting={submitting}
        error={error}
        onAnswer={setAnswer}
        onPage={setPage}
        onSubmit={() => void submitNow(run.attemptId, run.questions, answersRef.current, run.passPct)}
        onExpire={() => void submitNow(run.attemptId, run.questions, answersRef.current, run.passPct)}
      />
    );
  }

  if (stage.kind === 'result') {
    return <QuizResult result={stage.result} passPct={stage.passPct} preview={preview} onRetry={() => void start(null)} />;
  }

  return (
    <QuizIntro
      summary={quiz.item.summary}
      questionCount={quiz.item.questionCount}
      settings={quiz.item.settings}
      attemptsLeft={attemptsLeft}
      last={last}
      inProgress={inProgress}
      preview={preview}
      busy={busy}
      error={error}
      onStart={() => void start(null)}
    />
  );
};
