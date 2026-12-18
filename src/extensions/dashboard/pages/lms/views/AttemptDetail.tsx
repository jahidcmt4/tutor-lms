/**
 * Quiz attempt detail and grading (chunk 022; ADM-03): every question with the student's answer, the correct
 * answer and points. Open-ended answers get a points field (0..question points) and optional feedback; the owner
 * may also override points on auto-graded questions ("Edited by owner"). "Save grades" sends only the changed
 * marks; the server clamps the points, recomputes the attempt (pending → pass/fail), the enrollment's best result
 * and progress (PRG-03), and answers with the new state, which replaces this screen.
 *
 * Endpoints (chunk 020): GET `/attempts?id=` → `{ attempt, review, quiz }`;
 * POST `/attempt-grade { attemptId, marks }` → same + `enrollment`. 409 `CONFLICT` when another tab graded first.
 * Calls through `apiRequest` / `useApi` (https://dev.wix.com/docs/sdk/core-modules/essentials/http-client),
 * toasts through `notify` (https://dev.wix.com/docs/sdk/host-modules/dashboard/show-toast).
 * Unsaved edits: `useUnsaved().setDirty('attempt', …)`; the shell's Back and tab bar ask before leaving.
 */
import { useCallback, useEffect, useId, useMemo, useState, type FC } from 'react';
import { FEEDBACK_MAX } from '../../../../../lib/grading.ts';
import type { GradedMark } from '../../../../../lib/grading.ts';
import type { Answer, AttemptRow, QuestionType, QuizResult, ReviewQuestion } from '../../../../../lib/types.ts';
import { ErrorState, InlineError, LoadingState } from '../components/ui.tsx';
import { ApiRequestError, apiRequest, errorMessage, notify, useApi } from '../hooks/useApi.ts';
import { useUnsaved } from '../hooks/useUnsavedGuard.ts';
import { AttemptResultStatus, dateTimeText } from './AttemptsView.tsx';
import './attempts.css';

/** `GET /attempts?id=` (admin-service `AttemptDetail`). */
interface Detail {
  attempt: AttemptRow & { passPct: number; startedAt: string; gradedAt: string | null };
  review: ReviewQuestion[];
  quiz: { id: string; title: string; deleted: boolean };
}
/** `POST /attempt-grade` (admin-service `GradeAnswer`). */
interface GradeAnswer extends Detail {
  enrollment: { status: 'active' | 'completed'; progressPct: number; quizResult: QuizResult | null } | null;
}

/** What the owner typed for one question. `earned` is text so the box can be empty. */
interface GradeDraft {
  earned: string;
  feedback: string;
}
type Drafts = Record<string, GradeDraft>;

const TYPE_LABELS: Record<QuestionType, string> = {
  true_false: 'True or false',
  single: 'Single choice',
  multiple: 'Multiple choice',
  fill_blank: 'Fill in the blanks',
  open_ended: 'Open ended',
};

const markOf = (r: ReviewQuestion) => r.mark as GradedMark;
const isPending = (r: ReviewQuestion) => markOf(r).pending === true;
const pointsText = (n: number) => String(Math.round(n * 100) / 100);
const plural = (n: number, one: string, many: string) => `${pointsText(n)} ${n === 1 ? one : many}`;

/** Draft from the stored marks: a pending answer starts empty, so the owner enters the points. */
function draftsOf(review: readonly ReviewQuestion[]): Drafts {
  const out: Drafts = {};
  for (const r of review) {
    const m = markOf(r);
    out[r.question.id] = { earned: isPending(r) ? '' : pointsText(m.earned), feedback: m.feedback ?? '' };
  }
  return out;
}

function changed(a: GradeDraft | undefined, b: GradeDraft | undefined): boolean {
  return (a?.earned.trim() ?? '') !== (b?.earned.trim() ?? '') || (a?.feedback.trim() ?? '') !== (b?.feedback.trim() ?? '');
}

/** Checks the changed drafts like the server and builds the request marks, or field errors. */
function buildMarks(
  review: readonly ReviewQuestion[],
  drafts: Drafts,
  base: Drafts,
): { marks: Record<string, { earned: number; feedback?: string }>; errors: Record<string, string> } {
  const marks: Record<string, { earned: number; feedback?: string }> = {};
  const errors: Record<string, string> = {};
  for (const r of review) {
    const id = r.question.id;
    const d = drafts[id];
    if (!d || !changed(d, base[id])) continue;
    const text = d.earned.trim();
    const earned = Number(text);
    if (text === '' || !Number.isFinite(earned) || earned < 0 || earned > r.question.points) {
      errors[id] = `Enter points from 0 to ${pointsText(r.question.points)}`;
      continue;
    }
    const mark: { earned: number; feedback?: string } = { earned };
    // Always sent: '' tells the server to clear feedback saved earlier.
    mark.feedback = d.feedback.trim();
    marks[id] = mark;
  }
  return { marks, errors };
}

const Tick = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

/** Options of a choice question: what the student picked and which ones are correct. */
const ChoiceAnswer: FC<{ item: ReviewQuestion }> = ({ item }) => {
  const answer = item.answer as (Answer & { optionId?: string; optionIds?: string[] }) | null;
  const picked = new Set<string>(answer?.optionIds ?? (answer?.optionId ? [answer.optionId] : []));
  const correct = new Set(item.correctOptionIds ?? []);
  return (
    <ul className="lms-attempt-options">
      {(item.question.options ?? []).map((o) => {
        const isPicked = picked.has(o.id);
        const isCorrect = correct.has(o.id);
        return (
          <li key={o.id} className={'lms-attempt-option' + (isPicked ? ' is-picked' : '') + (isCorrect ? ' is-correct' : '')}>
            <span className="lms-attempt-option__mark" aria-hidden="true">
              {isCorrect ? <Tick /> : null}
            </span>
            <span className="lms-attempt-option__text">{o.text}</span>
            <span className="lms-attempt-option__tags">
              {isPicked && <span className="wx-badge wx-badge--brand">Student's answer</span>}
              {isCorrect && <span className="wx-badge wx-badge--success">Correct answer</span>}
            </span>
          </li>
        );
      })}
      {picked.size === 0 && <li className="wx-hint">No answer given</li>}
    </ul>
  );
};

/** Fill in the blanks: the template, then each blank with the student's text and the accepted answers. */
const BlanksAnswer: FC<{ item: ReviewQuestion }> = ({ item }) => {
  const answer = item.answer as { blanks?: string[] } | null;
  const given = answer?.blanks ?? [];
  const accepted = item.acceptedBlanks ?? [];
  const count = Math.max(item.question.blankCount ?? 0, accepted.length);
  let n = 0;
  const template = (item.question.template ?? '').split('{blank}').map((part, i, all) => (
    <span key={i}>
      {part}
      {i < all.length - 1 && <span className="lms-attempt-blank">({++n})</span>}
    </span>
  ));
  return (
    <div className="lms-attempt-blanks">
      {item.question.template && <p className="lms-attempt-template">{template}</p>}
      <table className="wx-table lms-attempt-blanks__table">
        <thead>
          <tr>
            <th scope="col">Blank</th>
            <th scope="col">Student's answer</th>
            <th scope="col">Accepted answers</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: count }, (_, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              <td>{given[i]?.trim() ? given[i] : <span className="wx-hint">No answer</span>}</td>
              <td>{(accepted[i] ?? []).join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const OpenAnswer: FC<{ item: ReviewQuestion }> = ({ item }) => {
  const text = (item.answer as { text?: string } | null)?.text ?? '';
  return text.trim() ? <p className="lms-attempt-text">{text}</p> : <p className="wx-hint">No answer given</p>;
};

/** Correct, partly correct, wrong or waiting: text, never colour alone. */
function markBadge(item: ReviewQuestion) {
  const m = markOf(item);
  if (isPending(item)) return <span className="wx-badge wx-badge--warning">Needs grading</span>;
  if (m.earned >= m.points && m.points > 0) return <span className="wx-badge wx-badge--success">Full points</span>;
  if (m.earned > 0) return <span className="wx-badge">Partly correct</span>;
  return <span className="wx-badge wx-badge--danger">No points</span>;
}

const QuestionCard: FC<{
  index: number;
  item: ReviewQuestion;
  draft: GradeDraft;
  error?: string;
  dirty: boolean;
  disabled: boolean;
  onChange: (next: GradeDraft) => void;
}> = ({ index, item, draft, error, dirty, disabled, onChange }) => {
  const pointsId = useId();
  const feedbackId = useId();
  const q = item.question;
  const m = markOf(item);
  const open = q.type === 'open_ended';
  return (
    <section className="wx-card lms-card lms-attempt-q" aria-labelledby={pointsId + '-title'}>
      <div className="lms-attempt-q__head">
        <div className="lms-attempt-q__title">
          <span className="wx-hint">
            Question {index + 1} · {TYPE_LABELS[q.type]} · {plural(q.points, 'point', 'points')}
          </span>
          <h3 className="wx-card__title" id={pointsId + '-title'}>
            {q.text}
          </h3>
        </div>
        <div className="lms-attempt-q__badges">
          {m.edited && <span className="wx-badge wx-badge--brand">Edited by owner</span>}
          {markBadge(item)}
        </div>
      </div>

      <div className="lms-attempt-q__body">
        {q.type === 'fill_blank' ? <BlanksAnswer item={item} /> : open ? <OpenAnswer item={item} /> : <ChoiceAnswer item={item} />}
        {item.explanation && (
          <p className="lms-attempt-explain">
            <span className="wx-label">Explanation</span>
            {item.explanation}
          </p>
        )}
      </div>

      <div className={'lms-attempt-grade' + (open ? ' is-open' : '')}>
        <div className={'wx-field lms-attempt-points' + (error ? ' is-invalid' : '')}>
          <label className="wx-label" htmlFor={pointsId}>
            {open ? 'Points' : 'Points (change to override)'}
          </label>
          <div className="lms-affix">
            <input
              id={pointsId}
              className="wx-input"
              type="number"
              inputMode="decimal"
              min={0}
              max={q.points}
              step={0.5}
              value={draft.earned}
              placeholder={open && isPending(item) ? 'Enter points' : undefined}
              disabled={disabled}
              aria-invalid={error ? true : undefined}
              onChange={(e) => onChange({ ...draft, earned: e.target.value })}
            />
            <span className="lms-affix__end">of {pointsText(q.points)}</span>
          </div>
          {error ? (
            <span className="wx-hint lms-field-error" role="alert">
              {error}
            </span>
          ) : (
            <span className="wx-hint">
              {m.auto ? 'Auto-graded' : 'Graded by you'}
              {dirty ? ' · Unsaved' : ''}
            </span>
          )}
        </div>
        {open && (
          <div className="wx-field lms-attempt-feedback">
            <label className="wx-label" htmlFor={feedbackId}>
              Feedback for the student (optional)
            </label>
            <textarea
              id={feedbackId}
              className="wx-input lms-textarea"
              rows={3}
              maxLength={FEEDBACK_MAX}
              value={draft.feedback}
              disabled={disabled}
              onChange={(e) => onChange({ ...draft, feedback: e.target.value })}
            />
            {draft.feedback.length >= FEEDBACK_MAX * 0.8 && (
              <span className="wx-hint">
                {draft.feedback.length} of {FEEDBACK_MAX} characters
              </span>
            )}
          </div>
        )}
        {!open && m.feedback && <p className="wx-hint">Feedback: {m.feedback}</p>}
      </div>
    </section>
  );
};

/** Back is the shell's "Back to quiz attempts" button (lms.tsx BACK_LABELS), so this view has none. */
export const AttemptDetail: FC<{ id: string }> = ({ id }) => {
  const loaded = useApi<Detail>('attempts', { id });
  const { setDirty } = useUnsaved();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [enrollment, setEnrollment] = useState<GradeAnswer['enrollment'] | undefined>(undefined);
  const [base, setBase] = useState<Drafts>({});
  const [drafts, setDrafts] = useState<Drafts>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);

  const adopt = useCallback((next: Detail) => {
    const fresh = draftsOf(next.review);
    setDetail(next);
    setBase(fresh);
    setDrafts(fresh);
    setErrors({});
    setFormError('');
    setConflict(false);
  }, []);

  useEffect(() => {
    if (loaded.data) adopt(loaded.data);
  }, [loaded.data, adopt]);

  const changedIds = useMemo(
    () => (detail ? detail.review.map((r) => r.question.id).filter((qid) => changed(drafts[qid], base[qid])) : []),
    [detail, drafts, base],
  );
  const dirty = changedIds.length > 0;

  useEffect(() => {
    setDirty('attempt', dirty);
  }, [dirty, setDirty]);
  useEffect(() => () => setDirty('attempt', false), [setDirty]);

  const edit = (qid: string, next: GradeDraft) => {
    setDrafts((current) => ({ ...current, [qid]: next }));
    setErrors((current) => {
      if (!current[qid]) return current;
      const copy = { ...current };
      delete copy[qid];
      return copy;
    });
    setFormError('');
  };

  const save = async () => {
    if (!detail || !dirty || saving) return;
    const { marks, errors: local } = buildMarks(detail.review, drafts, base);
    if (Object.keys(local).length > 0) {
      setErrors(local);
      setFormError('Some points are missing or out of range');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const result = await apiRequest<GradeAnswer>('attempt-grade', {
        method: 'POST',
        body: { attemptId: detail.attempt._id, marks },
      });
      adopt(result);
      setEnrollment(result.enrollment);
      const a = result.attempt;
      notify(
        a.status === 'pending_review'
          ? 'Grades saved. Some answers still need grading'
          : `Grades saved. Result: ${a.result === 'pass' ? 'Passed' : 'Not passed'}, ${a.pct}%`,
      );
    } catch (failure) {
      console.error('[lms] grade save failed', failure);
      const message = errorMessage(failure);
      if (failure instanceof ApiRequestError && failure.code === 'CONFLICT') setConflict(true);
      setFormError(message);
      notify(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    setDrafts(base);
    setErrors({});
    setFormError('');
  };

  const reload = () => {
    setDirty('attempt', false);
    loaded.reload();
  };

  if (loaded.loading && !detail) return <LoadingState text="Loading attempt" />;
  if (loaded.error && !detail) return <ErrorState title="Could not load this attempt" message={loaded.error} onRetry={loaded.reload} />;
  if (!detail) return null;

  const a = detail.attempt;
  const pendingCount = detail.review.filter(isPending).length;
  const saveButtons = (
    <div className="lms-attempt-actions">
      {dirty && (
        <button type="button" className="wx-btn wx-btn--ghost" disabled={saving} onClick={discard}>
          Discard changes
        </button>
      )}
      <button type="button" className="wx-btn" disabled={!dirty || saving} onClick={() => void save()}>
        {saving ? 'Saving' : dirty ? 'Save grades' : 'Saved'}
      </button>
    </div>
  );

  return (
    <>
      <section className="wx-card lms-card">
        <div className="lms-card-head">
          <div className="lms-attempt-head">
            <h3 className="wx-card__title">{a.memberName || 'Unknown student'}</h3>
            <p className="wx-card__sub">
              {detail.quiz.title || a.quizTitle || 'Deleted quiz'} · {a.courseTitle || 'Deleted course'}
              {dirty && <span className="wx-hint"> · Unsaved changes</span>}
            </p>
          </div>
          <div className="lms-card-action">{saveButtons}</div>
        </div>
        <dl className="lms-attempt-facts">
          <div>
            <dt className="wx-hint">Result</dt>
            <dd>
              <AttemptResultStatus row={a} />
            </dd>
          </div>
          <div>
            <dt className="wx-hint">Score</dt>
            <dd className="lms-attempt-num">
              {pointsText(a.earned)} of {pointsText(a.total)} points ({a.pct}%)
            </dd>
          </div>
          <div>
            <dt className="wx-hint">Pass mark</dt>
            <dd className="lms-attempt-num">{a.passPct}%</dd>
          </div>
          <div>
            <dt className="wx-hint">Submitted</dt>
            <dd>{dateTimeText(a.submittedAt)}</dd>
          </div>
          {a.gradedAt && (
            <div>
              <dt className="wx-hint">Graded</dt>
              <dd>{dateTimeText(a.gradedAt)}</dd>
            </div>
          )}
        </dl>
      </section>

      {pendingCount > 0 && (
        <div className="wx-notice wx-notice--warning" role="status">
          {pendingCount === 1 ? '1 answer needs' : `${pendingCount} answers need`} your grade. The result shows once every answer is graded
        </div>
      )}
      {enrollment !== undefined && (
        <div className="wx-notice wx-notice--success" role="status">
          {enrollment === null
            ? 'Grades saved. This student is no longer enrolled, so course progress did not change'
            : enrollment.status === 'completed'
              ? `Grades saved. The student completed the course (${enrollment.progressPct}%)`
              : `Grades saved. Course progress is now ${enrollment.progressPct}%`}
        </div>
      )}
      {detail.quiz.deleted && (
        <div className="wx-notice wx-notice--warning" role="status">
          This quiz was deleted, so its questions cannot be shown
        </div>
      )}
      {formError && (
        <div className="lms-attempt-error">
          <InlineError message={formError} />
          {conflict && (
            <button type="button" className="wx-btn wx-btn--outline wx-btn--sm" onClick={reload}>
              Reload attempt
            </button>
          )}
        </div>
      )}

      {detail.review.length === 0 && !detail.quiz.deleted && (
        <p className="wx-hint">The questions of this attempt were removed from the quiz</p>
      )}
      {detail.review.map((item, index) => {
        const qid = item.question.id;
        return (
          <QuestionCard
            key={qid}
            index={index}
            item={item}
            draft={drafts[qid] ?? { earned: '', feedback: '' }}
            error={errors[qid]}
            dirty={changedIds.includes(qid)}
            disabled={saving}
            onChange={(next) => edit(qid, next)}
          />
        );
      })}

      {detail.review.length > 0 && <div className="lms-attempt-foot">{saveButtons}</div>}
    </>
  );
};
