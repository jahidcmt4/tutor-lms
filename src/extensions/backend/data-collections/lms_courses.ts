/**
 * LMS courses: one row per course (architecture §3.1).
 * `_id` = random 12-char id made on the server (LMS-ADR-07). `rev` = optimistic concurrency.
 * Curriculum (with copied titles/durations), settings (incl. reserved Phase 2 keys drip,
 * prerequisites, pricingPlanIds) and stats live in OBJECT fields (LMS-ADR-06).
 * Indexes: {slug} (course page lookup, slug uniqueness check), {status, publishedAt} (catalog).
 * PRIVILEGED x4 (LMS-ADR-05, SEC-01). Any change here needs a major release (NFR-01).
 */
import type { DataCollection } from '@wix/custom-extensions'
import { COLLECTION_SUFFIX } from '../../../lib/store/collections.ts';

export const collectionIdSuffix = COLLECTION_SUFFIX.courses;

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'LMS courses',
  displayField: 'title',
  fields: [
    { key: 'slug', displayName: 'Slug', type: 'TEXT' },
    { key: 'title', displayName: 'Title', type: 'TEXT' },
    { key: 'summary', displayName: 'Summary', type: 'TEXT' },
    { key: 'category', displayName: 'Category', type: 'TEXT' },
    { key: 'level', displayName: 'Level', type: 'TEXT' },
    { key: 'description', displayName: 'Description (HTML)', type: 'TEXT' },
    { key: 'imageUrl', displayName: 'Image URL', type: 'TEXT' },
    { key: 'introVideo', displayName: 'Intro video', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'tags', displayName: 'Tags', type: 'ARRAY_STRING' },
    { key: 'learn', displayName: 'What you will learn', type: 'ARRAY_STRING' },
    { key: 'requirements', displayName: 'Requirements', type: 'ARRAY_STRING' },
    { key: 'audience', displayName: 'Audience', type: 'ARRAY_STRING' },
    { key: 'materials', displayName: 'Materials', type: 'ARRAY_STRING' },
    { key: 'status', displayName: 'Status', type: 'TEXT' },
    { key: 'priceType', displayName: 'Price type', type: 'TEXT' },
    { key: 'price', displayName: 'Price', type: 'NUMBER' },
    { key: 'salePrice', displayName: 'Sale price', type: 'NUMBER' },
    { key: 'curriculum', displayName: 'Curriculum', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'settings', displayName: 'Settings', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'stats', displayName: 'Stats', type: 'OBJECT', objectOptions: { fields: [] } },
    { key: 'publishedAt', displayName: 'Published at', type: 'DATETIME' },
    { key: 'updatedAt', displayName: 'Updated at', type: 'DATETIME' },
    { key: 'rev', displayName: 'Revision', type: 'NUMBER' },
  ],
  dataPermissions: {
    itemRead: 'PRIVILEGED',
    itemInsert: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
  },
  indexes: [
    { fields: [{ path: 'slug' }] },
    { fields: [{ path: 'status' }, { path: 'publishedAt' }] },
  ],
  initialData: [],
} satisfies DataCollection;
