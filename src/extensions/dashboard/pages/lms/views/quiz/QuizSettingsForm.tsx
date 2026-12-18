/**
 * Quiz settings (chunk 016; QZ-03): time limit, attempts, passing grade, question order, questions per
 * attempt, show answers, required to pass. Ranges match `validation.ts` (`LIMITS`); defaults come from the
 * server (site defaults, `defaults.DEFAULT_QUIZ_SETTINGS`). The server keeps "questions per attempt"
 * within the question count on save.
 */
import type { FC, ReactNode } from 'react';
import type { QuestionOrder, QuizSettings } from '../../../../../../lib/types.ts';
import { LIMITS } from '../../../../../../lib/validation.ts';
import { Card, NumberField, SelectField, Switch } from '../../components/ui.tsx';

const ORDERS: ReadonlyArray<{ id: QuestionOrder; label: string }> = [
  { id: 'fixed', label: 'As set' },
  { id: 'random', label: 'Random' },
];

/** Label, one line of help and a switch on the right (same layout as the course Settings tab). */
const SwitchRow: FC<{ label: string; hint: ReactNode; error?: string; checked: boolean; onChange: (checked: boolean) => void }> = ({
  label,
  hint,
  error,
  checked,
  onChange,
}) => (
  <div className="lms-switch-row">
    <div style={{ minWidth: 0 }}>
      <p className="wx-label" style={{ margin: 0 }}>
        {label}
      </p>
      <p className={'wx-hint' + (error ? ' lms-field-error' : '')} style={{ margin: 0 }} role={error ? 'alert' : undefined}>
        {error || hint}
      </p>
    </div>
    <Switch label={label} checked={checked} onChange={onChange} />
  </div>
);

const errorHint = (error: string | undefined, hint: ReactNode): ReactNode =>
  error ? (
    <span className="lms-field-error" role="alert">
      {error}
    </span>
  ) : (
    hint
  );

export const QuizSettingsForm: FC<{
  settings: QuizSettings;
  questionCount: number;
  /** Keyed by `settings.<key>`. */
  errors: Record<string, string>;
  onChange: (patch: Partial<QuizSettings>) => void;
}> = ({ settings: s, questionCount, errors, onChange }) => {
  const e = (key: keyof QuizSettings) => errors['settings.' + key];
  const poolHint =
    s.poolSize > questionCount
      ? `This quiz has ${questionCount} ${questionCount === 1 ? 'question' : 'questions'}, so students get all of them`
      : s.poolSize > 0
        ? `Each attempt draws ${s.poolSize} of the ${questionCount} questions at random`
        : '0 = all questions';

  return (
    <>
      <Card title="Attempts" subtitle="How students take this quiz">
        <div className="lms-q-grid">
          <NumberField
            label="Time limit"
            value={s.timeLimitMin}
            min={0}
            max={LIMITS.timeLimitMin}
            suffix="min"
            hint={errorHint(e('timeLimitMin'), `0 = no time limit, up to ${LIMITS.timeLimitMin}`)}
            onChange={(v) => onChange({ timeLimitMin: Math.round(v) })}
          />
          <NumberField
            label="Attempts allowed"
            value={s.attemptsAllowed}
            min={0}
            max={LIMITS.attemptsAllowed}
            hint={errorHint(e('attemptsAllowed'), `0 = unlimited, up to ${LIMITS.attemptsAllowed}`)}
            onChange={(v) => onChange({ attemptsAllowed: Math.round(v) })}
          />
          <NumberField
            label="Passing grade"
            value={s.passPct}
            min={0}
            max={100}
            suffix="%"
            hint={errorHint(e('passPct'), 'Score needed to pass, 0 to 100')}
            onChange={(v) => onChange({ passPct: v })}
          />
        </div>
      </Card>

      <Card title="Questions" subtitle="Which questions each attempt shows">
        <div className="lms-q-grid">
          <SelectField
            label="Question order"
            value={s.order}
            options={ORDERS}
            hint={errorHint(
              e('order'),
              s.order === 'random' ? 'Questions and answer options are shuffled for each attempt' : 'Questions show in the order of the list',
            )}
            onChange={(order) => onChange({ order })}
          />
          <NumberField
            label="Questions per attempt"
            value={s.poolSize}
            min={0}
            max={LIMITS.questions}
            hint={errorHint(e('poolSize'), poolHint)}
            onChange={(v) => onChange({ poolSize: Math.round(v) })}
          />
        </div>
      </Card>

      <Card title="Results">
        <div className="wx-stack">
          <SwitchRow
            label="Show answers after finish"
            hint="Students see each question with their answer, the correct answer and the explanation. When off, only the score"
            error={e('showAnswers')}
            checked={s.showAnswers}
            onChange={(showAnswers) => onChange({ showAnswers })}
          />
          <SwitchRow
            label="Required to pass"
            hint="With strict completion, students must pass this quiz to complete the course"
            error={e('requiredToPass')}
            checked={s.requiredToPass}
            onChange={(requiredToPass) => onChange({ requiredToPass })}
          />
        </div>
      </Card>
    </>
  );
};
