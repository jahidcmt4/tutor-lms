/**
 * LMS Course widget (SITE-02, ENR-01, architecture §7 page `course`): the course from `?course=<slug>`
 * via `GET /site/course`, with the call to action for the viewer's state (lms-course.cta.ts), the rich
 * description (re-sanitized by `render-html.ts` through RichHtml), info lists and the outline with locks.
 *
 * Free enrollment: "Log in to enroll" opens the login (`promptLogin`, a stub until SP-1) and remembers
 * the click; after `onLogin` the view reloads and the enrollment is sent. "Enroll for free" posts
 * `POST /site/enroll { courseId }`; the server decides (MEMBER only, published, open, not full).
 * A 401 from enroll also leads to the login. In the Editor without `?course=` a sample course shows.
 *
 * Designs (`design` prop): Classic (Free), Sidebar and Banner (Pro, `useDesign`). All share the data,
 * the CTA block (CourseCta.tsx) and the content sections (CourseSections.tsx); only the layout changes.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FC } from 'react';
import type { CourseViewResponse, PublicCourse } from '../../../../lib/types.ts';
import { isAbort, SiteApiError, siteErrorMessage, siteRequest } from '../../../../site/api.ts';
import { linkTo, queryParam, viewMode, type ViewMode } from '../../../../site/location.ts';
import { loggedIn, onLogin, onLogout, promptLogin } from '../../../../site/member.ts';
import { COMMON } from '../../../../site/strings.ts';
import { designProp, useDesign } from '../../../../site/ui/design.ts';
import { ErrorState, ProDesignNote, Spinner, StateMessage } from '../../../../site/ui/parts.tsx';
import { boolProp, colorProp, intProp, pathProp } from '../../../../site/ui/props.ts';
import uiStyles from '../../../../site/ui/ui.module.css';
import { defineWidget, type StringProps } from '../../../../site/ui/widget.ts';
import { WidgetRoot } from '../../../../site/ui/WidgetRoot.tsx';
import { CourseBannerLayout } from './CourseBannerLayout.tsx';
import { CourseCta } from './CourseCta.tsx';
import { CourseHero } from './CourseHero.tsx';
import { AboutSection, ExtraInfo, IncludesSection, LearnList, OutlineSection, type CourseLayoutProps } from './CourseSections.tsx';
import { CourseSidebarLayout } from './CourseSidebarLayout.tsx';
import { COURSE_DEFAULTS, COURSE_DESIGNS, COURSE_PROPS, RADIUS_MAX, type CourseProp } from './lms-course.config.ts';
import { courseCta, type Cta } from './lms-course.cta.ts';
import { checkPurchase, clearPurchaseMarker, purchaseReturn, startPurchase, waitForEnrollment, type PurchaseCheck } from './lms-course.buy.ts';
import { COURSE, COURSE_SAMPLE } from './lms-course.strings.ts';
import styles from './lms-course.module.css';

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

const CourseWidget: FC<Props> = (props) => {
  const { design, locked } = useDesign(designProp(props.design, COURSE_DESIGNS), COURSE_DESIGNS);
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
  const [buying, setBuying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  /** Order number of an unpaid offline order for this course (null = none). */
  const [awaitingOrder, setAwaitingOrder] = useState<string | null>(null);
  const wantsBuy = useRef(false);
  const ctaRef = useRef<HTMLDivElement>(null);
  const focusCta = useRef(false);
  const [mode, setMode] = useState<ViewMode>('Site');

  useEffect(() => {
    let live = true;
    void viewMode().then((m) => {
      if (live) setMode(m);
    });
    return () => {
      live = false;
    };
  }, []);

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

  // Paid course (Pro): members go to the Wix checkout; visitors log in first, then continue.
  const buy = useCallback(async () => {
    if (!view || sample || buying) return;
    if (!(member || view.viewer === 'member')) {
      wantsBuy.current = true;
      void askLogin();
      return;
    }
    wantsBuy.current = false;
    setBuying(true);
    setEnrollError('');
    setNotice('');
    try {
      await startPurchase(view.course.id); // navigates to the Wix checkout
    } catch (err) {
      if (err instanceof SiteApiError && err.status === 401) {
        setMember(false);
        wantsBuy.current = true;
        void askLogin();
      } else if (err instanceof SiteApiError && err.code === 'ALREADY_ENROLLED') {
        setReloadKey((k) => k + 1);
      } else if (err instanceof SiteApiError && err.code === 'AWAITING_PAYMENT') {
        setAwaitingOrder('');
      } else {
        setEnrollError(siteErrorMessage(err));
      }
      setBuying(false);
    }
  }, [view, sample, buying, member, askLogin]);

  // "Log in to buy" → login → the reloaded view is a member's: continue to checkout.
  useEffect(() => {
    if (wantsBuy.current && cta?.kind === 'buy' && view?.viewer === 'member' && !buying) void buy();
  }, [cta?.kind, view?.viewer, buy, buying]);

  // Back from the Wix checkout (marker or ?purchase=1): confirm the order, then read the view again.
  // Any other visit of a member to a paid course: one quiet check, so an unpaid offline order shows
  // "waiting for payment" (no second Buy) and an order paid meanwhile enrolls.
  const courseId = view?.course.id ?? '';
  const isEnrolled = Boolean(view?.enrollment);
  const isPaid = view?.course.priceType === 'paid';
  const viewer = view?.viewer;
  useEffect(() => {
    setAwaitingOrder(null);
    if (!courseId || sample || isEnrolled || viewer !== 'member' || !isPaid) return;
    const controller = new AbortController();
    const returning = purchaseReturn(courseId);
    const done = (result: PurchaseCheck) => {
      if (controller.signal.aborted) return;
      setConfirming(false);
      if (result.status === 'enrolled') {
        setNotice(COURSE.purchaseDone);
        focusCta.current = true;
        setReloadKey((k) => k + 1);
      } else if (result.status === 'awaitingPayment') {
        clearPurchaseMarker(courseId);
        setNotice('');
        setAwaitingOrder(result.orderNumber);
      } else if (returning) {
        setNotice(COURSE.purchaseSlow);
      }
    };
    if (returning) {
      setConfirming(true);
      setNotice(COURSE.confirmingPurchase);
      void waitForEnrollment(courseId, { signal: controller.signal }).then(done);
    } else {
      checkPurchase(courseId, controller.signal).then(done, () => undefined);
    }
    return () => controller.abort();
  }, [courseId, viewer, isEnrolled, isPaid, sample]);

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
    const progress = load.view.enrollment && load.view.enrollment.status !== 'completed' ? load.view.enrollment.progressPct : null;
    const ctaBlock = (
      <CourseCta
        cta={cta!}
        sample={sample}
        enrolling={enrolling}
        progress={progress}
        enrollError={enrollError}
        notice={notice}
        learnHref={learnHref}
        onEnroll={() => void enroll()}
        onBuy={() => void buy()}
        myCoursesHref={sample ? '' : linkTo('myCourses', {})}
        buying={buying || confirming}
        awaitingOrder={awaitingOrder}
        onLogin={() => void askLogin()}
        ctaRef={ctaRef}
      />
    );
    const badge = sample ? COMMON.sample : undefined;
    const itemHref = sample ? () => '' : learnHref;
    const layout: CourseLayoutProps = { course, badge, cta: ctaBlock, showInfo, showOutline, completed, itemHref };

    let page;
    if (design === 'sidebar') page = <CourseSidebarLayout {...layout} />;
    else if (design === 'banner') page = <CourseBannerLayout {...layout} />;
    else
      page = (
        <>
          <CourseHero course={course} badge={badge}>
            {ctaBlock}
          </CourseHero>
          <div className={styles.columns}>
            <div className={styles.main}>
              <AboutSection course={course} />
              {showInfo && <LearnList items={course.learn} />}
              {showOutline && <OutlineSection course={course} completed={completed} itemHref={itemHref} />}
            </div>
            {showInfo && (
              <aside className={styles.side} aria-label={COURSE.includes}>
                <IncludesSection course={course} />
                <ExtraInfo course={course} />
              </aside>
            )}
          </div>
        </>
      );

    body = (
      <>
        {sample && <p className={styles.note}>{COURSE.editorSampleNote}</p>}
        {page}
      </>
    );
  }

  return (
    <WidgetRoot label={COURSE.regionLabel} accent={accent} radius={radius} className={styles.root}>
      {locked && mode !== 'Site' && <ProDesignNote />}
      {body}
    </WidgetRoot>
  );
};

export default defineWidget(CourseWidget, COURSE_PROPS);
