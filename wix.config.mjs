// @ts-check
import { defineWixConfig } from '@wix/cli/config';
import customExtensions from '@wix/custom-extensions/flow';
import zeroConfig from '@wix/cli-zero-config-flow';

const appId = '6cc448f3-6a8c-4e67-8a42-ea008f9a13f9';

export default defineWixConfig({
  flows: [
    customExtensions({
      appId,
      projectId: 'tutor-lms',
      namespace: '@addonzeo/tutor-lms',
      codeIdentifier: 'tutor_lms',
    }),
    zeroConfig({ appId }),
  ],
});
