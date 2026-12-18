/**
 * LMS settings: rows `settings` and `state` (architecture §3.6). Writes are conditional on `rev`.
 * No index (lookups by `_id`). PRIVILEGED x4 (LMS-ADR-05, SEC-01).
 */
import type { DataCollection } from '@wix/custom-extensions'
import { COLLECTION_SUFFIX } from '../../../lib/store/collections.ts';

export const collectionIdSuffix = COLLECTION_SUFFIX.settings;

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'LMS settings',
  displayField: 'kind',
  fields: [
    { key: 'kind', displayName: 'Kind', type: 'TEXT' },
    { key: 'data', displayName: 'Data', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'rev', displayName: 'Revision', type: 'NUMBER' },
    { key: 'updatedAt', displayName: 'Updated at', type: 'DATETIME' },
  ],
  dataPermissions: {
    itemRead: 'PRIVILEGED',
    itemInsert: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
