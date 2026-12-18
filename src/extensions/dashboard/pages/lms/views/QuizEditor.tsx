/**
 * Quiz editor (chunk 016; QZ-01, QZ-02, QZ-03): tabs Questions and Settings (title, summary, quiz settings),
 * one Save for the whole quiz.
 *
 * Endpoints (chunk 011): GET `/quizzes?id=` → `{ quiz }` (with answer keys, owner only);
 * PUT `/quizzes { id, quiz }` → `{ quiz, course }`. Only changed parts are sent (title, summary, settings,
 * or the whole question list). New questions and options go with `id: ''`; the server makes the ids and
 * keeps known ones, so past attempts still match.
 * Checks before PUT: the same `parseQuizUpdate` the server uses (shapes, settings ranges), then the same
 * `grading.validateQuestions` (shared import) on the parsed questions with stand-in ids for new ones.
 * After a refused Save the messages stay live and update as the owner edits. The server stays the authority:
 * its 400 names the question ("Question N: …") and is shown on that question.
 * The returned `course` is not kept: the course editor loads the course again when it opens.
 * Unsaved edits: `useUnsaved().setDirty('quiz', …)`; Back and the shell tab bar ask before leaving.
 */
import { useCallback, useEffect, useMemo, useState, type FC } from 'react';
import { normalizeQuizSettings } from '../../../../../lib/defaults.ts';
import { validateQuestions } from '../../../../../lib/grading.ts';
import type { Quiz, QuizSettings, QuestionType } from '../../../../../lib/types.ts';
import { LIMITS, parseQuizUpdate, type QuestionInput } from '../../../../../lib/validation.ts';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { Card, ErrorState, IconBack, InlineError, LoadingState, TextAreaField, TextField } from '../components/ui.tsx';
import { apiRequest, errorMessage, notify, useApi } from '../hooks/useApi.ts';
import { useUnsaved } from '../hooks/useUnsavedGuard.ts';
import { QuestionList } from './quiz/QuestionList.tsx';
import {
  QuestionEditor,
  duplicateQuestion,
  newQuestion,
  toQuestionDraft,
  toQuestionInput,
  type QuestionDraft,
} from './quiz/QuestionEditor.tsx';
import { QuizSettingsForm } from './quiz/QuizSettingsForm.tsx';

// ---------- draft ----------

export interface QuizDraft {
  title: string;
  summary: string;
  settings: QuizSettings;
  questions: QuestionDraft[];
}

export function toQuizDraft(quiz: Quiz): QuizDraft {
  return {
    title: quiz.title,
    summary: quiz.summary,
    settings: normalizeQuizSettings(quiz.settings),
    questions: (quiz.questions ?? []).map(toQuestionDraft),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The PUT `quiz` body: only parts that differ from the loaded quiz. Empty object = nothing to save. */
export function quizChanges(draft: QuizDraft, base: QuizDraft): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (draft.title !== base.title) out.title = draft.title;
  if (draft.summary !== base.summary) out.summary = draft.summary;
  if (!same(draft.settings, base.settings)) out.settings = draft.settings;
  const questions = draft.questions.map(toQuestionInput);
  if (!same(questions, base.questions.map(toQuestionInput))) out.questions = questions;
  return out;
}

/** Messages keyed by 0-based question index; '' for messages about the whole list. */
type IndexedErrors = Record<string, string[]>;

function addError(out: IndexedErrors, key: string, message: string) {
  (out[key] ??= []).push(message);
}

/** Question number in a message ("Question 3: …") or a field path (`quiz.questions[2].text`) → 0-based index. */
function questionIndexOf(text: string): number | null {
  const path = /^quiz\.questions\[(\d+)\]/.exec(text);
  if (path) return Number(path[1]);
  const named = /^Question (\d+)/.exec(text);
  return named ? Number(named[1]) - 1 : null;
}

/**
 * Same checks as the server for the question list: shapes with `parseQuizUpdate`, then
 * `grading.validateQuestions` on the parsed questions. New questions/options get stand-in ids here only
 * (the server makes the real ones), so "missing id" never shows for them.
 */
export function checkQuestions(questions: QuestionInput[]): IndexedErrors {
  const out: IndexedErrors = {};
  const parsed = parseQuizUpdate({ id: 'check', quiz: { questions } });
  if (!parsed.ok) {
    const index = questionIndexOf(parsed.error.field);
    addError(out, index === null ? '' : String(index), index === null ? parsed.error.message : `Question ${index + 1}: ${parsed.error.message}`);
    return out;
  }
  const withIds = (parsed.value.quiz.questions ?? []).map((q, i) => ({
    ...q,
    id: q.id || `new-q${i}`,
    ...(q.options ? { options: q.options.map((o, j) => ({ ...o, id: o.id || `new-q${i}-o${j}` })) } : {}),
  }));
  for (const message of validateQuestions(withIds)) {
    const index = questionIndexOf(message);
    addError(out, index === null ? '' : String(index), message);
  }
  return out;
}

type TabId = 'questions' | 'settings';
const TABS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: 'questions', label: 'Questions' },
  { id: 'settings', label: 'Settings' },
];

/** Field errors keyed by path without `quiz.`: `title`, `summary`, `settings.passPct`. */
type FieldErrors = Record<string, string>;

// ---------- editor ----------

export const QuizEditor: FC<{
  id: string;
  /** Back to the course editor (Curriculum tab) of this quiz's course. */
  onBack: (courseId: string) => void;
}> = ({ id, onBack }) => {
  const loaded = useApi<{ quiz: Quiz }>('quizzes', { id });
  const { setDirty, leave } = useUnsaved();
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [base, setBase] = useState<QuizDraft | null>(null);
  const [draft, setDraft] = useState<QuizDraft | null>(null);
  const [tab, setTab] = useState<TabId>('questions');
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  /** True after a refused Save: question messages are worked out live from the draft. */
  const [checking, setChecking] = useState(false);
  /** Server message for one question (by key), cleared on the next question edit. */
  const [serverErrors, setServerErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteKey, setDeleteKey] = useState<string | null>(null);

  const adopt = useCallback((next: Quiz, keepOpenIndex?: number) => {
    const fresh = toQuizDraft(next);
    setQuiz(next);
    setBase(fresh);
    setDraft(fresh);
    setFieldErrors({});
    setServerErrors({});
    setChecking(false);
    setFormError('');
    setOpenKey(keepOpenIndex !== undefined && keepOpenIndex >= 0 ? (fresh.questions[keepOpenIndex]?.key ?? null) : null);
  }, []);

  useEffect(() => {
    if (loaded.data?.quiz) adopt(loaded.data.quiz);
  }, [loaded.data, adopt]);

  const changes = useMemo(() => (draft && base ? quizChanges(draft, base) : {}), [draft, base]);
  const dirty = Object.keys(changes).length > 0;

  useEffect(() => {
    setDirty('quiz', dirty);
  }, [dirty, setDirty]);
  useEffect(() => () => setDirty('quiz', false), [setDirty]);

  /** Messages per question key: live client checks after a refused Save, plus the server's message. */
  const errorsByKey = useMemo(() => {
    const out: Record<string, string[]> = { ...serverErrors };
    if (!draft || !checking) return { byKey: out, general: [] as string[] };
    const indexed = checkQuestions(draft.questions.map(toQuestionInput));
    for (const [index, messages] of Object.entries(indexed)) {
      if (index === '') continue;
      const key = draft.questions[Number(index)]?.key;
      if (key) out[key] = [...(out[key] ?? []), ...messages];
    }
    return { byKey: out, general: indexed[''] ?? [] };
  }, [draft, checking, serverErrors]);

  const updateQuestions = useCallback((fn: (questions: QuestionDraft[]) => QuestionDraft[]) => {
    setDraft((current) => (current ? { ...current, questions: fn(current.questions) } : current));
    setServerErrors({});
    setFormError('');
  }, []);

  const setField = (key: 'title' | 'summary', value: string) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
    setFieldErrors((current) => {
      if (!(key in current)) return current;
      const copy = { ...current };
      delete copy[key];
      return copy;
    });
    setFormError('');
  };

  const setSettings = (patch: Partial<QuizSettings>) => {
    setDraft((current) => (current ? { ...current, settings: { ...current.settings, ...patch } } : current));
    setFieldErrors((current) => {
      const copy = { ...current };
      for (const key of Object.keys(patch)) delete copy['settings.' + key];
      return copy;
    });
    setFormError('');
  };

  // ---------- question actions ----------

  const scrollTo = (key: string) =>
    requestAnimationFrame(() => document.getElementById('lms-q-' + key)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));

  const addQuestion = (type: QuestionType) => {
    const q = newQuestion(type);
    updateQuestions((list) => [...list, q]);
    setOpenKey(q.key);
    scrollTo(q.key);
  };

  const duplicate = (key: string) => {
    const source = draft?.questions.find((q) => q.key === key);
    if (!source) return;
    const copy = duplicateQuestion(source);
    updateQuestions((list) => {
      const index = list.findIndex((q) => q.key === key);
      return index < 0 ? list : [...list.slice(0, index + 1), copy, ...list.slice(index + 1)];
    });
    setOpenKey(copy.key);
    scrollTo(copy.key);
  };

  const move = (key: string, toIndex: number) =>
    updateQuestions((list) => {
      const from = list.findIndex((q) => q.key === key);
      if (from < 0) return list;
      const next = list.slice();
      const [item] = next.splice(from, 1);
      next.splice(Math.max(0, Math.min(toIndex, next.length)), 0, item);
      return next;
    });

  const confirmDelete = () => {
    const key = deleteKey;
    setDeleteKey(null);
    if (!key) return;
    updateQuestions((list) => list.filter((q) => q.key !== key));
    if (openKey === key) setOpenKey(null);
  };

  // ---------- save ----------

  const showFirstQuestionError = (byIndex: IndexedErrors, questions: QuestionDraft[]) => {
    const first = Object.keys(byIndex)
      .filter((k) => k !== '')
      .map(Number)
      .sort((a, b) => a - b)[0];
    setTab('questions');
    if (first !== undefined && questions[first]) {
      setOpenKey(questions[first].key);
      scrollTo(questions[first].key);
    }
  };

  const save = async () => {
    if (!quiz || !draft || !dirty || saving) return;
    setFormError('');

    // Same checks as the server, so each field and question shows its own message.
    const local = parseQuizUpdate({ id: quiz._id, quiz: changes });
    if (!local.ok) {
      const field = local.error.field;
      const index = questionIndexOf(field);
      if (index !== null) {
        setChecking(true);
        showFirstQuestionError({ [String(index)]: [local.error.message] }, draft.questions);
      } else {
        const key = field.replace(/^quiz\./, '');
        if (key === 'title' || key === 'summary' || key.startsWith('settings.')) {
          setFieldErrors({ [key]: local.error.message });
          setTab('settings');
        } else setFormError(local.error.message);
      }
      return;
    }
    if (changes.questions) {
      const found = checkQuestions(draft.questions.map(toQuestionInput));
      if (Object.keys(found).length) {
        setChecking(true);
        if (found['']) setFormError(found[''][0]);
        showFirstQuestionError(found, draft.questions);
        notify('Check the marked questions, then save again', 'error');
        return;
      }
    }

    const openIndex = openKey ? draft.questions.findIndex((q) => q.key === openKey) : -1;
    setSaving(true);
    try {
      const result = await apiRequest<{ quiz: Quiz }>('quizzes', { method: 'PUT', body: { id: quiz._id, quiz: changes } });
      adopt(result.quiz, openIndex);
      notify('Quiz saved');
    } catch (failure) {
      console.error('[lms] quiz save failed', failure);
      const message = errorMessage(failure);
      const index = questionIndexOf(message);
      const target = index !== null ? draft.questions[index] : undefined;
      if (target) {
        setServerErrors({ [target.key]: [message] });
        showFirstQuestionError({ [String(index)]: [message] }, draft.questions);
      } else setFormError(message);
      notify(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    if (quiz) adopt(quiz);
  };

  const back = () => {
    if (quiz) leave(() => onBack(quiz.courseId));
  };

  if (loaded.loading && !quiz) return <LoadingState text="Loading quiz" />;
  if (loaded.error && !quiz) return <ErrorState title="Could not load this quiz" message={loaded.error} onRetry={loaded.reload} />;
  if (!quiz || !draft) return null;

  const count = draft.questions.length;
  const points = draft.questions.reduce((sum, q) => sum + (Number.isFinite(q.points) ? q.points : 0), 0);
  const questionsBad = Object.values(errorsByKey.byKey).some((m) => m.length > 0) || errorsByKey.general.length > 0;
  const settingsBad = Object.keys(fieldErrors).length > 0;
  const deleteIndex = deleteKey ? draft.questions.findIndex((q) => q.key === deleteKey) : -1;

  const saveButtons = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--wx-space-8)' }}>
      {dirty && (
        <button type="button" className="wx-btn wx-btn--ghost" disabled={saving} onClick={discard}>
          Discard changes
        </button>
      )}
      <button type="button" className="wx-btn" disabled={!dirty || saving} onClick={() => void save()}>
        {saving ? 'Saving' : dirty ? 'Save' : 'Saved'}
      </button>
    </div>
  );

  return (
    <>
      <div>
        <button type="button" className="wx-btn wx-btn--ghost wx-btn--sm" onClick={back}>
          <IconBack />
          Back to curriculum
        </button>
      </div>

      <section className="wx-card lms-card">
        <div className="lms-card-head">
          <div style={{ minWidth: 0 }}>
            <h3 className="wx-card__title">{draft.title.trim() || 'Untitled quiz'}</h3>
            <p className="wx-card__sub">
              Quiz · {count === 1 ? '1 question' : `${count} questions`} · {points === 1 ? '1 point' : `${points} points`}
              {dirty && <span className="wx-hint"> · Unsaved changes</span>}
            </p>
          </div>
          <div className="lms-card-action">{saveButtons}</div>
        </div>
      </section>

      <InlineError message={formError} />

      <nav className="wx-tabs" role="tablist" aria-label="Quiz sections" style={{ marginBottom: 0 }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={'quiz-tab-' + t.id}
            aria-selected={tab === t.id}
            aria-controls="quiz-tabpanel"
            className="wx-tab"
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.id === 'questions' && <span className="wx-count">{count}</span>}
            {((t.id === 'questions' && questionsBad) || (t.id === 'settings' && settingsBad)) && (
              <span className="wx-badge wx-badge--danger">Check</span>
            )}
          </button>
        ))}
      </nav>

      <div role="tabpanel" id="quiz-tabpanel" aria-labelledby={'quiz-tab-' + tab} className="wx-stack">
        {tab === 'questions' && (
          <Card title="Questions" subtitle="Students answer these in order, or shuffled if you turn on random order in Settings">
            {errorsByKey.general.length > 0 && <InlineError message={errorsByKey.general[0]} />}
            <QuestionList
              questions={draft.questions}
              openKey={openKey}
              errors={errorsByKey.byKey}
              onToggle={(key) => setOpenKey((current) => (current === key ? null : key))}
              onAdd={addQuestion}
              onDuplicate={duplicate}
              onDelete={setDeleteKey}
              onMove={move}
              renderEditor={(q, index) => (
                <QuestionEditor
                  question={q}
                  number={index + 1}
                  errors={errorsByKey.byKey[q.key] ?? []}
                  onChange={(next) => updateQuestions((list) => list.map((x) => (x.key === next.key ? next : x)))}
                />
              )}
            />
          </Card>
        )}
        {tab === 'settings' && (
          <>
            <Card title="Details" subtitle="Shown to students before they start">
              <div className="wx-stack">
                <TextField
                  label="Quiz title"
                  value={draft.title}
                  maxLength={LIMITS.title}
                  error={fieldErrors.title}
                  onChange={(v) => setField('title', v)}
                />
                <TextAreaField
                  label="Summary (optional)"
                  value={draft.summary}
                  maxLength={LIMITS.quizSummary}
                  error={fieldErrors.summary}
                  placeholder="What this quiz checks"
                  onChange={(v) => setField('summary', v)}
                />
              </div>
            </Card>
            <QuizSettingsForm settings={draft.settings} questionCount={count} errors={fieldErrors} onChange={setSettings} />
          </>
        )}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{saveButtons}</div>

      <ConfirmModal
        open={deleteKey !== null}
        title={deleteIndex >= 0 ? `Delete question ${deleteIndex + 1}?` : 'Delete this question?'}
        description="It is removed from the quiz when you save"
        confirmLabel="Delete"
        onCancel={() => setDeleteKey(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
};
