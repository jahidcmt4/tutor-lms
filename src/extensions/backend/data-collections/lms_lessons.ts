/**
 * LMS lessons: one row per lesson (architecture §3.2).
 * `preview` and `attachments` are reserved Phase 2 fields, shipped now so no major release is
 * needed later (NFR-01). Index: {courseId}. PRIVILEGED x4 (LMS-ADR-05, SEC-01).
 */
import type { DataCollection } from '@wix/custom-extensions'
import { COLLECTION_SUFFIX } from '../../../lib/store/collections.ts';

export const collectionIdSuffix = COLLECTION_SUFFIX.lessons;

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'LMS lessons',
  displayField: 'title',
  fields: [
    { key: 'courseId', displayName: 'Course ID', type: 'TEXT' },
    { key: 'title', displayName: 'Title', type: 'TEXT' },
    { key: 'body', displayName: 'Body (HTML)', type: 'TEXT' },
    { key: 'video', displayName: 'Video', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'durationMin', displayName: 'Duration (min)', type: 'NUMBER' },
    { key: 'preview', displayName: 'Free preview', type: 'BOOLEAN' },
    { key: 'attachments', displayName: 'Attachments', type: 'OBJECT', objectOptions: { fields: [] } },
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
