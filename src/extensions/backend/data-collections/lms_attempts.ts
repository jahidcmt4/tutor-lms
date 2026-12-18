/**
 * LMS quiz attempts: one row per attempt, last 5 per member per quiz kept (architecture §3.5,
 * LMS-ADR-15). Question order, options order and pass mark are fixed at start (LMS-ADR-09).
 * Indexes: {quizId, memberId} (member attempts, pruning), {status, submittedAt} (pending review
 * list), {courseId} (course cleanup). PRIVILEGED x4 (LMS-ADR-05, SEC-01).
 */
import type { DataCollection } from '@wix/custom-extensions'
import { COLLECTION_SUFFIX } from '../../../lib/store/collections.ts';

export const collectionIdSuffix = COLLECTION_SUFFIX.attempts;

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'LMS quiz attempts',
  displayField: 'quizId',
  fields: [
    { key: 'courseId', displayName: 'Course ID', type: 'TEXT' },
    { key: 'quizId', displayName: 'Quiz ID', type: 'TEXT' },
    { key: 'memberId', displayName: 'Member ID', type: 'TEXT' },
    { key: 'enrollmentId', displayName: 'Enrollment ID', type: 'TEXT' },
    { key: 'status', displayName: 'Status', type: 'TEXT' },
    { key: 'timedOut', displayName: 'Timed out', type: 'BOOLEAN' },
    { key: 'questionIds', displayName: 'Question IDs', type: 'ARRAY_STRING' },
    { key: 'optionOrder', displayName: 'Option order', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'passPct', displayName: 'Pass %', type: 'NUMBER' },
    { key: 'answers', displayName: 'Answers', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'marks', displayName: 'Marks', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'earned', displayName: 'Earned points', type: 'NUMBER' },
    { key: 'total', displayName: 'Total points', type: 'NUMBER' },
    { key: 'pct', displayName: 'Score %', type: 'NUMBER' },
    { key: 'result', displayName: 'Result', type: 'TEXT' },
    { key: 'startedAt', displayName: 'Started at', type: 'DATETIME' },
    { key: 'deadlineAt', displayName: 'Deadline', type: 'DATETIME' },
    { key: 'submittedAt', displayName: 'Submitted at', type: 'DATETIME' },
    { key: 'gradedAt', displayName: 'Graded at', type: 'DATETIME' },
  ],
  dataPermissions: {
    itemRead: 'PRIVILEGED',
    itemInsert: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
  },
  indexes: [
    { fields: [{ path: 'quizId' }, { path: 'memberId' }] },
    { fields: [{ path: 'status' }, { path: 'submittedAt' }] },
    { fields: [{ path: 'courseId' }] },
  ],
  initialData: [],
} satisfies DataCollection;
