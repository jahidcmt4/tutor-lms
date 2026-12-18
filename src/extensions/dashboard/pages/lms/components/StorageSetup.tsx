/**
 * "One step to finish setup" (CMS requirement): shown instead of the Overview when the server answers
 * `STORAGE_MISSING` (Wix Data WDE0110 "Wix CMS app is not installed for site", or WDE0025 collection missing).
 * The app keeps its data in CMS collections, and Wix creates them only on sites that have the CMS.
 * Apps cannot add the CMS for the owner, so the screen explains the Editor steps and offers "Check again".
 *
 * Docs:  https://dev.wix.com/docs/build-apps/develop-your-app/extensions/backend-extensions/data-collections/about-data-collections-extensions
 *        Click path: https://support.wix.com/en/article/cms-formerly-content-manager-getting-started
 *        dashboard.getSiteInfo() `editorUrl`: https://dev.wix.com/docs/sdk/host-modules/dashboard/get-site-info
 *        Research: .agents/research/cms-requirement.md
 */
import type { FC } from 'react';
import { dashboard } from '@wix/dashboard';

function editorUrl(): string {
  try {
    return dashboard.getSiteInfo()?.editorUrl ?? '';
  } catch {
    return '';
  }
}

export const StorageSetup: FC<{ checking: boolean; onCheck: () => void }> = ({ checking, onCheck }) => {
  const editor = editorUrl();
  return (
    <section className="wx-card lms-card lms-storage-setup" aria-labelledby="lms-storage-title">
      <div className="lms-card-head wx-card__head">
        <div>
          <h3 className="wx-card__title" id="lms-storage-title">
            One step to finish setup
          </h3>
          <p className="wx-card__sub">
            The app saves your courses in the site's CMS (Content Management System). This site does not have the CMS yet
          </p>
        </div>
      </div>
      <div className="lms-card-body">
        <ol className="lms-storage-setup__steps">
          <li>Open your site in the Editor</li>
          <li>
            Click <strong>CMS</strong> on the left side of the Editor, then click <strong>Start Now</strong> or{' '}
            <strong>Add to site</strong>
          </li>
          <li>
            Come back here and click <strong>Check again</strong>
          </li>
        </ol>
        <p className="wx-hint">
          Still see this screen a few minutes later? Remove the app from the site and add it again. No courses are lost: nothing
          could be saved yet
        </p>
        <div className="lms-storage-setup__actions">
          {editor && (
            <a className="wx-btn wx-btn--outline" href={editor} target="_blank" rel="noopener noreferrer">
              Open Editor
            </a>
          )}
          <button type="button" className="wx-btn" disabled={checking} onClick={onCheck}>
            {checking ? 'Checking…' : 'Check again'}
          </button>
        </div>
      </div>
    </section>
  );
};
