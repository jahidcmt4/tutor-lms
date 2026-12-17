import { extensions } from '@wix/custom-extensions';

export default extensions.dashboardPage({
  id: '8fdf1854-5291-4fe0-bca4-556d2981957b',
  title: 'My Page',
  routePath: '',
  component: './extensions/dashboard/pages/my-page/my-page.tsx',
  fullPage: false,
  metaData: {
    searchable: true,
    description: 'Manage My Page in your dashboard.',
  },
});
