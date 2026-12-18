/**
 * One question of the quiz editor (chunk 016; QZ-01, QZ-02): type, text, points, explanation and the
 * type-specific fields (true or false answer, options with correct marks, text with `{blank}` markers and
 * accepted answers, open-ended character limit).
 *
 * Draft model: one flat `QuestionDraft` per question, so switching the type keeps the text, points and
 * explanation. `toQuestionInput` turns it into the PUT body shape (`validation.QuestionInput`); new
 * questions and options are sent with `id: ''` and the server makes the ids (chunk 011 `buildQuestions`).
 * Limits come from `grading.ts`, the same module the server validates with.
 * WDS `Radio` / `Checkbox` for correct marks (props checked with `.agents/skills/wix-design-system`).
 */
import { useId, type FC } from 'react';
import { Checkbox, Radio } from '@wix/design-system';
import {
  BLANK_ANSWERS_MAX,
  BLANK_MARKER,
  BLANK_TEXT_MAX,
  BLANKS_MAX,
  EXPLANATION_MAX,
  OPEN_ENDED_DEFAULT_CHARS,
  OPEN_ENDED_MAX_CHARS,
  OPTION_TEXT_MAX,
  OPTIONS_MAX,
  OPTIONS_MIN,
  POINTS_MAX,
  POINTS_MIN,
  QUESTION_TEXT_MAX,
  QUESTION_TYPES,
  TEMPLATE_MAX,
  countBlanks,
} from '../../../../../../lib/grading.ts';
import type { Question, QuestionType } from '../../../../../../lib/types.ts';
import type { QuestionInput } from '../../../../../../lib/validation.ts';
import { ListField } from '../../components/ListField.tsx';
import { Field, IconClose, IconPlus, NumberField, SelectField, TextAreaField } from '../../components/ui.tsx';

// ---------- draft model ----------

export interface OptionDraft {
  /** Client key for React lists. */
  key: string;
  /** '' when new. */
  id: string;
  text: string;
  correct: boolean;
}

export interface QuestionDraft {
  /** Client key for React lists, selection and errors (ids are '' until saved). */
  key: string;
  /** '' when new. */
  id: string;
  type: QuestionType;
  text: string;
  points: number;
  explanation: string;
  /** Single and multiple choice. */
  options: OptionDraft[];
  /** True or false: which answer is correct, and the stored option ids (True, False). */
  trueIsCorrect: boolean;
  tfIds: [string, string];
  /** Fill in the blanks. Answers past the marker count are kept while typing but not sent. */
  template: string;
  answers: string[][];
  /** Open ended. */
  maxChars: number;
}

export const TYPE_LABELS: Record<QuestionType, string> = {
  true_false: 'True or false',
  single: 'Single choice',
  multiple: 'Multiple choice',
  fill_blank: 'Fill in the blanks',
  open_ended: 'Open ended',
};

const TYPE_HINTS: Record<QuestionType, string> = {
  true_false: 'Students pick True or False',
  single: 'Students pick one answer',
  multiple: 'Students pick every correct answer. Points only when all are right',
  fill_blank: 'Students type the missing words',
  open_ended: 'Students write an answer. You grade it in Quiz attempts',
};

let seq = 0;
export const newKey = (): string => `k${(seq += 1)}`;

const option = (text = '', correct = false, id = ''): OptionDraft => ({ key: newKey(), id, text, correct });

function blankDraft(type: QuestionType): QuestionDraft {
  return {
    key: newKey(),
    id: '',
    type,
    text: '',
    points: 1,
    explanation: '',
    options: type === 'single' || type === 'multiple' ? [option(), option()] : [],
    trueIsCorrect: true,
    tfIds: ['', ''],
    template: '',
    answers: [],
    maxChars: OPEN_ENDED_DEFAULT_CHARS,
  };
}

export const newQuestion = (type: QuestionType): QuestionDraft => blankDraft(type);

export function toQuestionDraft(q: Question): QuestionDraft {
  const d = blankDraft(q.type);
  d.id = q.id;
  d.text = q.text;
  d.points = q.points;
  d.explanation = q.explanation ?? '';
  switch (q.type) {
    case 'true_false':
      d.tfIds = [q.options[0]?.id ?? '', q.options[1]?.id ?? ''];
      d.trueIsCorrect = q.options[0]?.correct ?? true;
      break;
    case 'single':
    case 'multiple':
      d.options = q.options.map((o) => option(o.text, o.correct, o.id));
      break;
    case 'fill_blank':
      d.template = q.blanks.template;
      d.answers = q.blanks.answers.map((list) => [...list]);
      break;
    case 'open_ended':
      d.maxChars = q.maxChars ?? OPEN_ENDED_DEFAULT_CHARS;
      break;
  }
  return d;
}

/** A copy placed after the original: new key, no ids (the server makes new ones). */
export function duplicateQuestion(d: QuestionDraft): QuestionDraft {
  return {
    ...d,
    key: newKey(),
    id: '',
    options: d.options.map((o) => option(o.text, o.correct)),
    tfIds: ['', ''],
    answers: d.answers.map((list) => [...list]),
  };
}

/** Another type: text, points and explanation stay; choice options carry over between single and multiple. */
export function changeType(d: QuestionDraft, type: QuestionType): QuestionDraft {
  const next = { ...d, type };
  if (type === 'single' || type === 'multiple') {
    let options = d.options.length ? d.options : [option(), option()];
    if (type === 'single') {
      let seen = false;
      options = options.map((o) => {
        const keep = o.correct && !seen;
        if (o.correct) seen = true;
        return keep === o.correct ? o : { ...o, correct: keep };
      });
    }
    next.options = options;
  }
  return next;
}

/** The PUT body shape of one question (`validation.QuestionInput`). */
export function toQuestionInput(d: QuestionDraft): QuestionInput {
  const base = { id: d.id, type: d.type, text: d.text, points: d.points, explanation: d.explanation };
  switch (d.type) {
    case 'true_false':
      return {
        ...base,
        options: [
          { id: d.tfIds[0], text: 'True', correct: d.trueIsCorrect },
          { id: d.tfIds[1], text: 'False', correct: !d.trueIsCorrect },
        ],
      };
    case 'single':
    case 'multiple':
      return { ...base, options: d.options.map((o) => ({ id: o.id, text: o.text, correct: o.correct })) };
    case 'fill_blank': {
      const count = Math.min(countBlanks(d.template), BLANKS_MAX);
      return {
        ...base,
        blanks: { template: d.template, answers: Array.from({ length: count }, (_, i) => [...(d.answers[i] ?? [])]) },
      };
    }
    case 'open_ended':
      return { ...base, maxChars: d.maxChars };
  }
}

/** One line for the question list. */
export function questionSummary(d: QuestionDraft): string {
  const text = d.text.trim().replace(/\s+/g, ' ');
  return text || 'Question text not added yet';
}

// ---------- editor ----------

const TYPE_OPTIONS = QUESTION_TYPES.map((t) => ({ id: t, label: TYPE_LABELS[t] }));

export const QuestionEditor: FC<{
  question: QuestionDraft;
  /** 1-based, used in labels. */
  number: number;
  /** Messages from `grading.validateQuestion` (client) or the server. */
  errors: string[];
  onChange: (next: QuestionDraft) => void;
}> = ({ question: q, number, errors, onChange }) => {
  const radioName = useId();
  const set = (patch: Partial<QuestionDraft>) => onChange({ ...q, ...patch });

  const setOption = (index: number, patch: Partial<OptionDraft>) =>
    set({ options: q.options.map((o, i) => (i === index ? { ...o, ...patch } : o)) });
  const markOnly = (index: number) => set({ options: q.options.map((o, i) => ({ ...o, correct: i === index })) });
  const removeOption = (index: number) => set({ options: q.options.filter((_, i) => i !== index) });
  const addOption = () => {
    if (q.options.length < OPTIONS_MAX) set({ options: [...q.options, option()] });
  };

  const blankCount = countBlanks(q.template);
  const setAnswers = (index: number, values: string[]) => {
    const answers = Array.from({ length: Math.max(q.answers.length, index + 1) }, (_, i) => q.answers[i] ?? []);
    answers[index] = values;
    set({ answers });
  };
  const insertBlank = () => {
    if (blankCount >= BLANKS_MAX) return;
    const sep = q.template && !/\s$/.test(q.template) ? ' ' : '';
    const template = (q.template + sep + BLANK_MARKER).slice(0, TEMPLATE_MAX);
    // A new blank starts with one empty answer box, so the owner sees where to type.
    const answers = Array.from({ length: Math.max(q.answers.length, blankCount + 1) }, (_, i) => q.answers[i] ?? []);
    if (answers[blankCount].length === 0) answers[blankCount] = [''];
    set({ template, answers });
  };

  return (
    <div className="lms-q-editor wx-stack">
      {errors.length > 0 && (
        <div className="wx-notice wx-notice--danger" role="alert">
          <ul className="lms-q-errors">
            {errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="lms-q-meta">
        <SelectField
          label="Question type"
          value={q.type}
          options={TYPE_OPTIONS}
          hint={TYPE_HINTS[q.type]}
          onChange={(type) => onChange(changeType(q, type))}
        />
        <NumberField
          label="Points"
          value={q.points}
          min={POINTS_MIN}
          max={POINTS_MAX}
          hint={`${POINTS_MIN} to ${POINTS_MAX}`}
          onChange={(v) => set({ points: Math.round(v) })}
        />
      </div>

      <TextAreaField
        label={`Question ${number}`}
        value={q.text}
        maxLength={QUESTION_TEXT_MAX}
        placeholder="Type the question"
        onChange={(text) => set({ text })}
      />

      {q.type === 'true_false' && (
        <Field label="Correct answer">
          <div role="radiogroup" aria-label="Correct answer" className="lms-q-chips">
            {[true, false].map((value) => (
              <button
                key={String(value)}
                type="button"
                role="radio"
                aria-checked={q.trueIsCorrect === value}
                className={'wx-chip' + (q.trueIsCorrect === value ? ' is-active' : '')}
                onClick={() => set({ trueIsCorrect: value })}
              >
                {value ? 'True' : 'False'}
              </button>
            ))}
          </div>
        </Field>
      )}

      {(q.type === 'single' || q.type === 'multiple') && (
        <Field
          label="Answer options"
          hint={
            q.type === 'single'
              ? `Mark the one correct answer. ${OPTIONS_MIN} to ${OPTIONS_MAX} options`
              : `Mark every correct answer. ${OPTIONS_MIN} to ${OPTIONS_MAX} options`
          }
        >
          <ul className="lms-q-options">
            {q.options.map((o, i) => (
              <li key={o.key} className="lms-q-option">
                <input
                  className="wx-input"
                  type="text"
                  autoComplete="off"
                  value={o.text}
                  maxLength={OPTION_TEXT_MAX}
                  placeholder={`Option ${i + 1}`}
                  aria-label={`Option ${i + 1}`}
                  onChange={(e) => setOption(i, { text: e.target.value })}
                />
                <span className="lms-q-option__mark">
                  {q.type === 'single' ? (
                    <Radio
                      name={radioName}
                      value={o.key}
                      checked={o.correct}
                      label="Correct"
                      ariaLabel={`Option ${i + 1} is correct`}
                      onChange={() => markOnly(i)}
                    />
                  ) : (
                    <Checkbox checked={o.correct} size="small" onChange={() => setOption(i, { correct: !o.correct })}>
                      Correct
                    </Checkbox>
                  )}
                </span>
                <button
                  type="button"
                  className="wx-icon-btn"
                  aria-label={`Remove option ${i + 1}`}
                  data-tip="Remove"
                  disabled={q.options.length <= OPTIONS_MIN}
                  onClick={() => removeOption(i)}
                >
                  <IconClose />
                </button>
              </li>
            ))}
          </ul>
          <div>
            <button
              type="button"
              className="wx-btn wx-btn--ghost wx-btn--sm"
              disabled={q.options.length >= OPTIONS_MAX}
              onClick={addOption}
            >
              <IconPlus />
              {q.options.length >= OPTIONS_MAX ? `Limit of ${OPTIONS_MAX} options reached` : 'Add option'}
            </button>
          </div>
        </Field>
      )}

      {q.type === 'fill_blank' && (
        <>
          <TextAreaField
            label="Text with blanks"
            value={q.template}
            maxLength={TEMPLATE_MAX}
            placeholder={`The capital of France is ${BLANK_MARKER}`}
            hint={`Type ${BLANK_MARKER} where students fill in a word. 1 to ${BLANKS_MAX} blanks`}
            onChange={(template) => set({ template })}
          />
          <div>
            <button type="button" className="wx-btn wx-btn--ghost wx-btn--sm" disabled={blankCount >= BLANKS_MAX} onClick={insertBlank}>
              <IconPlus />
              {blankCount >= BLANKS_MAX ? `Limit of ${BLANKS_MAX} blanks reached` : 'Insert blank'}
            </button>
          </div>
          {blankCount === 0 ? (
            <p className="wx-hint" style={{ margin: 0 }}>
              Add {BLANK_MARKER} to the text, then add the accepted answers for each blank
            </p>
          ) : (
            Array.from({ length: Math.min(blankCount, BLANKS_MAX) }, (_, i) => (
              <ListField
                key={i}
                label={`Blank ${i + 1}: accepted answers`}
                hint={`Up to ${BLANK_ANSWERS_MAX}. Capital letters and extra spaces do not matter`}
                values={q.answers[i] ?? []}
                maxItems={BLANK_ANSWERS_MAX}
                maxLength={BLANK_TEXT_MAX}
                placeholder="Accepted answer"
                addLabel="Add accepted answer"
                onChange={(values) => setAnswers(i, values)}
              />
            ))
          )}
        </>
      )}

      {q.type === 'open_ended' && (
        <NumberField
          label="Character limit"
          value={q.maxChars}
          min={1}
          max={OPEN_ENDED_MAX_CHARS}
          hint={`Longest answer a student can write, up to ${OPEN_ENDED_MAX_CHARS}. You grade these answers in Quiz attempts`}
          onChange={(v) => set({ maxChars: Math.round(v) })}
        />
      )}

      <TextAreaField
        label="Answer explanation (optional)"
        value={q.explanation}
        maxLength={EXPLANATION_MAX}
        placeholder="Why this answer is right"
        hint="Shown after the quiz when Show answers is on"
        onChange={(explanation) => set({ explanation })}
      />
    </div>
  );
};
