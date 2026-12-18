/**
 * Question list of the quiz editor (chunk 016; QZ-01): add (per type), edit (opens inline), duplicate,
 * delete and reorder (drag handle + Move up/down, the chunk 014 `SortableList`). Changes stay in the
 * editor's draft until Save.
 */
import type { FC, ReactNode } from 'react';
import { MAX_QUESTIONS, QUESTION_TYPES } from '../../../../../../lib/grading.ts';
import type { QuestionType } from '../../../../../../lib/types.ts';
import { MoveButtons, SortableList } from '../../components/SortableList.tsx';
import { IconEdit, IconPlus, IconTrash } from '../../components/ui.tsx';
import { TYPE_LABELS, questionSummary, type QuestionDraft } from './QuestionEditor.tsx';

const IconCopy = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
  </svg>
);

const pointsText = (n: number) => (n === 1 ? '1 point' : `${n} points`);

export const QuestionList: FC<{
  questions: QuestionDraft[];
  /** Key of the question open for editing, or null. */
  openKey: string | null;
  /** Messages per question key; a key with messages shows a "Check" badge. */
  errors: Record<string, string[]>;
  onToggle: (key: string) => void;
  onAdd: (type: QuestionType) => void;
  onDuplicate: (key: string) => void;
  onDelete: (key: string) => void;
  onMove: (key: string, toIndex: number) => void;
  /** The open question's editor. */
  renderEditor: (question: QuestionDraft, index: number) => ReactNode;
}> = ({ questions, openKey, errors, onToggle, onAdd, onDuplicate, onDelete, onMove, renderEditor }) => {
  const full = questions.length >= MAX_QUESTIONS;
  return (
    <div className="wx-stack">
      <SortableList
        group="quiz-questions"
        listId="questions"
        label="Questions"
        items={questions}
        getId={(q) => q.key}
        className="lms-questions"
        onMove={(key, _list, toIndex) => onMove(key, toIndex)}
        empty={<span className="wx-hint">No questions yet. Add the first one below</span>}
        renderItem={(q, index, handle) => {
          const open = q.key === openKey;
          const bad = (errors[q.key] ?? []).length > 0;
          const name = `question ${index + 1}`;
          return (
            <div className={'lms-question' + (open ? ' is-open' : '')} id={'lms-q-' + q.key}>
              <div className="lms-item__row">
                {handle}
                <span className="lms-question__num">{index + 1}</span>
                <div className="lms-item__text">
                  <button type="button" className="lms-title-link" aria-expanded={open} onClick={() => onToggle(q.key)}>
                    {questionSummary(q)}
                  </button>
                  <span className="wx-hint">
                    {TYPE_LABELS[q.type]} · {pointsText(q.points)}
                  </span>
                </div>
                {bad && <span className="wx-badge wx-badge--danger">Check</span>}
                <span className="lms-row-actions">
                  <button
                    type="button"
                    className="wx-icon-btn"
                    aria-label={(open ? 'Close ' : 'Edit ') + name}
                    aria-expanded={open}
                    data-tip={open ? 'Close' : 'Edit'}
                    onClick={() => onToggle(q.key)}
                  >
                    <IconEdit />
                  </button>
                  <button
                    type="button"
                    className="wx-icon-btn"
                    aria-label={'Duplicate ' + name}
                    data-tip="Duplicate"
                    disabled={full}
                    onClick={() => onDuplicate(q.key)}
                  >
                    <IconCopy />
                  </button>
                  <button
                    type="button"
                    className="wx-icon-btn lms-icon-danger"
                    aria-label={'Delete ' + name}
                    data-tip="Delete"
                    onClick={() => onDelete(q.key)}
                  >
                    <IconTrash />
                  </button>
                  <MoveButtons
                    id={q.key}
                    label={name}
                    onUp={index > 0 ? () => onMove(q.key, index - 1) : undefined}
                    onDown={index < questions.length - 1 ? () => onMove(q.key, index + 1) : undefined}
                  />
                </span>
              </div>
              {open && <div className="lms-question__body">{renderEditor(q, index)}</div>}
            </div>
          );
        }}
      />

      <div className="lms-q-add">
        <span className="wx-label">{full ? `Limit of ${MAX_QUESTIONS} questions reached` : 'Add a question'}</span>
        <div className="lms-q-add__buttons">
          {QUESTION_TYPES.map((t) => (
            <button key={t} type="button" className="wx-btn wx-btn--outline wx-btn--sm" disabled={full} onClick={() => onAdd(t)}>
              <IconPlus />
              {TYPE_LABELS[t]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
