import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BODY_LIMITS,
  ROUTE_SCHEMAS,
  bodyLimit,
  checkPricing,
  cleanAnswer,
  parseAttemptGrade,
  parseAttemptsQuery,
  parseCatalogQuery,
  parseCertificateQuery,
  parseCourseCreate,
  parseCourseListQuery,
  parseCoursePublish,
  parseCourseUpdate,
  parseDataRights,
  parseEnroll,
  parseIdQuery,
  parseItemQuery,
  parseJsonBody,
  parseLearnQuery,
  parseLessonCreate,
  parseLessonUpdate,
  parseProgress,
  parseQuizCreate,
  parseQuizStart,
  parseQuizSubmit,
  parseQuizUpdate,
  parseSettingsPut,
  parseSiteCourseQuery,
  parseStudentsExportQuery,
  parseStudentsQuery,
  type Valid,
} from '../src/lib/validation.ts';

function ok<T>(r: Valid<T>): T {
  if (!r.ok) assert.fail(`expected ok, got ${JSON.stringify(r.error)}`);
  return r.value;
}

function bad<T>(r: Valid<T>, field?: string, code?: string) {
  assert.equal(r.ok, false, `expected error, got ${JSON.stringify(r)}`);
  if (!r.ok) {
    if (field !== undefined) assert.equal(r.error.field, field);
    if (code !== undefined) assert.equal(r.error.code, code);
    assert.ok(r.error.message.length > 0);
    assert.ok(!r.error.message.endsWith('.'), 'no trailing full stop');
  }
}

// ---------- coverage of architecture §5 ----------

test('ROUTE_SCHEMAS covers every endpoint of architecture §5', () => {
  const expected = [
    'GET /plan', 'POST /plan', 'GET /overview',
    'GET /courses', 'POST /courses', 'PUT /courses', 'DELETE /courses',
    'POST /course-publish', 'POST /course-duplicate',
    'GET /lessons', 'POST /lessons', 'PUT /lessons', 'DELETE /lessons',
    'GET /quizzes', 'POST /quizzes', 'PUT /quizzes', 'DELETE /quizzes',
    'GET /students', 'DELETE /students', 'GET /students-export',
    'GET /attempts', 'POST /attempt-grade',
    'GET /settings', 'PUT /settings', 'POST /data-rights', 'GET /site-usage',
    'GET /site/catalog', 'GET /site/course', 'POST /site/enroll', 'GET /site/learn',
    'POST /site/progress', 'POST /site/complete', 'POST /site/quiz-start', 'POST /site/quiz-submit',
    'GET /site/my-courses', 'GET /site/certificate', 'POST /site/ping', 'POST /site/checkout',
    'POST /site/checkout-confirm',
  ];
  assert.deepEqual(Object.keys(ROUTE_SCHEMAS).sort(), expected.sort());
});

// ---------- body size (SEC-07) ----------

test('body limits: 64 KB quiz submit, 512 KB dashboard saves, 8 KB otherwise', () => {
  assert.equal(bodyLimit('/site/quiz-submit', 'POST'), 64 * 1024);
  assert.equal(bodyLimit('/courses', 'PUT'), 512 * 1024);
  assert.equal(bodyLimit('/quizzes', 'POST'), 512 * 1024);
  assert.equal(bodyLimit('/settings', 'put'), 512 * 1024);
  assert.equal(bodyLimit('/site/enroll', 'POST'), 8 * 1024);
  assert.equal(bodyLimit('/course-publish', 'POST'), 8 * 1024);
  assert.equal(bodyLimit('/data-rights', 'POST'), BODY_LIMITS.default);
});

test('parseJsonBody: size, JSON, object only', () => {
  assert.deepEqual(ok(parseJsonBody('{"a":1}', 100)), { a: 1 });
  assert.deepEqual(ok(parseJsonBody('', 100)), {});
  bad(parseJsonBody('x'.repeat(101), 100), '', 'too_large');
  bad(parseJsonBody(`"${'é'.repeat(60)}"`, 100), '', 'too_large'); // bytes, not chars
  bad(parseJsonBody('{bad', 100), '', 'bad_json');
  bad(parseJsonBody('[1,2]', 100), '', 'bad_json');
  bad(parseJsonBody('null', 100), '', 'bad_json');
});

// ---------- courses ----------

test('course create: title required, unknown fields dropped, texts sanitized', () => {
  const v = ok(parseCourseCreate({
    course: {
      title: ' Intro <script>alert(1)</script>JS ',
      summary: 'Learn <b>fast</b>',
      level: 'beginner',
      tags: ['js', 'js', 'web'],
      _id: 'hack', stats: { students: 999 }, rev: 5, status: 'published', memberId: 'x',
    },
    instanceId: 'x',
  }));
  assert.deepEqual(v, { course: { title: 'Intro JS', summary: 'Learn fast', level: 'beginner', tags: ['js', 'web'] } });
  bad(parseCourseCreate({ course: {} }), 'course.title', 'required');
  bad(parseCourseCreate({ course: { title: '<b></b>' } }), 'course.title', 'required');
  bad(parseCourseCreate({ course: { title: 'x'.repeat(121) } }), 'course.title', 'invalid');
  bad(parseCourseCreate({}), 'course');
  bad(parseCourseCreate(null), '', 'bad_json');
});

test('course fields: slug, enums, lists, urls, rich text, video', () => {
  const base = { title: 'T' };
  assert.equal(ok(parseCourseCreate({ course: { ...base, slug: ' Intro-JS ' } })).course.slug, 'intro-js');
  bad(parseCourseCreate({ course: { ...base, slug: 'bad slug!' } }), 'course.slug');
  bad(parseCourseCreate({ course: { ...base, slug: 'a'.repeat(81) } }), 'course.slug');
  bad(parseCourseCreate({ course: { ...base, level: 'master' } }), 'course.level');
  bad(parseCourseCreate({ course: { ...base, summary: 'x'.repeat(301) } }), 'course.summary');
  bad(parseCourseCreate({ course: { ...base, category: 'x'.repeat(61) } }), 'course.category');
  bad(parseCourseCreate({ course: { ...base, tags: Array.from({ length: 11 }, (_, i) => `t${i}`) } }), 'course.tags');
  bad(parseCourseCreate({ course: { ...base, tags: ['x'.repeat(31)] } }), 'course.tags');
  bad(parseCourseCreate({ course: { ...base, learn: Array.from({ length: 21 }, (_, i) => `l${i}`) } }), 'course.learn');
  assert.deepEqual(ok(parseCourseCreate({ course: { ...base, requirements: 'a\nb\n\nc' } })).course.requirements, ['a', 'b', 'c']);
  bad(parseCourseCreate({ course: { ...base, imageUrl: 'javascript:alert(1)' } }), 'course.imageUrl');
  assert.equal(ok(parseCourseCreate({ course: { ...base, imageUrl: '' } })).course.imageUrl, '');
  const html = ok(parseCourseCreate({ course: { ...base, description: '<p onclick="x">Hi<script>bad()</script></p>' } })).course.description;
  assert.equal(html, '<p>Hi</p>');
  bad(parseCourseCreate({ course: { ...base, description: '<p>' + 'x'.repeat(110 * 1024) + '</p>' } }), 'course.description', 'too_large');
  assert.deepEqual(ok(parseCourseCreate({ course: { ...base, introVideo: 'https://youtu.be/dQw4w9WgXcQ' } })).course.introVideo, { provider: 'youtube', id: 'dQw4w9WgXcQ' });
  assert.equal(ok(parseCourseCreate({ course: { ...base, introVideo: null } })).course.introVideo, null);
  bad(parseCourseCreate({ course: { ...base, introVideo: 'http://youtu.be/dQw4w9WgXcQ' } }), 'course.introVideo');
  bad(parseCourseCreate({ course: { ...base, introVideo: { provider: 'url', url: 'javascript:x' } } }), 'course.introVideo');
});

test('course pricing and settings ranges', () => {
  const v = ok(parseCourseCreate({ course: { title: 'T', priceType: 'paid', price: '49.5', salePrice: null } })).course;
  assert.equal(v.price, 49.5);
  assert.equal(v.salePrice, null);
  bad(parseCourseCreate({ course: { title: 'T', priceType: 'gift' } }), 'course.priceType');
  bad(parseCourseCreate({ course: { title: 'T', price: -1 } }), 'course.price');
  bad(parseCourseCreate({ course: { title: 'T', price: 'abc' } }), 'course.price');
  const s = ok(parseCourseCreate({ course: { title: 'T', settings: { completionMode: 'flexible', maxStudents: 10, durationOverrideMin: null, drip: { x: 1 }, foo: 1 } } })).course.settings;
  assert.deepEqual(s, { completionMode: 'flexible', maxStudents: 10, durationOverrideMin: null });
  bad(parseCourseCreate({ course: { title: 'T', settings: { maxStudents: -1 } } }), 'course.settings.maxStudents');
  bad(parseCourseCreate({ course: { title: 'T', settings: { maxStudents: 1.5 } } }), 'course.settings.maxStudents');
  bad(parseCourseCreate({ course: { title: 'T', settings: { autoComplete: 'yes' } } }), 'course.settings.autoComplete');
  bad(parseCourseCreate({ course: { title: 'T', settings: { completionMode: 'loose' } } }), 'course.settings.completionMode');

  assert.equal(checkPricing('free', 0, null).ok, true);
  assert.equal(checkPricing('paid', 50, 40).ok, true);
  assert.equal(checkPricing('paid', 50, null).ok, true);
  bad(checkPricing('paid', 0, null), 'course.price');
  bad(checkPricing('paid', 50, 50), 'course.salePrice');
  bad(checkPricing('paid', 50, 60), 'course.salePrice');
  bad(checkPricing('paid', 50, 0), 'course.salePrice');
});

test('course update: id, rev, partial patch; curriculum shape', () => {
  const v = ok(parseCourseUpdate({
    id: 'c1', rev: 3,
    course: {
      curriculum: {
        topics: [{ id: 't1', title: 'Basics', summary: 'S', extra: 1, items: [{ id: 'l1', kind: 'lesson', title: 'L1', durationMin: 5, hack: 1 }, { id: 'q1', kind: 'quiz', title: 'Q', required: true }] }],
        other: 1,
      },
    },
  }));
  assert.deepEqual(v, {
    id: 'c1', rev: 3,
    course: { curriculum: { topics: [{ id: 't1', title: 'Basics', summary: 'S', items: [{ id: 'l1', kind: 'lesson', title: 'L1', durationMin: 5 }, { id: 'q1', kind: 'quiz', title: 'Q', durationMin: 0, required: true }] }] } },
  });
  bad(parseCourseUpdate({ id: 'c1', course: {} }), 'rev');
  bad(parseCourseUpdate({ id: 'bad id', rev: 1, course: {} }), 'id');
  bad(parseCourseUpdate({ id: 'c1', rev: 1, course: { title: '' } }), 'course.title', 'required');
  bad(parseCourseUpdate({ id: 'c1', rev: 1, course: { curriculum: { topics: 'x' } } }), 'course.curriculum.topics');
  bad(parseCourseUpdate({ id: 'c1', rev: 1, course: { curriculum: { topics: [{ id: 't1', title: 'T', items: [{ id: 'x', kind: 'video', title: 'X' }] }] } } }), 'course.curriculum.topics[0].items[0].kind');
  const many = Array.from({ length: 51 }, (_, i) => ({ id: `t${i}`, title: 'T', items: [] }));
  bad(parseCourseUpdate({ id: 'c1', rev: 1, course: { curriculum: { topics: many } } }), 'course.curriculum.topics');
  const items = Array.from({ length: 301 }, (_, i) => ({ id: `i${i}`, kind: 'lesson', title: 'I' }));
  bad(parseCourseUpdate({ id: 'c1', rev: 1, course: { curriculum: { topics: [{ id: 't', title: 'T', items }] } } }), 'course.curriculum.topics');
});

test('course list query, publish, delete', () => {
  assert.deepEqual(ok(parseCourseListQuery(new URLSearchParams('q=js&status=draft&offset=10&limit=20'))), { id: undefined, q: 'js', status: 'draft', offset: 10, limit: 20 });
  assert.deepEqual(ok(parseCourseListQuery({ status: 'weird', limit: '9999', offset: '-1' })), { id: undefined, q: undefined, status: undefined, offset: 0, limit: 50 });
  assert.deepEqual(ok(parseCoursePublish({ id: 'c1', publish: true, extra: 1 })), { id: 'c1', publish: true });
  bad(parseCoursePublish({ id: 'c1', publish: 'yes' }), 'publish');
  assert.deepEqual(ok(parseIdQuery(new URLSearchParams('id=abc'))), { id: 'abc' });
  bad(parseIdQuery(new URLSearchParams('')), 'id', 'required');
  bad(parseIdQuery({ id: '../x' }), 'id', 'invalid');
});

// ---------- lessons ----------

test('lessons: create/update/query', () => {
  const v = ok(parseLessonCreate({ courseId: 'c1', topicId: 't1', lesson: { title: 'L', body: '<p>ok</p><img src="http://x">', durationMin: '15', preview: false, courseId: 'other' } }));
  assert.deepEqual(v, { courseId: 'c1', topicId: 't1', lesson: { title: 'L', body: '<p>ok</p>', durationMin: 15, preview: false } });
  bad(parseLessonCreate({ courseId: 'c1', topicId: 't1', lesson: {} }), 'lesson.title', 'required');
  bad(parseLessonCreate({ courseId: 'c1', lesson: { title: 'L' } }), 'topicId', 'required');
  bad(parseLessonUpdate({ id: 'l1', lesson: { durationMin: 1441 } }), 'lesson.durationMin');
  bad(parseLessonUpdate({ id: 'l1', lesson: { body: '<p>' + 'x'.repeat(101 * 1024) } }), 'lesson.body', 'too_large');
  assert.deepEqual(ok(parseLessonUpdate({ id: 'l1', lesson: { video: 'https://vimeo.com/123456' } })).lesson, { video: { provider: 'vimeo', id: '123456' } });
  assert.deepEqual(ok(parseItemQuery({ id: 'l1' })), { id: 'l1' });
  assert.deepEqual(ok(parseItemQuery({ courseId: 'c1' })), { courseId: 'c1' });
  bad(parseItemQuery({}), 'courseId', 'required');
});

// ---------- quizzes ----------

test('quizzes: settings ranges (QZ-03)', () => {
  const s = ok(parseQuizUpdate({ id: 'q1', quiz: { settings: { timeLimitMin: 600, attemptsAllowed: 0, passPct: 80, order: 'random', poolSize: 5, showAnswers: false, requiredToPass: true, x: 1 } } })).quiz.settings;
  assert.deepEqual(s, { timeLimitMin: 600, attemptsAllowed: 0, passPct: 80, order: 'random', poolSize: 5, showAnswers: false, requiredToPass: true });
  bad(parseQuizUpdate({ id: 'q1', quiz: { settings: { timeLimitMin: 601 } } }), 'quiz.settings.timeLimitMin');
  bad(parseQuizUpdate({ id: 'q1', quiz: { settings: { attemptsAllowed: 21 } } }), 'quiz.settings.attemptsAllowed');
  bad(parseQuizUpdate({ id: 'q1', quiz: { settings: { passPct: 101 } } }), 'quiz.settings.passPct');
  bad(parseQuizUpdate({ id: 'q1', quiz: { settings: { order: 'shuffle' } } }), 'quiz.settings.order');
  bad(parseQuizUpdate({ id: 'q1', quiz: { summary: 'x'.repeat(501) } }), 'quiz.summary');
});

test('quizzes: question shapes, unknown keys dropped, limits', () => {
  const v = ok(parseQuizCreate({
    courseId: 'c1', topicId: 't1',
    quiz: {
      title: 'Quiz',
      questions: [
        { id: 'q1', type: 'single', text: 'Pick <i>one</i>', points: 2, options: [{ id: 'o1', text: 'A', correct: true, x: 1 }, { text: 'B', correct: 'yes' }], hack: 1 },
        { type: 'fill_blank', text: 'Fill', blanks: { template: 'The {blank} is blue', answers: [['sky', '', 'Sky']] } },
        { type: 'open_ended', text: 'Explain', maxChars: 300, explanation: 'Because' },
      ],
    },
  }));
  assert.deepEqual(v.quiz.questions, [
    { id: 'q1', type: 'single', text: 'Pick one', points: 2, options: [{ id: 'o1', text: 'A', correct: true }, { id: '', text: 'B', correct: false }] },
    { id: '', type: 'fill_blank', text: 'Fill', points: 1, blanks: { template: 'The {blank} is blue', answers: [['sky', 'Sky']] } },
    { id: '', type: 'open_ended', text: 'Explain', points: 1, explanation: 'Because', maxChars: 300 },
  ]);
  const q = (extra: object) => ({ id: 'q1', quiz: { questions: [{ type: 'single', text: 'T', ...extra }] } });
  bad(parseQuizUpdate({ id: 'q1', quiz: { questions: [{ type: 'essay', text: 'T' }] } }), 'quiz.questions[0].type');
  bad(parseQuizUpdate(q({ text: 'x'.repeat(1001) })), 'quiz.questions[0].text');
  bad(parseQuizUpdate(q({ explanation: 'x'.repeat(1001) })), 'quiz.questions[0].explanation');
  bad(parseQuizUpdate(q({ options: Array.from({ length: 11 }, () => ({ text: 'o' })) })), 'quiz.questions[0].options');
  bad(parseQuizUpdate(q({ points: 'many' })), 'quiz.questions[0].points');
  bad(parseQuizUpdate({ id: 'q1', quiz: { questions: [{ type: 'open_ended', text: 'T', maxChars: 5001 }] } }), 'quiz.questions[0].maxChars');
  bad(parseQuizUpdate({ id: 'q1', quiz: { questions: [{ type: 'fill_blank', text: 'T', blanks: { template: 'x', answers: [['a', 'b', 'c', 'd', 'e', 'f']] } }] } }), 'quiz.questions[0].blanks.answers[0]');
  bad(parseQuizUpdate({ id: 'q1', quiz: { questions: Array.from({ length: 101 }, () => ({ type: 'single', text: 'T' })) } }), 'quiz.questions');
  // 100 questions are fine.
  assert.equal(ok(parseQuizUpdate({ id: 'q1', quiz: { questions: Array.from({ length: 100 }, () => ({ type: 'true_false', text: 'T' })) } })).quiz.questions?.length, 100);
});

// ---------- students, attempts, grading ----------

test('students and attempts queries: filters lenient, paging capped at 50', () => {
  assert.deepEqual(ok(parseStudentsQuery(new URLSearchParams('courseId=c1&status=completed&q=ana&limit=500'))), { id: undefined, courseId: 'c1', status: 'completed', q: 'ana', offset: 0, limit: 50 });
  assert.deepEqual(ok(parseStudentsQuery({ courseId: '<x>', status: 'gone' })), { id: undefined, courseId: undefined, status: undefined, q: undefined, offset: 0, limit: 50 });
  assert.deepEqual(ok(parseStudentsExportQuery({ status: 'active', offset: '5' })), { courseId: undefined, status: 'active', q: undefined });
  assert.deepEqual(ok(parseAttemptsQuery({ quizId: 'q1', result: 'timed_out' })), { id: undefined, courseId: undefined, quizId: 'q1', result: 'timed_out', offset: 0, limit: 50 });
  assert.equal(ok(parseAttemptsQuery({ result: 'nope' })).result, undefined);
});

test('attempt grade', () => {
  assert.deepEqual(ok(parseAttemptGrade({ attemptId: 'a1', marks: { q1: { earned: 2, feedback: 'Good <b>work</b>', x: 1 }, q2: { earned: 0 } } })), {
    attemptId: 'a1', marks: { q1: { earned: 2, feedback: 'Good work' }, q2: { earned: 0 } },
  });
  bad(parseAttemptGrade({ attemptId: 'a1', marks: { q1: { earned: -1 } } }), 'marks.q1.earned');
  // '' is kept so the server can clear feedback saved earlier
  assert.deepEqual(ok(parseAttemptGrade({ attemptId: 'a1', marks: { q1: { earned: 1, feedback: '' } } })).marks.q1, { earned: 1, feedback: '' });
  bad(parseAttemptGrade({ attemptId: 'a1', marks: { 'bad id': { earned: 1 } } }), 'marks.bad id');
  bad(parseAttemptGrade({ attemptId: 'a1', marks: { q1: { earned: 1, feedback: 'x'.repeat(1001) } } }), 'marks.q1.feedback');
  bad(parseAttemptGrade({ attemptId: 'a1' }), 'marks');
  bad(parseAttemptGrade({ marks: {} }), 'attemptId', 'required');
});

// ---------- settings, data rights ----------

test('settings put: partial, page urls same-site, accent, logo', () => {
  const v = ok(parseSettingsPut({
    defaultCompletionMode: 'flexible',
    defaultQuizSettings: { passPct: 70 },
    certificate: { signatureName: 'Jane', accent: '#ABC', logoUrl: 'https://static.wixstatic.com/media/l.png', other: 1 },
    pageUrls: { course: '/our-course', learn: '', bogus: '/x' },
    plan: 'pro',
  }));
  assert.deepEqual(v, {
    defaultCompletionMode: 'flexible',
    defaultQuizSettings: { passPct: 70 },
    certificate: { signatureName: 'Jane', accent: '#aabbcc', logoUrl: 'https://static.wixstatic.com/media/l.png' },
    pageUrls: { course: '/our-course', learn: '' },
  });
  bad(parseSettingsPut({ pageUrls: { course: '//evil.com' } }), 'pageUrls.course');
  bad(parseSettingsPut({ pageUrls: { course: 'javascript:alert(1)' } }), 'pageUrls.course');
  bad(parseSettingsPut({ certificate: { accent: 'red' } }), 'certificate.accent');
  bad(parseSettingsPut({ certificate: { logoUrl: 'http://x.com/a.png' } }), 'certificate.logoUrl');
  bad(parseSettingsPut({ certificate: { signatureTitle: 'x'.repeat(61) } }), 'certificate.signatureTitle');
  bad(parseSettingsPut({ defaultQuizSettings: { attemptsAllowed: 50 } }), 'defaultQuizSettings.attemptsAllowed');
  assert.deepEqual(ok(parseSettingsPut({})), {});
});

test('data rights', () => {
  assert.deepEqual(ok(parseDataRights({ action: 'export', memberId: 'a1b2c3d4-0000-1111-2222-333344445555' })), { action: 'export', memberId: 'a1b2c3d4-0000-1111-2222-333344445555' });
  bad(parseDataRights({ action: 'wipe', memberId: 'm1' }), 'action');
  bad(parseDataRights({ action: 'delete' }), 'memberId', 'required');
});

// ---------- site ----------

test('site queries: catalog, course, learn, certificate', () => {
  assert.deepEqual(ok(parseCatalogQuery(new URLSearchParams('q=js&category=Web&level=expert&sort=title&offset=12&limit=999'))), { q: 'js', category: 'Web', level: 'expert', sort: 'title', offset: 12, limit: 12 });
  assert.deepEqual(ok(parseCatalogQuery({})), { q: undefined, category: undefined, level: undefined, sort: 'newest', offset: 0, limit: 12 });
  assert.deepEqual(ok(parseSiteCourseQuery({ slug: 'Intro-JS' })), { slug: 'intro-js' });
  bad(parseSiteCourseQuery({ slug: '../x' }), 'slug');
  bad(parseSiteCourseQuery({}), 'slug', 'required');
  assert.deepEqual(ok(parseLearnQuery({ courseId: 'c1', itemId: 'l1' })), { courseId: 'c1', itemId: 'l1' });
  bad(parseLearnQuery({ courseId: 'c1' }), 'itemId', 'required');
  assert.deepEqual(ok(parseCertificateQuery({ code: ' abcd-efgh-jkmn ' })), { code: 'ABCDEFGHJKMN' });
  bad(parseCertificateQuery({ code: 'ABCDEFGHIJKL' }), 'code'); // I is not in the alphabet
  bad(parseCertificateQuery({}), 'code', 'required');
});

test('site bodies: enroll, progress, quiz start never read identity', () => {
  assert.deepEqual(ok(parseEnroll({ courseId: 'c1', memberId: 'someone', price: 0 })), { courseId: 'c1' });
  bad(parseEnroll({}), 'courseId', 'required');
  assert.deepEqual(ok(parseProgress({ courseId: 'c1', lessonId: 'l1', progressPct: 100 })), { courseId: 'c1', lessonId: 'l1' });
  assert.deepEqual(ok(parseQuizStart({ courseId: 'c1', quizId: 'q1', memberId: 'x' })), { courseId: 'c1', quizId: 'q1' });
  bad(parseQuizStart({ courseId: 'c1' }), 'quizId', 'required');
});

test('quiz submit: answers cleaned, bad shapes dropped (never an error), score ignored', () => {
  const v = ok(parseQuizSubmit({
    attemptId: 'a1', score: 100, pct: 100,
    answers: {
      q1: { optionId: 'o1' },
      q2: { optionIds: ['o1', 'o1', 'o2', 5, '<x>'] },
      q3: { blanks: ['  Sky ', 'x'.repeat(200)] },
      q4: { text: 'Hello<script>x</script>' },
      q5: 'junk',
      q6: { optionId: 'bad id' },
      'bad key': { optionId: 'o1' },
    },
  }));
  assert.deepEqual(v, {
    attemptId: 'a1',
    answers: {
      q1: { optionId: 'o1' },
      q2: { optionIds: ['o1', 'o2'] },
      q3: { blanks: ['Sky', 'x'.repeat(100)] },
      q4: { text: 'Hello' },
    },
  });
  assert.deepEqual(ok(parseQuizSubmit({ attemptId: 'a1' })).answers, {});
  bad(parseQuizSubmit({ answers: {} }), 'attemptId', 'required');
  const tooMany: Record<string, unknown> = {};
  for (let i = 0; i < 101; i++) tooMany[`q${i}`] = { optionId: 'o' };
  bad(parseQuizSubmit({ attemptId: 'a1', answers: tooMany }), 'answers');
  assert.deepEqual(cleanAnswer({ text: 'x'.repeat(6000) }), { text: 'x'.repeat(5000) });
  assert.equal(cleanAnswer(null), null);
  assert.equal(cleanAnswer({ optionIds: 'o1' }), null);
});
