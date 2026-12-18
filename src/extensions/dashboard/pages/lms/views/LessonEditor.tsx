/**
 * Lesson editor (chunk 015; LSN-01, CNT-01, CNT-02): title, body (rich text), video, duration.
 *
 * Endpoints (chunk 011): GET `/lessons?id=` → `{ lesson }`; PUT `/lessons { id, lesson }` → `{ lesson, course }`.
 * Only changed fields are sent. The video is sent as the link string (the server parses it with `video.ts`).
 * The lesson row carries its `courseId`, so Back returns to that course (Curriculum tab, set in lms.tsx).
 * The returned `course` (new `rev`) is not kept here: the course editor loads the course again when it opens.
 * Errors: fields are checked first with the same `parseLessonUpdate` the server uses (inline, per field);
 * server refusals by code (`TOO_LARGE` → body, others → inline notice + toast).
 * Unsaved edits: `useUnsaved().setDirty('lesson', …)`; Back and the shell tab bar ask before leaving.
 */
import { useCallback, useEffect, useMemo, useState, type FC } from 'react';
import type { Lesson } from '../../../../../lib/types.ts';
import { LIMITS, parseLessonUpdate } from '../../../../../lib/validation.ts';
import { RichText } from '../components/RichText.tsx';
import { VideoField, videoUrlOf } from '../components/VideoField.tsx';
import { Card, ErrorState, IconBack, InlineError, LoadingState, NumberField, TextField } from '../components/ui.tsx';
import { ApiRequestError, apiRequest, errorMessage, notify, useApi } from '../hooks/useApi.ts';
import { useUnsaved } from '../hooks/useUnsavedGuard.ts';

export interface LessonDraft {
  title: string;
  body: string;
  videoUrl: string;
  durationMin: number;
}

export function toLessonDraft(lesson: Lesson): LessonDraft {
  return {
    title: lesson.title,
    body: lesson.body,
    videoUrl: videoUrlOf(lesson.video),
    durationMin: lesson.durationMin,
  };
}

/** The PUT `lesson` body: only fields that differ from the loaded lesson. */
export function lessonChanges(draft: LessonDraft, base: LessonDraft): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (draft.title !== base.title) out.title = draft.title;
  if (draft.body !== base.body) out.body = draft.body;
  if (draft.videoUrl.trim() !== base.videoUrl) out.video = draft.videoUrl.trim() || null;
  if (draft.durationMin !== base.durationMin) out.durationMin = draft.durationMin;
  return out;
}

type FieldErrors = Partial<Record<keyof LessonDraft, string>>;

/** Error path from validation (`lesson.video`) → draft key. */
function fieldKey(path: string): keyof LessonDraft | '' {
  const key = path.replace(/^lesson\./, '');
  if (key === 'video') return 'videoUrl';
  return key === 'title' || key === 'body' || key === 'durationMin' ? key : '';
}

export const LessonEditor: FC<{
  id: string;
  /** Back to the course editor of this lesson's course. */
  onBack: (courseId: string) => void;
}> = ({ id, onBack }) => {
  const loaded = useApi<{ lesson: Lesson }>('lessons', { id });
  const { setDirty, leave } = useUnsaved();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [base, setBase] = useState<LessonDraft | null>(null);
  const [draft, setDraft] = useState<LessonDraft | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  // Bumped when stored content replaces the draft, so the rich text editor remounts with it.
  const [loadKey, setLoadKey] = useState(0);

  const adopt = useCallback((next: Lesson) => {
    const fresh = toLessonDraft(next);
    setLesson(next);
    setBase(fresh);
    setDraft(fresh);
    setErrors({});
    setFormError('');
    setLoadKey((n) => n + 1);
  }, []);

  useEffect(() => {
    if (loaded.data?.lesson) adopt(loaded.data.lesson);
  }, [loaded.data, adopt]);

  const changes = useMemo(() => (draft && base ? lessonChanges(draft, base) : {}), [draft, base]);
  const dirty = Object.keys(changes).length > 0;

  useEffect(() => {
    setDirty('lesson', dirty);
  }, [dirty, setDirty]);
  useEffect(() => () => setDirty('lesson', false), [setDirty]);

  const set = useCallback(<K extends keyof LessonDraft>(key: K, value: LessonDraft[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
    setErrors((current) => {
      if (!current[key]) return current;
      const copy = { ...current };
      delete copy[key];
      return copy;
    });
    setFormError('');
  }, []);

  const save = async () => {
    if (!lesson || !draft || !dirty || saving) return;
    setFormError('');

    // Same checks as the server, so each field shows its own message.
    const local = parseLessonUpdate({ id: lesson._id, lesson: changes });
    if (!local.ok) {
      const key = fieldKey(local.error.field);
      if (key) setErrors({ [key]: local.error.message });
      else setFormError(local.error.message);
      return;
    }

    setSaving(true);
    try {
      const result = await apiRequest<{ lesson: Lesson }>('lessons', {
        method: 'PUT',
        body: { id: lesson._id, lesson: changes },
      });
      adopt(result.lesson);
      notify('Lesson saved');
    } catch (failure) {
      console.error('[lms] lesson save failed', failure);
      const message = errorMessage(failure);
      const code = failure instanceof ApiRequestError ? failure.code : '';
      if (code === 'TOO_LARGE') setErrors({ body: message });
      else setFormError(message);
      notify(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    if (lesson) adopt(lesson);
  };

  const back = () => {
    if (lesson) leave(() => onBack(lesson.courseId));
  };

  if (loaded.loading && !lesson) return <LoadingState text="Loading lesson" />;
  if (loaded.error && !lesson) return <ErrorState title="Could not load this lesson" message={loaded.error} onRetry={loaded.reload} />;
  if (!lesson || !draft) return null;

  const saveButtons = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--wx-space-8)' }}>
      {dirty && (
        <button type="button" className="wx-btn wx-btn--ghost" disabled={saving} onClick={discard}>
          Discard changes
        </button>
      )}
      <button type="button" className="wx-btn" disabled={!dirty || saving} onClick={() => void save()}>
        {saving ? 'Saving' : dirty ? 'Save' : 'Saved'}
      </button>
    </div>
  );

  return (
    <>
      <div>
        <button type="button" className="wx-btn wx-btn--ghost wx-btn--sm" onClick={back}>
          <IconBack />
          Back to curriculum
        </button>
      </div>

      <section className="wx-card lms-card">
        <div className="lms-card-head">
          <div style={{ minWidth: 0 }}>
            <h3 className="wx-card__title">{draft.title.trim() || 'Untitled lesson'}</h3>
            <p className="wx-card__sub">
              Lesson
              {dirty && <span className="wx-hint"> · Unsaved changes</span>}
            </p>
          </div>
          <div className="lms-card-action">{saveButtons}</div>
        </div>
      </section>

      <InlineError message={formError} />

      <Card title="Content" subtitle="What students read in this lesson">
        <div className="wx-stack">
          <TextField
            label="Lesson title"
            value={draft.title}
            maxLength={LIMITS.title}
            error={errors.title}
            onChange={(v) => set('title', v)}
          />
          <RichText
            key={loadKey}
            label="Lesson text"
            value={draft.body}
            error={errors.body}
            placeholder="Write the lesson here"
            minHeight="240px"
            onChange={(html) => set('body', html)}
          />
        </div>
      </Card>

      <Card title="Video" subtitle="Optional. Students watch it above the lesson text">
        <VideoField sources label="Video link" value={draft.videoUrl} error={errors.videoUrl} onChange={(v) => set('videoUrl', v)} />
      </Card>

      <Card title="Duration" subtitle="Shown in the course outline and added to the course length">
        <NumberField
          label="Lesson length"
          value={draft.durationMin}
          min={0}
          max={LIMITS.lessonMinutes}
          suffix="min"
          hint={errors.durationMin ?? 'In minutes, from 0 to 1440'}
          onChange={(v) => set('durationMin', Math.round(v))}
        />
      </Card>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>{saveButtons}</div>
    </>
  );
};
