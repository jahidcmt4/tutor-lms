import { extensions } from '@wix/custom-extensions'

export default extensions.customElement({
  id: '85218c3e-4d7f-44ac-b59a-2dfb4f9b21e4',
  name: "LMS Player",
  width: {
    defaultWidth: 980,
    allowStretch: true
  },
  height: {
    defaultHeight: 760
  },
  installation: {
    autoAdd: false
  },
  presets: [
    {
      id: '208d9180-b1b4-481d-9f6d-2ae31a01b859',
      name: "LMS Player",
      thumbnailUrl: '{{BASE_URL}}/lms-player-thumbnail.png',
    },
  ],
  tagName: 'lms-player',
  element: './extensions/site/widgets/lms-player/lms-player.tsx',
  settings: './extensions/site/widgets/lms-player/lms-player.panel.tsx',
});
