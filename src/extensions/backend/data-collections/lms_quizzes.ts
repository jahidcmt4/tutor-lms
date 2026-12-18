/**
 * LMS quizzes: one row per quiz (architecture §3.3). Questions (≤ 100) are JSON in the quiz row
 * (LMS-ADR-06). `questions` is an OBJECT field; the store keeps the array as `{ list: [...] }` so
 * the stored value is always a JSON object. Index: {courseId}. PRIVILEGED x4 (LMS-ADR-05, SEC-01).
 */
import type { DataCollection } from '@wix/custom-extensions'
import { COLLECTION_SUFFIX } from '../../../lib/store/collections.ts';

export const collectionIdSuffix = COLLECTION_SUFFIX.quizzes;

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'LMS quizzes',
  displayField: 'title',
  fields: [
    { key: 'courseId', displayName: 'Course ID', type: 'TEXT' },
    { key: 'title', displayName: 'Title', type: 'TEXT' },
    { key: 'summary', displayName: 'Summary', type: 'TEXT' },
    { key: 'settings', displayName: 'Settings', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'questions', displayName: 'Questions', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'updatedAt', displayName: 'Updated at', type: 'DATETIME' },
  ],
  dataPermissions: {
    itemRead: 'PRIVILEGED',
    itemInsert: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
  },
  indexes: [{ fields: [{ path: 'courseId' }] }],
  initialData: [],
} satisfies DataCollection;
