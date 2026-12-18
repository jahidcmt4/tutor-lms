/**
 * LMS Course widget (SITE-02, ENR-01, architecture §7 page `course`): the course from `?course=<slug>`
 * via `GET /site/course`, with the call to action for the viewer's state (lms-course.cta.ts), the rich
 * description (re-sanitized by `render-html.ts` through RichHtml), info lists and the outline with locks.
 *
 * Free enrollment: "Log in to enroll" opens the login (`promptLogin`, a stub until SP-1) and remembers
 * the click; after `onLogin` the view reloads and the enrollment is sent. "Enroll for free" posts
 * `POST /site/enroll { courseId }`; the server decides (MEMBER only, published, open, not full).
 * A 401 from enroll also leads to the login. In the Editor without `?course=` a sample course shows.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FC, type ReactNode } from 'react';
import type { CourseViewResponse, PublicCourse } from '../../../../lib/types.ts';
import { isAbort, SiteApiError, siteErrorMessage, siteRequest } from '../../../../site/api.ts';
import { linkTo, queryParam, viewMode } from '../../../../site/location.ts';
import { loggedIn, onLogin, onLogout, promptLogin } from '../../../../site/member.ts';
import { COMMON } from '../../../../site/strings.ts';
import { Button, ErrorState, ProgressBar, RichHtml, Spinner, StateMessage } from '../../../../site/ui/parts.tsx';
import { ClockIcon, LessonsIcon, LevelIcon, QuizIcon } from '../../../../site/ui/icons.tsx';
import { levelText } from '../../../../site/ui/format.ts';
import { boolProp, colorProp, intProp, pathProp } from '../../../../site/ui/props.ts';
import uiStyles from '../../../../site/ui/ui.module.css';
import { defineWidget, type StringProps } from '../../../../site/ui/widget.ts';
import { WidgetRoot } from '../../../../site/ui/WidgetRoot.tsx';
import { CourseHero } from './CourseHero.tsx';
import { CheckIcon, DotIcon, InfoIcon, PackageIcon, TagIcon, UserIcon } from './course-icons.tsx';
import { COURSE_DEFAULTS, COURSE_PROPS, RADIUS_MAX, type CourseProp } from './lms-course.config.ts';
import { courseCta, type Cta } from './lms-course.cta.ts';
import { COURSE, COURSE_SAMPLE } from './lms-course.strings.ts';
import styles from './lms-course.module.css';
import { Outline } from './Outline.tsx';

type Props = StringProps<CourseProp>;

type EnrollResponse = { enrollment: NonNullable<CourseViewResponse['enrollment']>; created: boolean };

type Load =
  | { kind: 'loading' }
  | { kind: 'notFound' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; view: CourseViewResponse; sample: boolean };

const SLUG_MAX = 120;

function sampleView(): CourseViewResponse {
  const outline = COURSE_SAMPLE.topics.map((t, ti) => ({
    id: `sample-t${ti}`,
    title: t.title,
    summary: '',
    items: t.items.map((i, ii) => ({ id: `sample-t${ti}-i${ii}`, kind: i.kind, title: i.title, durationMin: i.durationMin, locked: true })),
  }));
  const items = outline.flatMap((t) => t.items);
  const course: PublicCourse = {
    id: 'sample',
    slug: '',
    title: COURSE_SAMPLE.title,
    summary: COURSE_SAMPLE.summary,
    category: COURSE_SAMPLE.category,
    level: 'beginner',
    imageUrl: '',
    priceType: 'free',
    price: 0,
    salePrice: null,
    lessons: items.filter((i) => i.kind === 'lesson').length,
    quizzes: items.filter((i) => i.kind === 'quiz').length,
    durationMin: items.reduce((sum, i) => sum + i.durationMin, 0),
    description: COURSE_SAMPLE.description,
    introVideo: null,
    tags: [],
    learn: [...COURSE_SAMPLE.learn],
    requirements: [...COURSE_SAMPLE.requirements],
    audience: [],
    materials: [],
    outline,
    enrollmentOpen: true,
    completionMode: 'flexible',
  };
  return { course, enrollment: null, ownerPreview: false };
}

/** Titled icon list inside the sidebar card (requirements, audience, materials). */
const InfoList: FC<{ title: string; items: string[]; icon: ReactNode }> = ({ title, items, icon }) =>
  items.length === 0 ? null : (
    <section className={styles.sideSection}>
      <h3 className={styles.sideTitle}>{title}</h3>
      <ul className={styles.iconList}>
        {items.map((text, i) => (
          <li key={`${i}-${text}`}>
            <span className={styles.listIcon}>{icon}</span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );

/** "What you will learn": checklist in a soft panel. */
const LearnList: FC<{ items: string[] }> = ({ items }) =>
  items.length === 0 ? null : (
    <section className={`${styles.section} ${styles.learn}`}>
      <h3 className={styles.sectionTitle}>{COURSE.learn}</h3>
      <ul className={styles.checkList}>
        {items.map((text, i) => (
          <li key={`${i}-${text}`}>
            <span className={styles.checkIcon}>
              <CheckIcon size={12} />
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );

const CourseWidget: FC<Props> = (props) => {
  const showOutline = boolProp(props.showOutline, COURSE_DEFAULTS.showOutline);
  const showInfo = boolProp(props.showInfo, COURSE_DEFAULTS.showInfo);
  const accent = colorProp(props.accentColor, COURSE_DEFAULTS.accentColor);
  const radius = intProp(props.cornerRadius, 0, RADIUS_MAX, COURSE_DEFAULTS.cornerRadius);
  const coursesPage = pathProp(props.coursesPageUrl);
  const learnPage = pathProp(props.learnPageUrl);

  const [slug] = useState(() => queryParam('course').slice(0, SLUG_MAX));
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [member, setMember] = useState(loggedIn);
  const [enrolling, setEnrolling] = useState(false);
  const [notice, setNotice] = useState('');
  const [enrollError, setEnrollError] = useState('');
  const wantsEnroll = useRef(false);
  const ctaRef = useRef<HTMLDivElement>(null);
  const focusCta = useRef(false);

  // Login / logout on this page: the token changes, so the view (enrollment, locks) is read again.
  useEffect(() => {
    const offIn = onLogin(() => {
      setMember(true);
      setReloadKey((k) => k + 1);
    });
    const offOut = onLogout(() => {
      wantsEnroll.current = false;
      setMember(false);
      setNotice('');
      setReloadKey((k) => k + 1);
    });
    return () => {
      offIn();
      offOut();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    setEnrollError('');
    if (!slug) {
      // No course in the link: sample in the Editor, "Course not found" on the site.
      void viewMode().then((mode) => {
        if (live) setLoad(mode === 'Editor' ? { kind: 'ready', view: sampleView(), sample: true } : { kind: 'notFound' });
      });
      return () => {
        live = false;
      };
    }
    setLoad((old) => (old.kind === 'ready' ? old : { kind: 'loading' }));
    siteRequest<CourseViewResponse>('site/course', { query: { slug }, signal: controller.signal })
      .then((view) => setLoad({ kind: 'ready', view, sample: false }))
      .catch((err: unknown) => {
        if (isAbort(err, controller.signal)) return;
        if (err instanceof SiteApiError && err.status === 404) setLoad({ kind: 'notFound' });
        else setLoad({ kind: 'error', message: siteErrorMessage(err) });
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [slug, reloadKey]);

  const view = load.kind === 'ready' ? load.view : null;
  const sample = load.kind === 'ready' && load.sample;
  // The server knows who is asking (token); the browser-side check can miss a member in a custom element.
  const cta: Cta | null = view ? courseCta(view, member || view.viewer === 'member') : null;

  const askLogin = useCallback(async () => {
    wantsEnroll.current = true;
    setNotice(COURSE.loginWaiting);
    const opened = await promptLogin();
    if (!opened) setNotice(COURSE.loginHelp);
    // The dialog closed (logged in or cancelled): read the view again. If the server now sees a member,
    // the call to action turns into "Enroll" and the remembered click enrolls (effect below).
    else setReloadKey((k) => k + 1);
  }, []);

  const enroll = useCallback(async () => {
    if (!view || sample || enrolling) return;
    wantsEnroll.current = false;
    setEnrolling(true);
    setEnrollError('');
    setNotice('');
    try {
      const res = await siteRequest<EnrollResponse>('site/enroll', { method: 'POST', body: { courseId: view.course.id } });
      focusCta.current = true;
      setLoad({ kind: 'ready', view: { ...view, enrollment: res.enrollment }, sample: false });
      setNotice(COURSE.enrolledNotice);
      // Locks change once enrolled: read the outline again (quietly, the page stays as is).
      setReloadKey((k) => k + 1);
    } catch (err) {
      if (err instanceof SiteApiError && err.status === 401) {
        setMember(false);
        void askLogin();
      } else if (err instanceof SiteApiError && err.code === 'ENROLLMENT_PAUSED') {
        setLoad({ kind: 'ready', view: { ...view, course: { ...view.course, enrollmentOpen: false } }, sample: false });
      } else if (err instanceof SiteApiError && err.code === 'COURSE_FULL') {
        setEnrollError(COURSE.full);
      } else {
        setEnrollError(siteErrorMessage(err));
      }
    } finally {
      setEnrolling(false);
    }
  }, [view, sample, enrolling, askLogin]);

  // "Log in to enroll" → login → the reloaded view says "Enroll for free": finish the enrollment.
  useEffect(() => {
    if (wantsEnroll.current && cta?.kind === 'enroll' && !enrolling) void enroll();
  }, [cta?.kind, enroll, enrolling]);

  // After enrolling, keyboard focus moves to the new "Start learning" link.
  useEffect(() => {
    if (!focusCta.current || cta?.kind === 'enroll') return;
    focusCta.current = false;
    ctaRef.current?.querySelector<HTMLElement>('a, button')?.focus();
  }, [cta?.kind]);

  const completed = useMemo(() => new Set(view?.enrollment?.completedItems ?? []), [view]);
  const learnHref = useCallback(
    (itemId: string) => (view && view.course.slug ? linkTo('learn', { course: view.course.slug, item: itemId }, { learn: learnPage }) : ''),
    [view, learnPage],
  );
  const catalogHref = linkTo('courses', {}, { courses: coursesPage });

  let body;
  if (load.kind === 'loading') {
    body = <Spinner label={COURSE.loading} />;
  } else if (load.kind === 'notFound') {
    body = (
      <StateMessage
        title={COURSE.notFound}
        text={COURSE.notFoundHint}
        action={
          <a className={`${uiStyles.button} ${uiStyles.secondary}`} href={catalogHref}>
            {COURSE.backToCatalog}
          </a>
        }
      />
    );
  } else if (load.kind === 'error') {
    body = <ErrorState message={load.message} onRetry={() => setReloadKey((k) => k + 1)} />;
  } else {
    const { course } = load.view;
    const linkButton = (href: string, label: string) =>
      href ? (
        <a className={`${uiStyles.button} ${uiStyles.block} ${styles.ctaButton}`} href={href}>
          {label}
        </a>
      ) : (
        <Button block disabled className={styles.ctaButton}>
          {label}
        </Button>
      );
    let action;
    let hint = '';
    switch (cta!.kind) {
      case 'preview':
      case 'start':
        action = linkButton(cta!.itemId ? learnHref(cta!.itemId) : '', cta!.label);
        if (cta!.kind === 'preview') hint = COURSE.previewNote;
        break;
      case 'continue':
        action = linkButton(learnHref(cta!.itemId), cta!.label);
        break;
      case 'completed':
        action = cta!.certificateCode ? (
          linkButton(linkTo('certificate', { code: cta!.certificateCode }), cta!.label)
        ) : (
          <>
            <p className={styles.done}>
              <span className={styles.doneIcon}>
                <CheckIcon size={12} />
              </span>
              {cta!.label}
            </p>
            {cta!.itemId && (
              <a className={`${uiStyles.button} ${uiStyles.secondary} ${uiStyles.block} ${styles.ctaButton}`} href={learnHref(cta!.itemId)}>
                {COURSE.review}
              </a>
            )}
          </>
        );
        break;
      case 'paused':
        action = (
          <Button block disabled className={styles.ctaButton}>
            {cta!.label}
          </Button>
        );
        hint = COURSE.pausedHint;
        break;
      case 'buy':
        action = (
          <Button block disabled className={styles.ctaButton}>
            {cta!.label}
          </Button>
        );
        hint = COURSE.buyUnavailable;
        break;
      case 'login':
        action = (
          <Button block className={styles.ctaButton} data-preview={sample || undefined} onClick={() => void askLogin()} disabled={sample}>
            {cta!.label}
          </Button>
        );
        break;
      case 'enroll':
        action = (
          <Button
            block
            className={styles.ctaButton}
            data-preview={sample || undefined}
            onClick={() => void enroll()}
            disabled={sample || enrolling}
            aria-busy={enrolling}
          >
            {enrolling && <span className={styles.btnSpinner} aria-hidden="true" />}
            {enrolling ? COURSE.enrolling : cta!.label}
          </Button>
        );
        break;
    }
    const progress = load.view.enrollment && load.view.enrollment.status !== 'completed' ? load.view.enrollment.progressPct : null;

    body = (
      <>
        {sample && <p className={styles.note}>{COURSE.editorSampleNote}</p>}
        <CourseHero course={course} badge={sample ? COMMON.sample : undefined}>
          <div className={styles.cta} ref={ctaRef}>
            {progress !== null && progress > 0 && (
              <div className={styles.progress}>
                <span className={styles.progressLabel} aria-hidden="true">
                  {COURSE.progressLabel}
                </span>
                <ProgressBar value={progress} label={COURSE.progressLabel} />
              </div>
            )}
            {action}
            {hint && (
              <p className={styles.hint}>
                <InfoIcon size={14} />
                <span>{hint}</span>
              </p>
            )}
            {enrollError && <p className={styles.error} role="alert">{enrollError}</p>}
            <p className={styles.notice} aria-live="polite">{notice}</p>
          </div>
        </CourseHero>
        <div className={styles.columns}>
          <div className={styles.main}>
            {course.description && (
              <section className={styles.section}>
                <h3 className={styles.sectionTitle}>{COURSE.about}</h3>
                <RichHtml html={course.description} className={styles.rich} />
              </section>
            )}
            {showInfo && <LearnList items={course.learn} />}
            {showOutline && (
              <section className={styles.section}>
                <div className={styles.sectionHead}>
                  <h3 className={styles.sectionTitle}>{COURSE.outline}</h3>
                  <span className={styles.sectionMeta}>
                    {[COURSE.topics(course.outline.length), COMMON.lessons(course.lessons), course.quizzes > 0 ? COMMON.quizzes(course.quizzes) : '', COMMON.duration(course.durationMin)]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                <Outline topics={course.outline} completed={completed} itemHref={sample ? () => '' : learnHref} />
              </section>
            )}
          </div>
          {showInfo && (
            <aside className={styles.side} aria-label={COURSE.includes}>
              <section className={styles.sideSection}>
                <h3 className={styles.sideTitle}>{COURSE.includes}</h3>
                <ul className={styles.iconList}>
                  {course.lessons > 0 && (
                    <li>
                      <span className={styles.listIcon}><LessonsIcon /></span>
                      <span>{COMMON.lessons(course.lessons)}</span>
                    </li>
                  )}
                  {course.quizzes > 0 && (
                    <li>
                      <span className={styles.listIcon}><QuizIcon /></span>
                      <span>{COMMON.quizzes(course.quizzes)}</span>
                    </li>
                  )}
                  {course.durationMin > 0 && (
                    <li>
                      <span className={styles.listIcon}><ClockIcon /></span>
                      <span>{COMMON.duration(course.durationMin)}</span>
                    </li>
                  )}
                  <li>
                    <span className={styles.listIcon}><LevelIcon /></span>
                    <span>
                      {COURSE.level}: {levelText(course.level)}
                    </span>
                  </li>
                </ul>
              </section>
              <InfoList title={COURSE.requirements} items={course.requirements} icon={<DotIcon />} />
              <InfoList title={COURSE.audience} items={course.audience} icon={<UserIcon />} />
              <InfoList title={COURSE.materials} items={course.materials} icon={<PackageIcon />} />
              {course.tags.length > 0 && (
                <section className={styles.sideSection}>
                  <h3 className={styles.sideTitle}>{COURSE.tags}</h3>
                  <p className={styles.tagList}>
                    {course.tags.map((t) => (
                      <span key={t} className={styles.tagChip}>
                        <TagIcon size={12} />
                        {t}
                      </span>
                    ))}
                  </p>
                </section>
              )}
            </aside>
          )}
        </div>
      </>
    );
  }

  return (
    <WidgetRoot label={COURSE.regionLabel} accent={accent} radius={radius} className={styles.root}>
      {body}
    </WidgetRoot>
  );
};

export default defineWidget(CourseWidget, COURSE_PROPS);
