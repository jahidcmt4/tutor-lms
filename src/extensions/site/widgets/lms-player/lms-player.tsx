/**
 * LMS Player widget (SITE-03, PRG-01..04, CNT-02; architecture §7 page `learn`, `?course=<slug>&item=<itemId>`).
 *
 * 1. `GET /site/course?slug=` → outline, the member's enrollment (progress, completed lessons, resume item)
 *    or `ownerPreview`. No enrollment: "Log in" / "Not enrolled" message with a link back to the course page.
 * 2. `GET /site/learn?courseId=&itemId=` → the lesson (title, sanitized body, video) or the quiz intro.
 *    The server writes the resume point. 403 → not enrolled. Only what the server returned is rendered.
 * 3. `POST /site/progress` (Mark as complete) and `POST /site/complete` (Complete course, PRG-03) update
 *    progress from the server's answer.
 * Quiz items render `QuizSlot` (quiz player, chunk 027). Passed marks come from `enrollment.passedQuizzes`
 * on load, then from quiz results in this session.
 * Switching items does not rewrite the page URL (no router calls before SP-2); sidebar links carry the URL.
 * Design (`design` prop): Classic (Free), Focus and Cinema (Pro, `useDesign`); layouts in PlayerLayout.tsx.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FC, type ReactNode } from 'react';
import type { CourseViewResponse, LearnLessonResponse, LearnQuizResponse, LearnResponse, OutlineTopic, ProgressResponse } from '../../../../lib/types.ts';
import { isAbort, SiteApiError, siteErrorMessage, siteRequest } from '../../../../site/api.ts';
import { linkTo, queryParam, viewMode } from '../../../../site/location.ts';
import { loggedIn, onLogin, onLogout } from '../../../../site/member.ts';
import { COMMON } from '../../../../site/strings.ts';
import { ClockIcon } from '../../../../site/ui/icons.tsx';
import { designProp, useDesign } from '../../../../site/ui/design.ts';
import { Button, ErrorState, ProDesignNote, RichHtml, Spinner, StateMessage } from '../../../../site/ui/parts.tsx';
import { colorProp, intProp, pathProp } from '../../../../site/ui/props.ts';
import ui from '../../../../site/ui/ui.module.css';
import { defineWidget, type StringProps } from '../../../../site/ui/widget.ts';
import { WidgetRoot } from '../../../../site/ui/WidgetRoot.tsx';
import { canCompleteCourse, flatItems, neighbours, passedFromView, quizPassed, startItemId } from './lms-player.logic.ts';
import { PLAYER_DEFAULTS, PLAYER_DESIGNS, PLAYER_PROPS, RADIUS_MAX, type PlayerDesign, type PlayerProp } from './lms-player.config.ts';
import { PLAYER, PLAYER_SAMPLE } from './lms-player.strings.ts';
import { QuizSlot } from './QuizSlot.tsx';
import { CheckIcon, HelpIcon, PlayIcon, TrophyIcon } from './player-icons.tsx';
import { designRootClass, PlayerShell, type NavInfo } from './PlayerLayout.tsx';
import { VideoPlayer } from './VideoPlayer.tsx';
import styles from './lms-player.module.css';

type Props = StringProps<PlayerProp>;
type LearnAnswer = LearnResponse & { preview?: boolean };

interface Progress {
  pct: number;
  completed: string[];
  status: 'active' | 'completed';
  certificateCode: string;
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'editor' }
  | { kind: 'noCourse' }
  | { kind: 'notFound' }
  | { kind: 'loggedOut' }
  | { kind: 'notEnrolled' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; view: CourseViewResponse };

type Content = { kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; message: string; notEnrolled: boolean } | { kind: 'item'; data: LearnAnswer };

const LinkButton: FC<{ href: string; label: string; secondary?: boolean }> = ({ href, label, secondary }) => (
  <a className={[ui.button, secondary && ui.secondary].filter(Boolean).join(' ')} href={href}>
    {label}
  </a>
);

const DoneChip: FC<{ label: string; status?: boolean }> = ({ label, status }) => (
  <p className={styles.doneTag} role={status ? 'status' : undefined}>
    <span className={styles.doneTagIcon}>
      <CheckIcon size={12} />
    </span>
    {label}
  </p>
);

const KindChip: FC<{ kind: 'lesson' | 'quiz'; durationMin?: number }> = ({ kind, durationMin = 0 }) => (
  <div className={styles.itemEyebrow}>
    <span className={styles.kindChip} data-kind={kind}>
      {kind === 'quiz' ? <HelpIcon size={14} /> : <PlayIcon size={14} />}
      {kind === 'quiz' ? PLAYER.quizKind : PLAYER.lessonKind}
    </span>
    {durationMin > 0 && (
      <span className={styles.itemDuration}>
        <ClockIcon size={14} />
        {COMMON.duration(durationMin)}
      </span>
    )}
  </div>
);

function sampleOutline(): OutlineTopic[] {
  return PLAYER_SAMPLE.topics.map((t, ti) => ({
    id: `sample-t${ti}`,
    title: t.title,
    summary: '',
    items: t.items.map((it, ii) => ({ id: `sample-${ti}-${ii}`, kind: it.kind, title: it.title, durationMin: 0 })),
  }));
}

const Player: FC<Props> = (props) => {
  const accent = colorProp(props.accentColor, PLAYER_DEFAULTS.accentColor);
  const radius = intProp(props.cornerRadius, 0, RADIUS_MAX, PLAYER_DEFAULTS.cornerRadius);
  const { design, locked } = useDesign(designProp(props.design, PLAYER_DESIGNS), PLAYER_DESIGNS);
  const [inSite, setInSite] = useState(true);
  useEffect(() => {
    if (!locked) return;
    let live = true;
    void viewMode().then((mode) => {
      if (live) setInSite(mode === 'Site');
    });
    return () => {
      live = false;
    };
  }, [locked]);
  const owner = useMemo(
    () => ({ course: pathProp(props.coursePageUrl), courses: pathProp(props.coursesPageUrl), certificate: pathProp(props.certificatePageUrl), learn: '' }),
    [props.coursePageUrl, props.coursesPageUrl, props.certificatePageUrl],
  );

  const slug = useMemo(() => queryParam('course').slice(0, 120), []);
  const requestedItem = useMemo(() => queryParam('item').slice(0, 64), []);

  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [passed, setPassed] = useState<Set<string>>(() => new Set());
  const [currentId, setCurrentId] = useState('');
  const [finished, setFinished] = useState(false);
  const [content, setContent] = useState<Content>({ kind: 'idle' });
  const [contentKey, setContentKey] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [marking, setMarking] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [actionError, setActionError] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);

  // Reload after a login or logout on this page.
  useEffect(() => {
    const offIn = onLogin(() => setReloadKey((k) => k + 1));
    const offOut = onLogout(() => setReloadKey((k) => k + 1));
    return () => {
      offIn();
      offOut();
    };
  }, []);

  // 1. Course view.
  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    setPhase({ kind: 'loading' });
    void (async () => {
      if (!slug) {
        const mode = await viewMode();
        if (live) setPhase(mode === 'Editor' ? { kind: 'editor' } : { kind: 'noCourse' });
        return;
      }
      try {
        const view = await siteRequest<CourseViewResponse>('site/course', { query: { slug }, signal: controller.signal });
        if (!live) return;
        if (!view.enrollment && !view.ownerPreview) {
          setPhase(loggedIn() ? { kind: 'notEnrolled' } : { kind: 'loggedOut' });
          return;
        }
        const e = view.enrollment;
        setProgress(e ? { pct: e.progressPct, completed: e.completedItems, status: e.status, certificateCode: e.certificateCode } : null);
        const passedIds = passedFromView(e?.passedQuizzes);
        setPassed(passedIds);
        const items = flatItems(view.course.outline);
        setCurrentId((old) =>
          old && items.some((i) => i.id === old) ? old : startItemId(items, requestedItem, e?.lastItemId ?? '', new Set(e?.completedItems ?? []), passedIds),
        );
        setPhase({ kind: 'ready', view });
      } catch (error) {
        if (!live || isAbort(error, controller.signal)) return;
        if (error instanceof SiteApiError && error.status === 404) setPhase({ kind: 'notFound' });
        else setPhase({ kind: 'error', message: siteErrorMessage(error) });
      }
    })();
    return () => {
      live = false;
      controller.abort();
    };
  }, [slug, requestedItem, reloadKey]);

  const view = phase.kind === 'ready' ? phase.view : null;
  const courseId = view?.course.id ?? '';
  const preview = Boolean(view?.ownerPreview);
  const outline = useMemo(() => view?.course.outline ?? [], [view]);
  const items = useMemo(() => flatItems(outline), [outline]);
  const completed = useMemo(() => new Set(progress?.completed ?? []), [progress]);

  // 2. Item content.
  useEffect(() => {
    if (!courseId || !currentId || finished) return;
    const controller = new AbortController();
    setContent({ kind: 'loading' });
    setActionError('');
    siteRequest<LearnAnswer>('site/learn', { query: { courseId, itemId: currentId }, signal: controller.signal })
      .then((data) => {
        setContent({ kind: 'item', data });
        if (data.kind === 'quiz' && quizPassed(data.attempts)) setPassed((old) => (old.has(data.item.id) ? old : new Set(old).add(data.item.id)));
      })
      .catch((error: unknown) => {
        if (isAbort(error, controller.signal)) return;
        const notEnrolled = error instanceof SiteApiError && error.status === 403 && error.code === 'NOT_ENROLLED';
        setContent({ kind: 'error', message: siteErrorMessage(error), notEnrolled });
      });
    return () => controller.abort();
  }, [courseId, currentId, finished, contentKey]);

  // Move focus to the new item's heading after a user-chosen switch (keyboard and screen reader users).
  useEffect(() => {
    if (!moveFocus.current) return;
    if (content.kind === 'item' || finished) {
      moveFocus.current = false;
      headingRef.current?.focus();
    }
  }, [content, finished]);

  const select = useCallback((itemId: string) => {
    moveFocus.current = true;
    setFinished(false);
    setSidebarOpen(false);
    setCurrentId(itemId);
  }, []);

  const showFinish = () => {
    moveFocus.current = true;
    setFinished(true);
    setActionError('');
  };

  const applyProgress = useCallback((p: ProgressResponse) => {
    setProgress({ pct: p.progressPct, completed: p.completedItems, status: p.status, certificateCode: p.certificateCode });
  }, []);

  const markComplete = (lessonId: string) => {
    setMarking(true);
    setActionError('');
    siteRequest<ProgressResponse>('site/progress', { method: 'POST', body: { courseId, lessonId } })
      .then(applyProgress)
      .catch((error: unknown) => setActionError(siteErrorMessage(error)))
      .finally(() => setMarking(false));
  };

  const completeCourse = () => {
    setCompleting(true);
    setActionError('');
    siteRequest<ProgressResponse>('site/complete', { method: 'POST', body: { courseId } })
      .then(applyProgress)
      .catch((error: unknown) => setActionError(siteErrorMessage(error)))
      .finally(() => setCompleting(false));
  };

  const courseHref = slug ? linkTo('course', { course: slug }, owner) : linkTo('courses', {}, owner);
  const itemHref = useCallback((itemId: string) => linkTo('learn', { course: slug, item: itemId }, owner), [slug, owner]);

  // ---------- non-ready states ----------

  const frame = (body: ReactNode) => (
    <WidgetRoot label={PLAYER.regionLabel} accent={accent} radius={radius} className={designRootClass(design)}>
      {locked && !inSite && <ProDesignNote />}
      {body}
    </WidgetRoot>
  );

  switch (phase.kind) {
    case 'loading':
      return frame(<Spinner />);
    case 'noCourse':
      return frame(<StateMessage title={PLAYER.noCourseTitle} text={PLAYER.noCourseText} action={<LinkButton href={linkTo('courses', {}, owner)} label={PLAYER.browseCourses} />} />);
    case 'notFound':
      return frame(<StateMessage title={PLAYER.notFoundTitle} text={PLAYER.notFoundText} action={<LinkButton href={linkTo('courses', {}, owner)} label={PLAYER.browseCourses} />} />);
    case 'loggedOut':
      return frame(<StateMessage title={PLAYER.loggedOutTitle} text={PLAYER.loggedOutText} action={<LinkButton href={courseHref} label={PLAYER.backToCourse} />} />);
    case 'notEnrolled':
      return frame(<StateMessage title={PLAYER.notEnrolledTitle} text={PLAYER.notEnrolledText} action={<LinkButton href={courseHref} label={PLAYER.backToCourse} />} />);
    case 'error':
      return frame(<ErrorState message={phase.message} onRetry={() => setReloadKey((k) => k + 1)} />);
    case 'editor':
      return frame(<EditorSample design={design} sidebarOpen={sidebarOpen} onToggle={() => setSidebarOpen((o) => !o)} />);
    case 'ready':
      break;
  }

  if (items.length === 0) {
    return frame(<StateMessage title={PLAYER.emptyCourseTitle} text={PLAYER.emptyCourseText} action={<LinkButton href={courseHref} label={PLAYER.backToCourse} secondary />} />);
  }

  // ---------- ready ----------

  const course = phase.view.course;
  const status = progress?.status ?? 'active';
  const courseDone = status === 'completed';
  const showComplete = !preview && progress !== null && canCompleteCourse(course.completionMode, status, items, completed);
  const current = items.find((i) => i.id === currentId) ?? null;
  const { prev, next } = neighbours(items, currentId);
  const certificateHref = progress?.certificateCode ? linkTo('certificate', { code: progress.certificateCode }, owner) : '';

  const completeBlock = (
    <div className={styles.status}>
      {courseDone ? (
        <>
          <DoneChip label={PLAYER.courseCompleted} />
          {certificateHref && <LinkButton href={certificateHref} label={PLAYER.viewCertificate} secondary />}
        </>
      ) : showComplete ? (
        <Button onClick={completeCourse} disabled={completing} aria-busy={completing} block>
          {completing ? PLAYER.completing : PLAYER.completeCourse}
        </Button>
      ) : null}
    </div>
  );

  let main;
  if (finished) {
    main = (
      <div className={styles.finish}>
        <span className={styles.finishIcon}>
          <TrophyIcon size={28} />
        </span>
        <h2 ref={headingRef} tabIndex={-1} className={styles.itemHeading}>
          {courseDone ? PLAYER.courseCompleted : PLAYER.allDoneTitle}
        </h2>
        <p className={styles.muted}>
          {courseDone ? PLAYER.courseCompletedText : course.completionMode === 'strict' && !showComplete ? PLAYER.strictHint : PLAYER.allDoneText}
        </p>
        <div className={styles.finishActions}>
          {!courseDone && showComplete && (
            <Button onClick={completeCourse} disabled={completing} aria-busy={completing}>
              {completing ? PLAYER.completing : PLAYER.completeCourse}
            </Button>
          )}
          {courseDone && certificateHref && <LinkButton href={certificateHref} label={PLAYER.viewCertificate} />}
          <LinkButton href={courseHref} label={PLAYER.backToCourse} secondary />
        </div>
      </div>
    );
  } else if (content.kind === 'loading' || content.kind === 'idle') {
    main = <Spinner />;
  } else if (content.kind === 'error') {
    main = content.notEnrolled ? (
      <StateMessage title={PLAYER.notEnrolledTitle} text={PLAYER.notEnrolledText} action={<LinkButton href={courseHref} label={PLAYER.backToCourse} />} />
    ) : (
      <ErrorState message={content.message} onRetry={() => setContentKey((k) => k + 1)} />
    );
  } else {
    const data = content.data;
    main = (
      <article className={styles.itemView}>
        <header className={styles.itemHeader}>
          <KindChip kind={data.kind} durationMin={data.kind === 'lesson' ? data.item.durationMin : 0} />
          <h2 ref={headingRef} tabIndex={-1} className={styles.itemHeading}>
            {data.item.title}
          </h2>
        </header>
        {data.kind === 'lesson' ? (
          <LessonBody
            key={data.item.id}
            data={data}
            done={completed.has(data.item.id)}
            preview={preview}
            marking={marking}
            onMark={() => markComplete(data.item.id)}
          />
        ) : (
          <QuizSlot
            key={data.item.id}
            courseId={courseId}
            quiz={data as LearnQuizResponse}
            preview={preview}
            onProgress={applyProgress}
            onPassed={() => setPassed((old) => new Set(old).add(data.item.id))}
          />
        )}
      </article>
    );
  }

  const last = items[items.length - 1]!;
  const nav: NavInfo = finished
    ? { prev: { label: PLAYER.previous, title: last.title, onClick: () => select(last.id) }, next: null }
    : {
        prev: prev ? { label: PLAYER.previous, title: prev.title, onClick: () => select(prev.id) } : null,
        next: next
          ? { label: PLAYER.nextItem(next.kind), title: next.title, onClick: () => select(next.id) }
          : { label: PLAYER.finish, title: PLAYER.finishCardTitle, onClick: showFinish },
      };

  return frame(
    <>
      {preview && <p className={styles.note}>{PLAYER.previewNote}</p>}
      <PlayerShell
        design={design}
        sidebar={{
          courseTitle: course.title,
          outline,
          currentId: finished ? '' : currentId,
          completed,
          passed,
          progressPct: progress ? progress.pct : null,
          open: sidebarOpen,
          onToggle: () => setSidebarOpen((o) => !o),
          hrefFor: itemHref,
          onSelect: select,
          footer: completeBlock,
        }}
        bar={{
          courseTitle: course.title,
          position: !finished && current ? current.index + 1 : null,
          total: items.length,
          pct: progress ? Math.round(progress.pct) : null,
        }}
        main={main}
        after={
          actionError && (
            <p className={styles.actionError} role="alert">
              {actionError}
            </p>
          )
        }
        nav={nav}
      />
    </>,
  );
};

const LessonBody: FC<{ data: LearnLessonResponse; done: boolean; preview: boolean; marking: boolean; onMark: () => void }> = ({ data, done, preview, marking, onMark }) => (
  <>
    <VideoPlayer video={data.item.video} title={data.item.title} />
    {data.item.body && <RichHtml html={data.item.body} className={styles.body} />}
    {!preview && (
      <div className={styles.markRow}>
        {done ? (
          <DoneChip label={PLAYER.lessonDone} status />
        ) : (
          <Button onClick={onMark} disabled={marking} aria-busy={marking}>
            <CheckIcon size={16} />
            {marking ? PLAYER.marking : PLAYER.markComplete}
          </Button>
        )}
      </div>
    )}
  </>
);

/** Editor preview without a course: static sample text, no request. */
const EditorSample: FC<{ design: PlayerDesign; sidebarOpen: boolean; onToggle: () => void }> = ({ design, sidebarOpen, onToggle }) => {
  const outline = useMemo(sampleOutline, []);
  const first = outline[0]!.items[0]!.id;
  const second = outline[0]!.items[1]!;
  const done = useMemo(() => new Set([first]), [first]);
  const total = outline.reduce((n, t) => n + t.items.length, 0);
  return (
    <>
      <p className={styles.note}>{PLAYER.editorNote}</p>
      <PlayerShell
        design={design}
        sidebar={{
          courseTitle: PLAYER_SAMPLE.courseTitle,
          outline,
          currentId: first,
          completed: done,
          passed: new Set(),
          progressPct: PLAYER_SAMPLE.progressPct,
          open: sidebarOpen,
          onToggle,
          hrefFor: () => '#',
          onSelect: () => {},
        }}
        bar={{ courseTitle: PLAYER_SAMPLE.courseTitle, position: 1, total, pct: PLAYER_SAMPLE.progressPct }}
        main={
          <article className={styles.itemView}>
            <header className={styles.itemHeader}>
              <KindChip kind="lesson" durationMin={8} />
              <h2 className={styles.itemHeading}>{PLAYER_SAMPLE.lessonTitle}</h2>
            </header>
            <div className={styles.videoSample} aria-hidden="true">
              <span className={styles.videoSamplePlay}>
                <PlayIcon size={40} />
              </span>
            </div>
            <div className={styles.body}>
              <p>{PLAYER_SAMPLE.lessonText}</p>
            </div>
            <div className={styles.markRow}>
              <DoneChip label={PLAYER.lessonDone} />
            </div>
          </article>
        }
        nav={{ prev: null, next: { label: PLAYER.nextItem(second.kind), title: second.title, onClick: () => {} } }}
      />
    </>
  );
};

export default defineWidget(Player, PLAYER_PROPS);
