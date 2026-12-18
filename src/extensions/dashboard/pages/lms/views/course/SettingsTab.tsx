/**
 * Course editor, Settings tab (CRS-05, CRS-02 duration, PLAN-02): completion mode, auto-complete,
 * certificate (Pro), enrollment open, max students, and the course length shown on the course page.
 * The server applies these in progress (PRG-03) and enrollment (ENR-01).
 */
import type { FC, ReactNode } from 'react';
import { totalDurationMin } from '../../../../../../lib/curriculum.ts';
import { FEATURE_COPY } from '../../../../../../lib/plan-config.ts';
import type { CompletionMode } from '../../../../../../lib/types.ts';
import { LIMITS } from '../../../../../../lib/validation.ts';
import { ProBadge } from '../../components/ProBadge.tsx';
import { Card, NumberField, SelectField, Switch } from '../../components/ui.tsx';
import { usePlan } from '../../hooks/useSitePlan.tsx';
import type { CourseTabProps } from '../CourseEditor.tsx';

const MODES: ReadonlyArray<{ id: CompletionMode; label: string }> = [
  { id: 'strict', label: 'Strict' },
  { id: 'flexible', label: 'Flexible' },
];

const MODE_HINTS: Record<CompletionMode, string> = {
  strict: 'Complete when every lesson is done and every required quiz is passed',
  flexible: 'Students can click "Complete course" at any time',
};

/** Label, one line of help and a switch on the right. */
const SwitchRow: FC<{
  label: string;
  hint: ReactNode;
  badge?: ReactNode;
  error?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, hint, badge, error, checked, disabled, onChange }) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--wx-space-16)' }}>
    <div style={{ minWidth: 0 }}>
      <p className="wx-label" style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 'var(--wx-space-8)' }}>
        {label}
        {badge}
      </p>
      <p className={'wx-hint' + (error ? ' lms-field-error' : '')} style={{ margin: 0 }} role={error ? 'alert' : undefined}>
        {error || hint}
      </p>
    </div>
    <Switch label={label} checked={checked} disabled={disabled} onChange={onChange} />
  </div>
);

const minutesText = (n: number) => {
  const h = Math.floor(n / 60);
  const m = n % 60;
  if (h && m) return `${h} h ${m} min`;
  return h ? `${h} h` : `${m} min`;
};

export const SettingsTab: FC<CourseTabProps> = ({ course, draft, errors, setSettings }) => {
  const plan = usePlan();
  const s = draft.settings;
  const certLocked = plan.isLocked('certificates');
  const computed = totalDurationMin(course.curriculum);
  const override = s.durationOverrideMin !== null;

  return (
    <>
      <Card title="Completion" subtitle="When a student has finished this course">
        <SelectField
          label="Completion mode"
          value={s.completionMode}
          options={MODES}
          hint={MODE_HINTS[s.completionMode]}
          onChange={(v) => setSettings({ completionMode: v })}
        />
        <SwitchRow
          label="Complete automatically"
          hint="Mark the course complete as soon as the strict rule is met"
          error={errors['settings.autoComplete']}
          checked={s.autoComplete}
          onChange={(v) => setSettings({ autoComplete: v })}
        />
        <SwitchRow
          label="Certificate on completion"
          badge={certLocked ? <ProBadge /> : undefined}
          hint={
            certLocked ? (
              <>
                {FEATURE_COPY.certificates.description}.{' '}
                {plan.upgradeUrl && (
                  <a href={plan.upgradeUrl} target="_blank" rel="noopener noreferrer" onClick={plan.onUpgrade}>
                    Upgrade to Pro
                  </a>
                )}
              </>
            ) : (
              FEATURE_COPY.certificates.description
            )
          }
          error={errors['settings.certificate']}
          checked={s.certificate}
          // Locked: can be turned off, not on.
          disabled={certLocked && !s.certificate}
          onChange={(v) => setSettings({ certificate: v })}
        />
      </Card>

      <Card title="Enrollment" subtitle="Who can join this course">
        <SwitchRow
          label="Enrollment open"
          hint={s.enrollmentOpen ? 'Members can join this course' : 'The course page says "Enrollment is paused"'}
          error={errors['settings.enrollmentOpen']}
          checked={s.enrollmentOpen}
          onChange={(v) => setSettings({ enrollmentOpen: v })}
        />
        <NumberField
          label="Max students"
          hint={errors['settings.maxStudents'] || '0 means no limit'}
          value={s.maxStudents}
          min={0}
          max={LIMITS.maxStudents}
          onChange={(v) => setSettings({ maxStudents: Math.round(v) })}
        />
      </Card>

      <Card title="Course length" subtitle="Shown on the course page">
        <SwitchRow
          label="Set the length myself"
          hint={`From lesson durations: ${minutesText(computed)}`}
          checked={override}
          onChange={(v) => setSettings({ durationOverrideMin: v ? computed : null })}
        />
        {override && (
          <NumberField
            label="Course length"
            hint={errors['settings.durationOverrideMin'] || minutesText(s.durationOverrideMin ?? 0)}
            value={s.durationOverrideMin ?? 0}
            min={0}
            max={LIMITS.durationOverrideMin}
            suffix="min"
            onChange={(v) => setSettings({ durationOverrideMin: Math.round(v) })}
          />
        )}
      </Card>
    </>
  );
};
