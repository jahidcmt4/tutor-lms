/**
 * Student detail (chunk 021; ADM-01, ENR-04): one enrollment with its summary, the course items the member
 * completed, quiz results and quiz attempts. "Remove from course" deletes the enrollment and the member's
 * attempts in that course after a confirm, then goes back to the list.
 *
 * Endpoints (chunk 020): GET `/students?id=<enrollment id>` → `{ student, items, attempts }`,
 * DELETE `/students?id=` → `{ removed: { attempts } }`.
 */
import { useState, type FC } from 'react';
import type { AttemptRow, ItemKind, QuizResult, StudentRow } from '../../../../../lib/types.ts';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { Card, ErrorState, IconTrash, InlineError, LoadingState } from '../components/ui.tsx';
import { apiRequest, useApi, useApiAction } from '../hooks/useApi.ts';
import { ProgressCell, StudentStatus, dateText, sourceText, studentName } from './StudentsView.tsx';
import './students.css';

interface StudentItem {
  id: string;
  kind: ItemKind;
  title: string;
  topicTitle: string;
  done: boolean;
  required: boolean;
  quiz: QuizResult | null;
}

interface StudentDetailResponse {
  student: StudentRow & { lastItemId: string; certificateCode: string };
  items: StudentItem[];
  attempts: AttemptRow[];
}

function attemptResultText(a: AttemptRow): { text: string; tone: '' | 'success' | 'danger' } {
  if (a.status === 'pending_review' || a.result === 'pending') return { text: 'Pending review', tone: '' };
  if (a.timedOut && a.result !== 'pass') return { text: 'Time ran out', tone: 'danger' };
  if (a.result === 'pass') return { text: 'Passed', tone: 'success' };
  return { text: 'Not passed', tone: 'danger' };
}

function quizResultText(q: QuizResult | null): string {
  if (!q || q.attempts === 0) return 'Not taken';
  const tries = q.attempts === 1 ? '1 attempt' : `${q.attempts} attempts`;
  if (q.pending) return `Pending review, ${tries}`;
  return `Best ${Math.round(q.bestPct)}%, ${q.passed ? 'passed' : 'not passed'}, ${tries}`;
}

const IconCheck = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

/** Items grouped by topic, in curriculum order. */
function byTopic(items: StudentItem[]): Array<{ title: string; items: StudentItem[] }> {
  const groups: Array<{ title: string; items: StudentItem[] }> = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.title === item.topicTitle) last.items.push(item);
    else groups.push({ title: item.topicTitle, items: [item] });
  }
  return groups;
}

export const StudentDetail: FC<{
  /** Enrollment id from the URL. */
  id: string;
  /** Back to the Students list (also called after a remove). */
  onBack: () => void;
  /** Opens one quiz attempt (`?view=attempt&id=`), when the attempts view is wired. */
  onOpenAttempt?: (attemptId: string) => void;
}> = ({ id, onBack, onOpenAttempt }) => {
  const detail = useApi<StudentDetailResponse>('students', { id });
  const action = useApiAction();
  const [confirming, setConfirming] = useState(false);

  if (!detail.data) {
    if (detail.loading) return <LoadingState text="Loading student" />;
    return <ErrorState title="This student could not load" message={detail.error} onRetry={detail.reload} />;
  }

  const { student, items, attempts } = detail.data;
  const name = studentName(student);
  const doneCount = items.filter((i) => i.done).length;

  const remove = async () => {
    setConfirming(false);
    const result = await action.run(() => apiRequest<{ removed: { attempts: number } }>('students', { method: 'DELETE', query: { id } }), {
      success: `${name} removed from the course`,
    });
    if (result) onBack();
  };

  return (
    <div className="lms-student">
      <InlineError message={action.error} />

      <Card
        title={name}
        subtitle={student.memberEmail && student.memberEmail !== name ? student.memberEmail : undefined}
        action={
          <button type="button" className="wx-btn wx-btn--danger wx-btn--sm" disabled={action.busy} onClick={() => setConfirming(true)}>
            <IconTrash />
            Remove from course
          </button>
        }
      >
        <dl className="lms-student-facts">
          <div>
            <dt>Course</dt>
            <dd>{student.courseTitle || 'Deleted course'}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <StudentStatus status={student.status} />
            </dd>
          </div>
          <div>
            <dt>Progress</dt>
            <dd>
              <ProgressCell pct={student.progressPct} />
            </dd>
          </div>
          <div>
            <dt>Enrolled</dt>
            <dd>{dateText(student.enrolledAt)}</dd>
          </div>
          <div>
            <dt>Source</dt>
            <dd>{sourceText(student.source)}</dd>
          </div>
          {student.completedAt && (
            <div>
              <dt>Completed</dt>
              <dd>{dateText(student.completedAt)}</dd>
            </div>
          )}
          {student.certificateCode && (
            <div>
              <dt>Certificate code</dt>
              <dd className="lms-mono">{student.certificateCode}</dd>
            </div>
          )}
        </dl>
      </Card>

      <Card title="Course items" subtitle={items.length ? `${doneCount} of ${items.length} completed` : 'This course has no lessons or quizzes yet'}>
        {items.length > 0 &&
          byTopic(items).map((group, index) => (
            <div key={group.title + index} className="lms-student-topic">
              {group.title && <h4 className="lms-student-topic__title">{group.title}</h4>}
              <ul className="lms-student-items">
                {group.items.map((item) => (
                  <li key={item.id} className={'lms-student-item' + (item.done ? ' is-done' : '')}>
                    <span className="lms-student-item__mark" aria-hidden="true">
                      {item.done && <IconCheck />}
                    </span>
                    <span className="lms-student-item__text">
                      <span className="lms-student-item__title">
                        {item.title}
                        <span className="wx-sr-only">{item.done ? ', completed' : ', not completed'}</span>
                      </span>
                      <span className="wx-hint">
                        {item.kind === 'lesson' ? 'Lesson' : `Quiz${item.required ? ', required to pass' : ''}: ${quizResultText(item.quiz)}`}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
      </Card>

      <section className="wx-card wx-card--flush lms-card-table">
        <div className="lms-student-attempts-head">
          <h3 className="wx-card__title">Quiz attempts</h3>
        </div>
        {attempts.length === 0 ? (
          <div className="wx-empty lms-empty">
            <p className="wx-empty__title">No quiz attempts yet</p>
            <p className="wx-hint">Submitted quizzes in this course show here</p>
          </div>
        ) : (
          <div className="lms-table-scroll">
            <table className="wx-table">
              <thead>
                <tr>
                  <th scope="col">Quiz</th>
                  <th scope="col">Date</th>
                  <th scope="col" className="is-num">
                    Score
                  </th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((a) => {
                  const result = attemptResultText(a);
                  const title = a.quizTitle || 'Deleted quiz';
                  return (
                    <tr key={a._id}>
                      <td>
                        {onOpenAttempt ? (
                          <button type="button" className="lms-title-link" onClick={() => onOpenAttempt(a._id)}>
                            {title}
                          </button>
                        ) : (
                          title
                        )}
                      </td>
                      <td className="lms-nowrap">{dateText(a.submittedAt)}</td>
                      <td className="is-num">{result.text === 'Pending review' ? '' : `${Math.round(a.pct)}%`}</td>
                      <td>
                        <span className={'wx-status' + (result.tone ? ` wx-status--${result.tone}` : '')}>{result.text}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmModal
        open={confirming}
        title={`Remove ${name}?`}
        description={`They lose access to ${student.courseTitle || 'this course'}. Their progress and quiz attempts in it are deleted`}
        confirmLabel="Remove student"
        onCancel={() => setConfirming(false)}
        onConfirm={() => void remove()}
      />
    </div>
  );
};
