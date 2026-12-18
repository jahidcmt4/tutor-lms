/**
 * Course editor (chunk 013; CRS-02, CRS-03, CRS-05, CNT-01, PLAN-02): tabs Basics, Curriculum (chunk 014, saves at once),
 * Pricing and Settings, one Save for the whole course.
 *
 * Endpoints (chunk 010): GET `/courses?id=` → `{ course }`; PUT `/courses { id, rev, course }` → `{ course, removed }`.
 * Only changed fields are sent, so the server's paid-plan check runs only when pricing changes, and the
 * curriculum is never sent from here. Every rule is checked again on the server.
 * Errors: fields are checked first with the same `parseCourseUpdate` the server uses (inline, per field);
 * server refusals map by code (409 `SLUG_TAKEN` → slug, 409 `CONFLICT` → reload notice,
 * `INVALID_PRICE` / `PRO_REQUIRED` / `NOT_AVAILABLE` → pricing).
 * Unsaved edits: `useUnsaved().setDirty('course', …)`; the shell's Back and tab bar ask before leaving.
 * Open tab: starts from the URL `tab` (chunk 016, e.g. "Back to curriculum" from the lesson/quiz editors);
 * a tab click writes it back with `replace`, so a reload keeps the tab and browser Back skips tab clicks.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FC } from 'react';
import { slugify } from '../../../../../lib/ids.ts';
import type { Course, CourseLevel, CourseSettings, ItemKind, PriceType } from '../../../../../lib/types.ts';
import { checkPricing, parseCourseUpdate } from '../../../../../lib/validation.ts';
import { videoUrlOf } from '../components/VideoField.tsx';
import { ErrorState, InlineError, LoadingState } from '../components/ui.tsx';
import { ApiRequestError, apiRequest, errorMessage, notify, useApi } from '../hooks/useApi.ts';
import { useUnsaved } from '../hooks/useUnsavedGuard.ts';
import { useUrlState } from '../hooks/useUrlState.ts';
import { BasicsTab } from './course/BasicsTab.tsx';
import { CurriculumTab } from './course/CurriculumTab.tsx';
import { PricingTab } from './course/PricingTab.tsx';
import { SettingsTab } from './course/SettingsTab.tsx';

// ---------- draft ----------

/** Settings the editor changes (reserved Phase 2 keys are left alone). */
export type EditableSettings = Pick<
  CourseSettings,
  'completionMode' | 'autoComplete' | 'certificate' | 'enrollmentOpen' | 'maxStudents' | 'durationOverrideMin'
>;
const SETTING_KEYS: ReadonlyArray<keyof EditableSettings> = [
  'completionMode',
  'autoComplete',
  'certificate',
  'enrollmentOpen',
  'maxStudents',
  'durationOverrideMin',
];

/** What the owner edits. `videoUrl` is the intro video as a link; the server parses it. */
export interface CourseDraft {
  title: string;
  slug: string;
  summary: string;
  description: string;
  imageUrl: string;
  videoUrl: string;
  level: CourseLevel;
  category: string;
  tags: string[];
  learn: string[];
  requirements: string[];
  audience: string[];
  materials: string[];
  priceType: PriceType;
  price: number;
  salePrice: number | null;
  settings: EditableSettings;
}

type PlainKey = Exclude<keyof CourseDraft, 'videoUrl' | 'settings'>;
const PLAIN_KEYS: ReadonlyArray<PlainKey> = [
  'title',
  'slug',
  'summary',
  'description',
  'imageUrl',
  'level',
  'category',
  'tags',
  'learn',
  'requirements',
  'audience',
  'materials',
  'priceType',
  'price',
  'salePrice',
];

export function toDraft(course: Course): CourseDraft {
  const settings = {} as Record<keyof EditableSettings, unknown>;
  for (const key of SETTING_KEYS) settings[key] = course.settings[key];
  return {
    title: course.title,
    slug: course.slug,
    summary: course.summary,
    description: course.description,
    imageUrl: course.imageUrl,
    videoUrl: videoUrlOf(course.introVideo),
    level: course.level,
    category: course.category,
    tags: [...course.tags],
    learn: [...course.learn],
    requirements: [...course.requirements],
    audience: [...course.audience],
    materials: [...course.materials],
    priceType: course.priceType,
    price: course.price,
    salePrice: course.salePrice,
    settings: settings as EditableSettings,
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The PUT `course` body: only fields that differ from the loaded course. Empty object = nothing to save. */
export function changedFields(draft: CourseDraft, base: CourseDraft): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of PLAIN_KEYS) if (!same(draft[key], base[key])) out[key] = draft[key];
  if (draft.videoUrl.trim() !== base.videoUrl) out.introVideo = draft.videoUrl.trim() || null;
  const settings: Record<string, unknown> = {};
  for (const key of SETTING_KEYS) if (!same(draft.settings[key], base.settings[key])) settings[key] = draft.settings[key];
  if (Object.keys(settings).length) out.settings = settings;
  return out;
}

/**
 * After a save made elsewhere (curriculum tab, chunk 014): the new stored values become the base, and
 * fields the owner changed but did not save keep the owner's value. So the course `rev` moves on and the
 * next Save sends only the owner's edits.
 */
export function rebaseDraft(draft: CourseDraft, oldBase: CourseDraft, fresh: CourseDraft): CourseDraft {
  const out = { ...fresh, settings: { ...fresh.settings } } as CourseDraft;
  const target = out as unknown as Record<string, unknown>;
  for (const key of PLAIN_KEYS) if (!same(draft[key], oldBase[key])) target[key] = draft[key];
  if (draft.videoUrl !== oldBase.videoUrl) out.videoUrl = draft.videoUrl;
  const settings = out.settings as unknown as Record<string, unknown>;
  for (const key of SETTING_KEYS) if (!same(draft.settings[key], oldBase.settings[key])) settings[key] = draft.settings[key];
  return out;
}

/** Slug follows the title while the course is a draft and the slug still looks made from the title. */
function slugFollowsTitle(course: Course): boolean {
  if (course.status !== 'draft') return false;
  const root = slugify(course.title);
  return course.slug === root || new RegExp(`^${root}-\\d+$`).test(course.slug);
}

// ---------- tabs and errors ----------

/** Field errors keyed by path without `course.`, e.g. `slug`, `settings.maxStudents`. */
export type FieldErrors = Record<string, string>;

export type TabId = 'basics' | 'curriculum' | 'pricing' | 'settings';
const TABS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: 'basics', label: 'Basics' },
  { id: 'curriculum', label: 'Curriculum' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'settings', label: 'Settings' },
];

/** URL `tab` → tab id; anything unknown opens Basics. */
export function toTabId(value: string | undefined): TabId {
  return TABS.find((t) => t.id === value)?.id ?? 'basics';
}

function tabOf(field: string): TabId {
  if (field.startsWith('settings')) return 'settings';
  if (field === 'priceType' || field === 'price' || field === 'salePrice') return 'pricing';
  if (field.startsWith('curriculum')) return 'curriculum';
  return 'basics';
}

/** Error field path from the server/validation (`course.introVideo`) → editor key (`videoUrl`). */
function fieldKey(path: string): string {
  const key = path.replace(/^course\./, '').replace(/\[\d+\].*$/, '');
  return key === 'introVideo' ? 'videoUrl' : key;
}

export interface CourseTabProps {
  course: Course;
  draft: CourseDraft;
  errors: FieldErrors;
  set: <K extends keyof CourseDraft>(key: K, value: CourseDraft[K]) => void;
  setSettings: (patch: Partial<EditableSettings>) => void;
}

// ---------- editor ----------

export const CourseEditor: FC<{ id: string; initialTab?: string }> = ({ id, initialTab }) => {
  const loaded = useApi<{ course: Course }>('courses', { id });
  const { setDirty } = useUnsaved();
  // Second reader of the shell's URL state, only to open the lesson/quiz editors (chunk 014). observeState
  // calls a late observer with the current state (the SDK's own getLanguage relies on that:
  // node_modules/@wix/dashboard/dist/esm/sdk.js), so `go` knows the page id.
  const url = useUrlState();
  const [course, setCourse] = useState<Course | null>(null);
  const [base, setBase] = useState<CourseDraft | null>(null);
  const [draft, setDraft] = useState<CourseDraft | null>(null);
  const [slugAuto, setSlugAuto] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<TabId>(() => toTabId(initialTab));
  // Bumped when stored content replaces the draft, so the rich text editor remounts with it.
  const [loadKey, setLoadKey] = useState(0);

  const adopt = useCallback((next: Course) => {
    const fresh = toDraft(next);
    setCourse(next);
    setBase(fresh);
    setDraft(fresh);
    setSlugAuto(slugFollowsTitle(next));
    setErrors({});
    setFormError('');
    setConflict(false);
    setLoadKey((n) => n + 1);
  }, []);

  // Latest base for `adoptSaved`, which runs after a request finishes.
  const baseRef = useRef<CourseDraft | null>(null);
  baseRef.current = base;

  /** A course saved by the curriculum tab: take its `rev` and stored values, keep unsaved edits. */
  const adoptSaved = useCallback(
    (next: Course) => {
      const oldBase = baseRef.current;
      if (!oldBase) {
        adopt(next);
        return;
      }
      const fresh = toDraft(next);
      baseRef.current = fresh;
      setCourse(next);
      setBase(fresh);
      setDraft((current) => (current ? rebaseDraft(current, oldBase, fresh) : fresh));
    },
    [adopt],
  );

  const onConflict = useCallback(() => setConflict(true), []);
  const { go } = url;
  const openItem = useCallback((kind: ItemKind, itemId: string) => go({ view: kind, id: itemId }), [go]);
  const openTab = (next: TabId) => {
    setTab(next);
    go({ view: 'course', id, tab: next === 'basics' ? undefined : next }, { replace: true });
  };

  useEffect(() => {
    if (loaded.data?.course) adopt(loaded.data.course);
  }, [loaded.data, adopt]);

  const changes = useMemo(() => (draft && base ? changedFields(draft, base) : {}), [draft, base]);
  const dirty = Object.keys(changes).length > 0;

  useEffect(() => {
    setDirty('course', dirty);
  }, [dirty, setDirty]);
  useEffect(() => () => setDirty('course', false), [setDirty]);

  const clearError = (key: string) =>
    setErrors((current) => {
      if (!(key in current)) return current;
      const copy = { ...current };
      delete copy[key];
      return copy;
    });

  const set = useCallback(
    <K extends keyof CourseDraft>(key: K, value: CourseDraft[K]) => {
      setDraft((current) => {
        if (!current) return current;
        const next = { ...current, [key]: value };
        if (key === 'title' && slugAuto) next.slug = slugify(String(value));
        return next;
      });
      if (key === 'slug') setSlugAuto(false);
      clearError(key);
      if (key === 'title' && slugAuto) clearError('slug');
      if (key === 'priceType' || key === 'price' || key === 'salePrice') {
        clearError('priceType');
        clearError('price');
        clearError('salePrice');
      }
      setFormError('');
    },
    [slugAuto],
  );

  const setSettings = useCallback((patch: Partial<EditableSettings>) => {
    setDraft((current) => (current ? { ...current, settings: { ...current.settings, ...patch } } : current));
    for (const key of Object.keys(patch)) clearError('settings.' + key);
    setFormError('');
  }, []);

  const showErrors = (next: FieldErrors) => {
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) setTab(tabOf(first));
  };

  const save = async () => {
    if (!course || !draft || !dirty || saving) return;
    setFormError('');

    // Same checks as the server, so each field shows its own message.
    const local = parseCourseUpdate({ id: course._id, rev: course.rev, course: changes });
    if (!local.ok) {
      const key = fieldKey(local.error.field);
      if (key) showErrors({ [key]: local.error.message });
      else setFormError(local.error.message);
      return;
    }
    const priced = checkPricing(draft.priceType, draft.price, draft.salePrice);
    if (!priced.ok) {
      showErrors({ [fieldKey(priced.error.field)]: priced.error.message });
      return;
    }

    setSaving(true);
    try {
      const result = await apiRequest<{ course: Course }>('courses', {
        method: 'PUT',
        body: { id: course._id, rev: course.rev, course: changes },
      });
      adopt(result.course);
      notify('Course saved');
    } catch (failure) {
      console.error('[lms] course save failed', failure);
      const message = errorMessage(failure);
      const code = failure instanceof ApiRequestError ? failure.code : '';
      if (code === 'CONFLICT') setConflict(true);
      else if (code === 'SLUG_TAKEN') showErrors({ slug: message });
      else if (code === 'PRO_REQUIRED' || code === 'NOT_AVAILABLE') showErrors({ priceType: message });
      else if (code === 'INVALID_PRICE') {
        const check = checkPricing(draft.priceType, draft.price, draft.salePrice);
        showErrors({ [check.ok ? 'price' : fieldKey(check.error.field)]: message });
      } else setFormError(message);
      notify(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    if (course) adopt(course);
  };

  if (loaded.loading && !course) return <LoadingState text="Loading course" />;
  if (loaded.error && !course) return <ErrorState title="Could not load this course" message={loaded.error} onRetry={loaded.reload} />;
  if (!course || !draft) return null;

  const tabProps: CourseTabProps = { course, draft, errors, set, setSettings };
  const published = course.status === 'published';

  const saveButtons = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--wx-space-8)' }}>
      {dirty && (
        <button type="button" className="wx-btn wx-btn--ghost" disabled={saving} onClick={discard}>
          Discard changes
        </button>
      )}
      <button type="button" className="wx-btn" disabled={!dirty || saving || conflict} onClick={() => void save()}>
        {saving ? 'Saving' : dirty ? 'Save' : 'Saved'}
      </button>
    </div>
  );

  return (
    <>
      <section className="wx-card lms-card">
        <div className="lms-card-head">
          <div style={{ minWidth: 0 }}>
            <h3 className="wx-card__title">{draft.title.trim() || 'Untitled course'}</h3>
            <p className="wx-card__sub">
              <span className={'wx-status' + (published ? ' wx-status--success' : '')}>{published ? 'Published' : 'Draft'}</span>
              {dirty && <span className="wx-hint"> · Unsaved changes</span>}
            </p>
          </div>
          <div className="lms-card-action">{saveButtons}</div>
        </div>
      </section>

      {conflict && (
        <div className="wx-notice wx-notice--warning" role="alert" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <span>This course was changed in another tab or by another person. Reload to get the latest version. Your edits here are lost</span>
          <button type="button" className="wx-btn wx-btn--outline wx-btn--sm" onClick={loaded.reload} disabled={loaded.loading}>
            {loaded.loading ? 'Reloading' : 'Reload'}
          </button>
        </div>
      )}
      <InlineError message={formError} />

      <nav className="wx-tabs" role="tablist" aria-label="Course sections" style={{ marginBottom: 0 }}>
        {TABS.map((t) => {
          const hasError = Object.keys(errors).some((key) => tabOf(key) === t.id);
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={'course-tab-' + t.id}
              aria-selected={tab === t.id}
              aria-controls="course-tabpanel"
              className="wx-tab"
              onClick={() => openTab(t.id)}
            >
              {t.label}
              {hasError && <span className="wx-badge wx-badge--danger">Check</span>}
            </button>
          );
        })}
      </nav>

      <div role="tabpanel" id="course-tabpanel" aria-labelledby={'course-tab-' + tab} className="wx-stack">
        {tab === 'basics' && <BasicsTab key={loadKey} {...tabProps} slugAuto={slugAuto} />}
        {tab === 'curriculum' && (
          <CurriculumTab {...tabProps} onCourse={adoptSaved} onConflict={onConflict} conflict={conflict} openItem={openItem} />
        )}
        {tab === 'pricing' && <PricingTab {...tabProps} />}
        {tab === 'settings' && <SettingsTab {...tabProps} />}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{saveButtons}</div>
    </>
  );
};
