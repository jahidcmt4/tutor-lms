/**
 * Course editor, Basics tab (CRS-02, CNT-01, CNT-02): title, URL slug, summary, description, cover image,
 * intro video, level, category, tags and the four info lists. Limits from validation.ts `LIMITS`.
 */
import type { FC } from 'react';
import { SLUG_MAX } from '../../../../../../lib/ids.ts';
import type { CourseLevel } from '../../../../../../lib/types.ts';
import { LIMITS } from '../../../../../../lib/validation.ts';
import { ImageField } from '../../components/ImageField.tsx';
import { ListField } from '../../components/ListField.tsx';
import { RichText } from '../../components/RichText.tsx';
import { VideoField } from '../../components/VideoField.tsx';
import { Card, SelectField, TextAreaField, TextField } from '../../components/ui.tsx';
import type { CourseTabProps } from '../CourseEditor.tsx';

const LEVELS: ReadonlyArray<{ id: CourseLevel; label: string }> = [
  { id: 'all', label: 'All levels' },
  { id: 'beginner', label: 'Beginner' },
  { id: 'intermediate', label: 'Intermediate' },
  { id: 'expert', label: 'Expert' },
];

const INFO_LISTS = [
  { key: 'learn', label: "What you'll learn", placeholder: 'Build a budget you can keep' },
  { key: 'requirements', label: 'Requirements', placeholder: 'A computer with internet' },
  { key: 'audience', label: 'Target audience', placeholder: 'Beginners who want to start' },
  { key: 'materials', label: 'Materials included', placeholder: '12 video lessons' },
] as const;

export const BasicsTab: FC<CourseTabProps & { slugAuto: boolean }> = ({ course, draft, errors, set, slugAuto }) => (
  <>
    <Card title="Course details" subtitle="What students see on the course page">
      <TextField
        label="Title"
        value={draft.title}
        maxLength={LIMITS.title}
        error={errors.title}
        placeholder="Personal finance basics"
        onChange={(v) => set('title', v)}
      />
      <TextField
        label="URL slug"
        value={draft.slug}
        maxLength={SLUG_MAX}
        error={errors.slug}
        hint={
          slugAuto
            ? 'Made from the title until you change it. Use a-z, 0-9 and hyphens'
            : course.status === 'published'
              ? 'Changing it changes the course link. Old links stop working'
              : 'Use a-z, 0-9 and hyphens'
        }
        onChange={(v) => set('slug', v.toLowerCase().replace(/\s+/g, '-'))}
      />
      <TextAreaField
        label="Short summary"
        value={draft.summary}
        maxLength={LIMITS.courseSummary}
        error={errors.summary}
        hint={`Shown on course cards. Up to ${LIMITS.courseSummary} characters`}
        onChange={(v) => set('summary', v)}
      />
      <RichText
        label="Description"
        value={draft.description}
        error={errors.description}
        placeholder="Describe the course, who it is for and what students get"
        onChange={(v) => set('description', v)}
      />
      <div className="wx-grid wx-grid--2">
        <SelectField label="Level" value={draft.level} options={LEVELS} onChange={(v) => set('level', v)} />
        <TextField
          label="Category"
          value={draft.category}
          maxLength={LIMITS.category}
          error={errors.category}
          placeholder="Finance"
          onChange={(v) => set('category', v)}
        />
      </div>
      <ListField
        label="Tags"
        values={draft.tags}
        error={errors.tags}
        maxItems={LIMITS.tags}
        maxLength={LIMITS.tag}
        addLabel="Add tag"
        placeholder="budgeting"
        onChange={(v) => set('tags', v)}
      />
    </Card>

    <Card title="Media" subtitle="Cover image for course cards and an optional intro video">
      <ImageField
        label="Cover image"
        value={draft.imageUrl}
        error={errors.imageUrl}
        hint="A wide image works best (16:9)"
        onChange={(v) => set('imageUrl', v)}
      />
      <VideoField label="Intro video" value={draft.videoUrl} error={errors.videoUrl} onChange={(v) => set('videoUrl', v)} />
    </Card>

    <Card title="Course info" subtitle="Short lists shown on the course page">
      {INFO_LISTS.map((list) => (
        <ListField
          key={list.key}
          label={list.label}
          values={draft[list.key]}
          error={errors[list.key]}
          maxItems={LIMITS.infoLines}
          maxLength={LIMITS.infoLine}
          placeholder={list.placeholder}
          onChange={(v) => set(list.key, v)}
        />
      ))}
    </Card>
  </>
);
