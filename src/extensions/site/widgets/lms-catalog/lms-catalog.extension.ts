import { extensions } from '@wix/custom-extensions'

export default extensions.customElement({
  id: '82137c66-92f3-4e84-ad3c-f2fcedbef0b3',
  name: "LMS Catalog",
  width: {
    defaultWidth: 980,
    allowStretch: true
  },
  height: {
    defaultHeight: 900
  },
  installation: {
    autoAdd: false
  },
  presets: [
    {
      id: '5ab487bc-dd2f-47ca-b7a4-ce1b12bbd0d6',
      name: "LMS Catalog",
      thumbnailUrl: '{{BASE_URL}}/lms-catalog-thumbnail.png',
    },
  ],
  tagName: 'lms-catalog',
  element: './extensions/site/widgets/lms-catalog/lms-catalog.tsx',
  settings: './extensions/site/widgets/lms-catalog/lms-catalog.panel.tsx',
});
