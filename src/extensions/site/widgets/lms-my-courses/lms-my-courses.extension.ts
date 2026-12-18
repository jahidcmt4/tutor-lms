import { extensions } from '@wix/custom-extensions'

export default extensions.customElement({
  id: 'd9446412-8616-4d25-b265-17f9cbbd4568',
  name: "LMS My Courses",
  width: {
    defaultWidth: 980,
    allowStretch: true
  },
  height: {
    defaultHeight: 800
  },
  installation: {
    autoAdd: false
  },
  presets: [
    {
      id: '344bc7f2-fec2-479b-a900-bc95f8c6c10b',
      name: "LMS My Courses",
      thumbnailUrl: '{{BASE_URL}}/lms-my-courses-thumbnail.png',
    },
  ],
  tagName: 'lms-my-courses',
  element: './extensions/site/widgets/lms-my-courses/lms-my-courses.tsx',
  settings: './extensions/site/widgets/lms-my-courses/lms-my-courses.panel.tsx',
});
