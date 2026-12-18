import { extensions } from '@wix/custom-extensions'

import lmsCoursesCollection from './lms_courses';

import lmsLessonsCollection from './lms_lessons';

import lmsQuizzesCollection from './lms_quizzes';

import lmsEnrollmentsCollection from './lms_enrollments';

import lmsAttemptsCollection from './lms_attempts';

import lmsSettingsCollection from './lms_settings';

export default extensions.dataCollections({
  id: '6ae9ff14-88b4-432a-a749-0759505354a4',
  name: 'Data Collections',
  collections: [
    lmsCoursesCollection,
    lmsLessonsCollection,
    lmsQuizzesCollection,
    lmsEnrollmentsCollection,
    lmsAttemptsCollection,
    lmsSettingsCollection
  ],
});
