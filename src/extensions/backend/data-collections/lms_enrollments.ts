/**
 * LMS enrollments: one row per member per course (architecture §3.4).
 * `_id` = `e_` + first 24 hex of SHA-256(courseId|memberId) (LMS-ADR-07), so double clicks and
 * repeated order events land on one row. Progress, best quiz results and the certificate live on
 * this row (LMS-ADR-06). Indexes: {courseId, status} (students list, counts), {memberId}
 * (my courses, data rights), {certCode} (certificate lookup). PRIVILEGED x4 (LMS-ADR-05, SEC-01).
 */
import type { DataCollection } from '@wix/custom-extensions'
import { COLLECTION_SUFFIX } from '../../../lib/store/collections.ts';

export const collectionIdSuffix = COLLECTION_SUFFIX.enrollments;

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'LMS enrollments',
  displayField: 'memberName',
  fields: [
    { key: 'courseId', displayName: 'Course ID', type: 'TEXT' },
    { key: 'memberId', displayName: 'Member ID', type: 'TEXT' },
    { key: 'memberName', displayName: 'Member name', type: 'TEXT' },
    { key: 'memberEmail', displayName: 'Member email', type: 'TEXT' },
    { key: 'contactId', displayName: 'Contact ID', type: 'TEXT' },
    { key: 'status', displayName: 'Status', type: 'TEXT' },
    { key: 'source', displayName: 'Source', type: 'TEXT' },
    { key: 'orderId', displayName: 'Order ID', type: 'TEXT' },
    { key: 'completedItems', displayName: 'Completed items', type: 'ARRAY_STRING' },
    { key: 'quizResults', displayName: 'Quiz results', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'progressPct', displayName: 'Progress %', type: 'NUMBER' },
    { key: 'lastItemId', displayName: 'Last item ID', type: 'TEXT' },
    { key: 'enrolledAt', displayName: 'Enrolled at', type: 'DATETIME' },
    { key: 'completedAt', displayName: 'Completed at', type: 'DATETIME' },
    { key: 'updatedAt', displayName: 'Updated at', type: 'DATETIME' },
    { key: 'certificate', displayName: 'Certificate', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'certCode', displayName: 'Certificate code', type: 'TEXT' },
  ],
  dataPermissions: {
    itemRead: 'PRIVILEGED',
    itemInsert: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
  },
  indexes: [
    { fields: [{ path: 'courseId' }, { path: 'status' }] },
    { fields: [{ path: 'memberId' }] },
    { fields: [{ path: 'certCode' }] },
  ],
  initialData: [],
} satisfies DataCollection;
