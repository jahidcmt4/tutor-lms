/**
 * Backend only: `lms_settings` rows `settings` and `state` (architecture §3.6).
 * Reads several rows in one query; data is passed through `normalizeSettings` / `normalizeState`.
 * Writes are conditional on `rev` (optimistic concurrency); `update` re-applies the change once to a
 * fresh read on a conflict, then throws `StoreConflict`.
 * Docs: https://dev.wix.com/docs/sdk/data-items-sdk/data/items/update (options.condition)
 */
import { normalizeSettings, normalizeState } from '../defaults.ts';
import type { IsoDate, Settings, State } from '../types.ts';
import { StoreConflict, createCollectionStore, isFatal } from './collections.ts';
import type { DataClient } from './collections.ts';
import { wixData } from './data-client.ts';

export interface SettingsDataByKind {
  settings: Settings;
  state: State;
}

export type SettingsRowKind = keyof SettingsDataByKind;

export interface SettingsRow<T> {
  _id: SettingsRowKind;
  kind: SettingsRowKind;
  data: T;
  rev: number;
  updatedAt: IsoDate | null;
}

export type SettingsRows = { [K in SettingsRowKind]?: SettingsRow<SettingsDataByKind[K]> };

export const SETTINGS_KINDS: readonly SettingsRowKind[] = ['settings', 'state'];

const NORMALIZE: { [K in SettingsRowKind]: (value: unknown) => SettingsDataByKind[K] } = {
  settings: normalizeSettings,
  state: normalizeState,
};

export interface SettingsStore {
  /** One query for the asked rows (both by default). A missing row is left out. */
  read<K extends SettingsRowKind>(kinds?: readonly K[], consistent?: boolean): Promise<Pick<SettingsRows, K>>;
  /** One row by id (consistent read), or null. */
  get<K extends SettingsRowKind>(kind: K): Promise<SettingsRow<SettingsDataByKind[K]> | null>;
  /** Data of a row, defaults when the row does not exist. */
  data<K extends SettingsRowKind>(kind: K): Promise<SettingsDataByKind[K]>;
  /**
   * Writes `data` over `previous` (null = row does not exist yet): insert with rev 1, or update with
   * condition `rev == previous.rev` and rev + 1. Rejects on a conflict.
   */
  write<K extends SettingsRowKind>(kind: K, data: SettingsDataByKind[K], previous: SettingsRow<SettingsDataByKind[K]> | null): Promise<SettingsRow<SettingsDataByKind[K]>>;
  /** Read, change, conditional write; on a conflict once more; then `StoreConflict`. */
  update<K extends SettingsRowKind>(kind: K, change: (current: SettingsDataByKind[K]) => SettingsDataByKind[K]): Promise<SettingsRow<SettingsDataByKind[K]>>;
}

export function createSettingsStore(client: DataClient = wixData, now: () => Date = () => new Date()): SettingsStore {
  type AnyRow = SettingsRow<unknown>;
  const rows = createCollectionStore<AnyRow>('settings', client);
  const normalize = <K extends SettingsRowKind>(kind: K, row: AnyRow): SettingsRow<SettingsDataByKind[K]> =>
    ({ ...row, _id: kind, kind, data: NORMALIZE[kind](row.data), rev: Number(row.rev) || 0 }) as SettingsRow<SettingsDataByKind[K]>;

  const store: SettingsStore = {
    async read(kinds = SETTINGS_KINDS as never, consistent) {
      const page = await rows.query({ hasSome: { _id: [...kinds] }, limit: kinds.length, consistent });
      const out: Record<string, unknown> = {};
      for (const row of page.items) {
        if ((kinds as readonly string[]).includes(row._id)) out[row._id] = normalize(row._id, row);
      }
      return out as never;
    },

    async get(kind) {
      const row = await rows.get(kind, true);
      return row ? normalize(kind, row) : null;
    },

    async data(kind) {
      const row = await rows.get(kind, false);
      return row ? normalize(kind, row).data : NORMALIZE[kind](undefined);
    },

    async write(kind, data, previous) {
      const next: AnyRow = { _id: kind, kind, data, rev: (previous?.rev ?? 0) + 1, updatedAt: now().toISOString() };
      const saved = previous ? await rows.update(next, { rev: previous.rev }) : await rows.insert(next);
      return normalize(kind, saved);
    },

    async update(kind, change) {
      let lastError: unknown;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const current = await store.get(kind);
        try {
          return await store.write(kind, change(current?.data ?? NORMALIZE[kind](undefined)), current);
        } catch (error) {
          // Missing collection and quota are not conflicts. Anything else on a conditional write
          // (condition not met, or the row was inserted in between) is treated as one.
          if (isFatal(error)) throw error;
          lastError = error;
        }
      }
      throw new StoreConflict(`settings row "${kind}"`, { cause: lastError });
    },
  };
  return store;
}
