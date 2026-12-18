/**
 * One quiz question (QZ-02 types) as a labelled form group. Question and option texts are plain text from
 * the server (`PublicQuestion`, no keys); React escapes them. Native radio / checkbox / input / textarea
 * controls keep keyboard use and screen reader labels (NFR-05).
 */
import { useId, type FC } from 'react';
import type { Answer, PublicQuestion } from '../../../../lib/types.ts';
import { BLANK_INPUT_MAX, blankCount, blankParts, chosenOptionIds, points, setBlank, toggleOption } from './quiz-player.logic.ts';
import { QUIZ } from './lms-player.strings.ts';
import { CheckIcon } from './player-icons.tsx';
import styles from './lms-player.module.css';

export interface QuestionViewProps {
  question: PublicQuestion;
  index: number;
  total: number;
  answer: Answer | undefined;
  onChange: (answer: Answer) => void;
}

function hint(type: PublicQuestion['type']): string {
  switch (type) {
    case 'true_false':
      return QUIZ.trueFalse;
    case 'single':
      return QUIZ.chooseOne;
    case 'multiple':
      return QUIZ.chooseMany;
    case 'fill_blank':
      return QUIZ.fillBlanks;
    case 'open_ended':
      return QUIZ.writeAnswer;
  }
}

export const QuestionView: FC<QuestionViewProps> = ({ question: q, index, total, answer, onChange }) => {
  const id = useId();
  const chosen = chosenOptionIds(answer);

  let body;
  if (q.type === 'true_false' || q.type === 'single' || q.type === 'multiple') {
    const multiple = q.type === 'multiple';
    body = (
      <div className={styles.options}>
        {(q.options ?? []).map((o) => (
          <label key={o.id} className={styles.option} data-checked={chosen.includes(o.id)}>
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={`${id}-q`}
              value={o.id}
              checked={chosen.includes(o.id)}
              onChange={() => onChange(multiple ? toggleOption(q, answer, o.id) : { optionId: o.id })}
            />
            <span className={styles.optionMark} data-type={multiple ? 'checkbox' : 'radio'} aria-hidden="true">
              {multiple && <CheckIcon size={12} />}
            </span>
            <span className={styles.optionText}>{o.text}</span>
          </label>
        ))}
      </div>
    );
  } else if (q.type === 'fill_blank') {
    const count = blankCount(q);
    const parts = blankParts(q.template);
    const values = answer && 'blanks' in answer ? answer.blanks : [];
    body = (
      <p className={styles.blankText}>
        {parts.map((part, i) => (
          <span key={i}>
            {part}
            {i < count && (
              <input
                className={styles.blankInput}
                type="text"
                aria-label={QUIZ.blankLabel(i + 1)}
                maxLength={BLANK_INPUT_MAX}
                autoComplete="off"
                value={values[i] ?? ''}
                onChange={(e) => onChange(setBlank(answer, count, i, e.target.value))}
              />
            )}
          </span>
        ))}
      </p>
    );
  } else {
    const max = q.maxChars ?? 500;
    const text = answer && 'text' in answer ? answer.text : '';
    body = (
      <div className={styles.openAnswer}>
        <textarea
          className={styles.textarea}
          aria-labelledby={`${id}-text`}
          aria-describedby={`${id}-count`}
          maxLength={max}
          rows={6}
          value={text}
          onChange={(e) => onChange({ text: e.target.value.slice(0, max) })}
        />
        <span id={`${id}-count`} className={styles.charCount}>
          {QUIZ.charsLeft(Math.max(0, max - text.length))}
        </span>
      </div>
    );
  }

  return (
    <fieldset className={styles.question}>
      <legend className={styles.questionHead}>
        <span className={styles.questionEyebrow}>
          <span className={styles.questionNumber}>{QUIZ.questionOf(index + 1, total)}</span>
          <span className={styles.questionPoints}>{QUIZ.points(points(q.points))}</span>
        </span>
        <span id={`${id}-text`} className={styles.questionText}>
          {q.text}
        </span>
      </legend>
      <p className={styles.questionHint}>{hint(q.type)}</p>
      {body}
    </fieldset>
  );
};
