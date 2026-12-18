/**
 * LMS dashboard page (chunk 007, LMS-ADR-01/02): the only admin surface. One page with a tab bar;
 * the view lives in the URL (`?view=&id=`), so a reload keeps it. Editor views (`course`, `lesson`,
 * `quiz`, `attempt`) open by URL with an `id`.
 */
import { useMemo, useState, type FC } from 'react';
import { Page, WixDesignSystemProvider } from '@wix/design-system';
import '@wix/design-system/styles.global.css';
import '../../../../styles/wix-app-ui/tokens.css';
import '../../../../styles/wix-app-ui/base.css';
import '../../../../styles/wix-app-ui/components.css';
import './lms.css';
import { APP_NAME } from '../../../../lib/app-info.ts';
import { ConfirmModal } from './components/ConfirmModal.tsx';
import { PlanBadge } from './components/ProBadge.tsx';
import { IconBack, TabIcon } from './components/ui.tsx';
import { PARENT_TAB, TAB_VIEWS, isEditorView, useUrlState, type EditorView, type TabView } from './hooks/useUrlState.ts';
import { PlanProvider, createPlanAccess, useSitePlan } from './hooks/useSitePlan.tsx';
import { UnsavedProvider, useUnsavedGuard } from './hooks/useUnsavedGuard.ts';
import { CourseEditor } from './views/CourseEditor.tsx';
import { CoursesView } from './views/CoursesView.tsx';
import { LessonEditor } from './views/LessonEditor.tsx';
import { QuizEditor } from './views/QuizEditor.tsx';
import { StudentsView } from './views/StudentsView.tsx';
import { StudentDetail } from './views/StudentDetail.tsx';
import { AttemptsView } from './views/AttemptsView.tsx';
import { AttemptDetail } from './views/AttemptDetail.tsx';
import { OverviewView } from './views/OverviewView.tsx';
import { DataRightsPanel } from './components/DataRightsPanel.tsx';
import { SettingsView } from './views/SettingsView.tsx';
import { PlansView } from './views/PlansView.tsx';

const TAB_LABELS: Record<TabView, string> = {
  overview: 'Overview',
  courses: 'Courses',
  students: 'Students',
  attempts: 'Quiz attempts',
  settings: 'Settings',
  plans: 'Plans',
};

/** The shell's Back button. The lesson and quiz editors have their own "Back to curriculum" instead. */
const BACK_LABELS: Partial<Record<EditorView, string>> = {
  course: 'Back to courses',
  attempt: 'Back to quiz attempts',
  student: 'Back to students',
};

const LmsPage: FC = () => {
  const url = useUrlState();
  const guard = useUnsavedGuard();
  const sitePlan = useSitePlan();
  const { plan, expectUpgrade } = sitePlan;
  const access = useMemo(() => createPlanAccess(plan, expectUpgrade), [plan, expectUpgrade]);
  const currentTab: TabView = isEditorView(url.view) ? PARENT_TAB[url.view] : url.view;
  const backLabel = isEditorView(url.view) ? BACK_LABELS[url.view] : undefined;
  const [pendingCount, setPendingCount] = useState(0);
  const toCurriculum = (courseId: string) => url.go({ view: 'course', id: courseId, tab: 'curriculum' });

  const open = (view: TabView) => {
    if (view === url.view) return;
    guard.leave(() => url.go({ view, id: '' }));
  };

  return (
    <WixDesignSystemProvider>
      <PlanProvider value={access}>
        <UnsavedProvider value={guard}>
          <Page height="100vh">
            <Page.Header
              title={
                <span className="lms-brand">
                  {APP_NAME}
                  <PlanBadge tier={access.tier} />
                </span>
              }
              subtitle="Build courses with lessons and quizzes, and follow how your students learn"
            />
            <Page.Content>
              <div className="wx-app lms-app">
                <nav className="wx-tabs wx-tabs--v2" role="tablist" aria-label="LMS sections">
                  {TAB_VIEWS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="tab"
                      id={'lms-tab-' + t}
                      aria-selected={currentTab === t}
                      aria-controls="lms-tabpanel"
                      className="wx-tab"
                      onClick={() => open(t)}
                    >
                      <TabIcon tab={t} />
                      {TAB_LABELS[t]}
                      {t === 'attempts' && pendingCount > 0 && <span className="wx-count">{pendingCount}</span>}
                    </button>
                  ))}
                </nav>

                <div className="lms-main wx-v2" role="tabpanel" id="lms-tabpanel" aria-labelledby={'lms-tab-' + currentTab}>
                  {backLabel && (
                    <button
                      type="button"
                      className="wx-btn wx-btn--ghost wx-btn--sm lms-back"
                      onClick={() => guard.leave(() => url.go({ view: currentTab, id: '' }))}
                    >
                      <IconBack />
                      {backLabel}
                    </button>
                  )}
                  {url.view === 'overview' ? (
                    <OverviewView onNavigate={(view) => url.go({ view, id: '' })} />
                  ) : url.view === 'settings' ? (
                    <SettingsView dataRights={<DataRightsPanel />} />
                  ) : url.view === 'plans' ? (
                    <PlansView onRefresh={() => void sitePlan.sync()} checking={sitePlan.checking} />
                  ) : url.view === 'courses' ? (
                    <CoursesView onOpen={(id) => url.go({ view: 'course', id })} />
                  ) : url.view === 'course' ? (
                    <CourseEditor key={url.id} id={url.id} initialTab={url.tab} />
                  ) : url.view === 'lesson' ? (
                    <LessonEditor key={url.id} id={url.id} onBack={toCurriculum} />
                  ) : url.view === 'quiz' ? (
                    <QuizEditor key={url.id} id={url.id} onBack={toCurriculum} />
                  ) : url.view === 'students' ? (
                    <StudentsView onOpen={(id) => url.go({ view: 'student', id })} />
                  ) : url.view === 'student' ? (
                    <StudentDetail
                      key={url.id}
                      id={url.id}
                      onBack={() => url.go({ view: 'students', id: '' })}
                      onOpenAttempt={(id) => url.go({ view: 'attempt', id })}
                    />
                  ) : url.view === 'attempts' ? (
                    <AttemptsView onOpen={(id) => url.go({ view: 'attempt', id })} onPendingCount={setPendingCount} />
                  ) : url.view === 'attempt' ? (
                    <AttemptDetail key={url.id} id={url.id} />
                  ) : (
                    null
                  )}
                </div>
              </div>
            </Page.Content>
          </Page>
          <ConfirmModal
            open={guard.pending}
            title="Leave without saving?"
            description="Your changes on this screen will be lost"
            confirmLabel="Leave"
            onCancel={guard.cancelLeave}
            onConfirm={guard.confirmLeave}
          />
        </UnsavedProvider>
      </PlanProvider>
    </WixDesignSystemProvider>
  );
};

export default LmsPage;
