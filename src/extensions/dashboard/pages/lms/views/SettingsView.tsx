/**
 * Settings (chunk 023, ADM-06, NFR-03, PLAN-02): defaults for new courses and quizzes, certificate look (Pro),
 * page links (LMS-ADR-10 source 2) and the Data card (CMS usage line, data rights slot filled by chunk 029).
 *
 * Endpoints (chunk 020):
 *   GET /settings → `{ settings: Settings, site: { name, currency, locale } | null }`
 *   PUT /settings partial → `{ settings }`; only the changed sections are sent, so Free can save everything
 *       except a changed certificate look (server answers 403 PRO_REQUIRED for that).
 *   GET /site-usage → `{ used, limit, pct, warn, full }`, or 503 USAGE_UNAVAILABLE → the line is hidden.
 * Every rule is checked again on the server (validation.ts `parseSettingsPut`).
 */
import { useEffect, useId, useMemo, useState, type FC, type ReactNode } from 'react';
import { PAGE_KEYS } from '../../../../../lib/defaults.ts';
import { PAGE_SLUGS, sanitizeOwnerPath } from '../../../../../lib/page-urls.ts';
import { FEATURE_COPY } from '../../../../../lib/plan-config.ts';
import { sanitizeHexColor } from '../../../../../lib/sanitize.ts';
import type { CertificateLook, CompletionMode, PageKey, QuestionOrder, QuizSettings, Settings, SiteUsageResponse } from '../../../../../lib/types.ts';
import { LIMITS } from '../../../../../lib/validation.ts';
import { ImageField } from '../components/ImageField.tsx';
import { ProBadge } from '../components/ProBadge.tsx';
import { Card, ErrorState, Field, InlineError, LoadingState, NumberField, SelectField, Switch, TextField } from '../components/ui.tsx';
import { apiRequest, useApi, useApiAction } from '../hooks/useApi.ts';
import { usePlan } from '../hooks/useSitePlan.tsx';
import { useUnsaved } from '../hooks/useUnsavedGuard.ts';
import './admin-views.css';

export interface SettingsViewProps {
  /** Data rights actions (SEC-08), filled by chunk 029. Without it the Data card points to Students. */
  dataRights?: ReactNode;
}

interface SettingsAnswer {
  settings: Settings;
  site: { name: string; currency: string; locale: string } | null;
}

type SiteUsage = SiteUsageResponse & { warn: boolean; full: boolean };

const MODES: ReadonlyArray<{ id: CompletionMode; label: string }> = [
  { id: 'strict', label: 'Strict' },
  { id: 'flexible', label: 'Flexible' },
];
const MODE_HINTS: Record<CompletionMode, string> = {
  strict: 'Complete when every lesson is done and every required quiz is passed',
  flexible: 'Students can click "Complete course" at any time',
};
const ORDERS: ReadonlyArray<{ id: QuestionOrder; label: string }> = [
  { id: 'fixed', label: 'Same order every time' },
  { id: 'random', label: 'Random order' },
];
const PAGE_LABELS: Record<PageKey, string> = {
  courses: 'Courses page',
  course: 'Course page',
  learn: 'Learn page',
  myCourses: 'My courses page',
  certificate: 'Certificate page',
};

const SETTINGS_KEY = 'settings';
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Label, one line of help and a switch on the right. */
const SwitchRow: FC<{ label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void }> = ({
  label,
  hint,
  checked,
  onChange,
}) => (
  <div className="lms-set-switch">
    <div>
      <p className="wx-label">{label}</p>
      <p className="wx-hint">{hint}</p>
    </div>
    <Switch label={label} checked={checked} onChange={onChange} />
  </div>
);

const ColorField: FC<{ label: string; hint: string; value: string; error?: string; onChange: (value: string) => void }> = ({
  label,
  hint,
  value,
  error,
  onChange,
}) => {
  const id = useId();
  const valid = sanitizeHexColor(value);
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <div className="lms-set-color">
        <input
          type="color"
          className="lms-set-color__swatch"
          aria-label={label + ' picker'}
          value={valid || '#116dff'}
          onChange={(e) => onChange(e.target.value)}
        />
        <input id={id} className="wx-input" type="text" autoComplete="off" maxLength={7} value={value} onChange={(e) => onChange(e.target.value.trim())} />
      </div>
    </Field>
  );
};

/** CMS item usage (NFR-03). Hidden while loading and when Wix did not answer. */
const UsageLine: FC = () => {
  const usage = useApi<SiteUsage>('site-usage');
  const u = usage.data;
  if (!u) return null;
  return (
    <div className="lms-set-usage">
      <div className="lms-set-usage__head">
        <span className="wx-label">CMS items</span>
        <span className="wx-hint lms-set-usage__count">
          {u.used.toLocaleString()} of {u.limit.toLocaleString()} used ({u.pct}%)
        </span>
      </div>
      <div className="wx-progress" role="progressbar" aria-label="CMS items used" aria-valuemin={0} aria-valuemax={u.limit} aria-valuenow={Math.min(u.used, u.limit)}>
        <span style={{ width: Math.min(100, u.pct) + '%' }} />
      </div>
      {u.full ? (
        <div className="wx-notice wx-notice--danger" role="alert">
          Your site reached its CMS item limit. New courses, enrollments and quiz answers cannot be saved until you free up items or upgrade your Wix site
        </div>
      ) : u.warn ? (
        <div className="wx-notice wx-notice--warning">Your site is close to its CMS item limit</div>
      ) : (
        <p className="wx-hint">Courses, lessons, quizzes, enrollments and quiz answers use your site's CMS items</p>
      )}
    </div>
  );
};

export const SettingsView: FC<SettingsViewProps> = ({ dataRights }) => {
  const plan = usePlan();
  const unsaved = useUnsaved();
  const loaded = useApi<SettingsAnswer>('settings');
  const save = useApiAction();
  const [draft, setDraft] = useState<Settings | null>(null);

  const saved = loaded.data?.settings ?? null;
  useEffect(() => {
    if (saved) setDraft(saved);
  }, [saved]);

  const dirty = Boolean(draft && saved && !same(draft, saved));
  const { setDirty } = unsaved;
  useEffect(() => {
    setDirty(SETTINGS_KEY, dirty);
    return () => setDirty(SETTINGS_KEY, false);
  }, [dirty, setDirty]);

  const pageErrors = useMemo(() => {
    const out: Partial<Record<PageKey, string>> = {};
    if (!draft) return out;
    for (const key of PAGE_KEYS) {
      const value = draft.pageUrls[key].trim();
      if (value && !sanitizeOwnerPath(value)) out[key] = 'Use a page path on this site, like /' + PAGE_SLUGS[key];
    }
    return out;
  }, [draft]);
  const accentError = draft && !sanitizeHexColor(draft.certificate.accent) ? 'Use a colour like #116dff' : '';
  const logoError = draft && draft.certificate.logoUrl && !/^https:\/\/\S+$/i.test(draft.certificate.logoUrl) ? 'Use an https link' : '';
  const invalid = Object.keys(pageErrors).length > 0 || Boolean(accentError) || Boolean(logoError);

  if (loaded.loading && !draft) return <LoadingState />;
  if (!draft || !saved) {
    return <ErrorState title="Settings could not load" message={loaded.error || 'Try again'} onRetry={loaded.reload} />;
  }

  const certLocked = plan.isLocked('certificates');
  const site = loaded.data?.site ?? null;

  const setQuiz = (patch: Partial<QuizSettings>) =>
    setDraft((d) => (d ? { ...d, defaultQuizSettings: { ...d.defaultQuizSettings, ...patch } } : d));
  const setCert = (patch: Partial<CertificateLook>) => setDraft((d) => (d ? { ...d, certificate: { ...d.certificate, ...patch } } : d));
  const setPage = (key: PageKey, value: string) => setDraft((d) => (d ? { ...d, pageUrls: { ...d.pageUrls, [key]: value } } : d));

  const submit = async () => {
    if (!dirty || invalid) return;
    const body: Partial<Settings> = {};
    if (draft.defaultCompletionMode !== saved.defaultCompletionMode) body.defaultCompletionMode = draft.defaultCompletionMode;
    if (!same(draft.defaultQuizSettings, saved.defaultQuizSettings)) body.defaultQuizSettings = draft.defaultQuizSettings;
    if (!same(draft.certificate, saved.certificate)) body.certificate = { ...draft.certificate, accent: sanitizeHexColor(draft.certificate.accent) };
    if (!same(draft.pageUrls, saved.pageUrls)) {
      body.pageUrls = Object.fromEntries(PAGE_KEYS.map((k) => [k, draft.pageUrls[k].trim() ? sanitizeOwnerPath(draft.pageUrls[k]) : ''])) as Settings['pageUrls'];
    }
    const result = await save.run(() => apiRequest<{ settings: Settings }>('settings', { method: 'PUT', body }), { success: 'Settings saved' });
    if (result) loaded.setData((current) => (current ? { ...current, settings: result.settings } : current));
  };

  const q = draft.defaultQuizSettings;
  const c = draft.certificate;

  return (
    <>
      <Card title="General" subtitle="Used when you create a new course">
        <Field label="Site currency" hint="Set in your Wix site settings">
          <p className="lms-set-readonly">{site?.currency || 'Not set'}</p>
        </Field>
        <SelectField
          label="Default completion mode"
          value={draft.defaultCompletionMode}
          options={MODES}
          hint={MODE_HINTS[draft.defaultCompletionMode]}
          onChange={(v) => setDraft({ ...draft, defaultCompletionMode: v })}
        />
      </Card>

      <Card title="Default quiz settings" subtitle="Used when you add a new quiz. Existing quizzes keep their own settings">
        <div className="wx-grid wx-grid--2">
          <NumberField label="Time limit" hint="0 means no time limit" suffix="min" value={q.timeLimitMin} min={0} max={LIMITS.timeLimitMin} onChange={(v) => setQuiz({ timeLimitMin: Math.round(v) })} />
          <NumberField label="Attempts allowed" hint="0 means unlimited" value={q.attemptsAllowed} min={0} max={LIMITS.attemptsAllowed} onChange={(v) => setQuiz({ attemptsAllowed: Math.round(v) })} />
          <NumberField label="Pass mark" suffix="%" value={q.passPct} min={0} max={100} onChange={(v) => setQuiz({ passPct: Math.round(v) })} />
          <NumberField label="Questions per attempt" hint="0 means all questions" value={q.poolSize} min={0} max={LIMITS.questions} onChange={(v) => setQuiz({ poolSize: Math.round(v) })} />
        </div>
        <SelectField label="Question order" value={q.order} options={ORDERS} onChange={(v) => setQuiz({ order: v })} />
        <SwitchRow label="Show answers after submit" hint="Students see the correct answers and explanations" checked={q.showAnswers} onChange={(v) => setQuiz({ showAnswers: v })} />
        <SwitchRow label="Required to pass" hint="With strict completion, the course is complete only after this quiz is passed" checked={q.requiredToPass} onChange={(v) => setQuiz({ requiredToPass: v })} />
      </Card>

      <section className="wx-card lms-card">
        <div className="lms-card-head wx-card__head">
          <div>
            <h3 className="wx-card__title lms-set-title">
              Certificates
              {certLocked && <ProBadge />}
            </h3>
            <p className="wx-card__sub">How the certificate looks when a student completes a course</p>
          </div>
        </div>
        <div className="lms-card-body">
          {certLocked && (
            <div className="wx-plan-panel lms-set-pro">
              <span className="wx-hint">{FEATURE_COPY.certificates.description}</span>
              {plan.upgradeUrl && (
                <a className="wx-btn wx-btn--pro wx-btn--sm lms-upgrade" href={plan.upgradeUrl} target="_blank" rel="noopener noreferrer" onClick={plan.onUpgrade}>
                  Upgrade to Pro
                </a>
              )}
            </div>
          )}
          <fieldset className="lms-set-fieldset" disabled={certLocked}>
            <div className="wx-grid wx-grid--2">
              <TextField label="Signature name" value={c.signatureName} maxLength={LIMITS.signature} placeholder="Jane Smith" onChange={(v) => setCert({ signatureName: v })} />
              <TextField label="Signature title" value={c.signatureTitle} maxLength={LIMITS.signature} placeholder="Head teacher" onChange={(v) => setCert({ signatureTitle: v })} />
            </div>
            <ColorField label="Accent colour" hint="Used for the border and headings" value={c.accent} error={accentError} onChange={(v) => setCert({ accent: v })} />
            <ImageField label="Logo" hint="Shown at the top of the certificate" error={logoError} value={c.logoUrl} onChange={(v) => setCert({ logoUrl: v })} />
          </fieldset>
        </div>
      </section>

      <Card title="Pages" subtitle="Links between the app's pages on your site. Leave a box empty to use the default">
        {PAGE_KEYS.map((key) => (
          <TextField
            key={key}
            label={PAGE_LABELS[key]}
            value={draft.pageUrls[key]}
            maxLength={300}
            placeholder={'/' + PAGE_SLUGS[key]}
            error={pageErrors[key]}
            hint={`Default: /${PAGE_SLUGS[key]}`}
            onChange={(v) => setPage(key, v)}
          />
        ))}
      </Card>

      <Card title="Data" subtitle="Your site's storage and your students' data">
        <UsageLine />
        {dataRights ?? <p className="wx-hint">To remove a student and their quiz answers, open the student in the Students tab</p>}
      </Card>

      <div className="lms-set-bar">
        <InlineError message={save.error} />
        <div className="lms-set-bar__buttons">
          <button type="button" className="wx-btn wx-btn--ghost" disabled={!dirty || save.busy} onClick={() => setDraft(saved)}>
            Discard
          </button>
          <button type="button" className="wx-btn" disabled={!dirty || invalid || save.busy} onClick={() => void submit()}>
            {save.busy ? 'Saving' : 'Save changes'}
          </button>
        </div>
      </div>
    </>
  );
};
