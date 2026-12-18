import { extensions } from '@wix/custom-extensions';

export default extensions.event({
  id: '03b29739-c236-4769-b7d0-86a5a5c88d78',
  name: 'App Removed Log',
  aiContext: {
    description: 'Writes a log line when the app is removed from a site. No data is changed.',
  },
  source: './extensions/backend/events/app-removed/app-removed.ts',
});
