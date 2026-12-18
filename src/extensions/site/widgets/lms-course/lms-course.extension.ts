import { extensions } from '@wix/custom-extensions'

export default extensions.customElement({
  id: '81f5cb8f-8e06-4a57-881b-35853982b222',
  name: "LMS Course",
  width: {
    defaultWidth: 980,
    allowStretch: true
  },
  height: {
    defaultHeight: 1100
  },
  installation: {
    autoAdd: false
  },
  presets: [
    {
      id: '835e2cd6-df31-47cd-9787-eda9ea14d3ce',
      name: "LMS Course",
      thumbnailUrl: '{{BASE_URL}}/lms-course-thumbnail.png',
    },
  ],
  tagName: 'lms-course',
  element: './extensions/site/widgets/lms-course/lms-course.tsx',
  settings: './extensions/site/widgets/lms-course/lms-course.panel.tsx',
});
