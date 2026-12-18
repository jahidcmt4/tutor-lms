import { extensions } from '@wix/custom-extensions'

export default extensions.customElement({
  id: 'efec8809-950f-4a37-8617-3a11cf6d097b',
  name: "LMS Certificate",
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
      id: 'a0af8b50-cb0e-41f1-b1b5-04770de78112',
      name: "LMS Certificate",
      thumbnailUrl: '{{BASE_URL}}/lms-certificate-thumbnail.png',
    },
  ],
  tagName: 'lms-certificate',
  element: './extensions/site/widgets/lms-certificate/lms-certificate.tsx',
  settings: './extensions/site/widgets/lms-certificate/lms-certificate.panel.tsx',
});
