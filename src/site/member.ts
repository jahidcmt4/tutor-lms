/**
 * Member state for site widgets. The widget only uses it to choose what to show (e.g. "Log in to enroll");
 * who the caller really is is decided on the server from the token `fetchWithAuth` sends (SEC-02).
 *
 * Docs: https://dev.wix.com/docs/sdk/host-modules/site/authentication/logged-in
 *       https://dev.wix.com/docs/sdk/host-modules/site/authentication/on-login
 *       https://dev.wix.com/docs/sdk/frontend-modules/members/authentication/prompt-login (`@wix/site-members`)
 *
 * 2026-12-18 (dev-site test): `authentication.loggedIn()` from `@wix/site` returned false for a logged-in
 * member inside the custom element. Widgets therefore also trust the server's view of the caller (e.g.
 * `CourseViewResponse.viewer`), and the login opens with `@wix/site-members` `promptLogin`.
 */
import { authentication } from '@wix/site';
import { authentication as membersAuth } from '@wix/site-members';

/** True when a member is logged in. False when the Wix host is missing (local tests) or the call fails. */
export function loggedIn(): boolean {
  try {
    return authentication.loggedIn();
  } catch {
    return false;
  }
}

/** Calls `handler` after a login on this page. Returns the unsubscribe function. */
export function onLogin(handler: () => void): () => void {
  try {
    return authentication.onLogin(handler);
  } catch {
    return () => {};
  }
}

/** Calls `handler` after a logout on this page. Returns the unsubscribe function. */
export function onLogout(handler: () => void): () => void {
  try {
    return authentication.onLogout(handler);
  } catch {
    return () => {};
  }
}

/**
 * Opens the site's own login dialog (`@wix/site-members` `authentication.promptLogin`,
 * https://dev.wix.com/docs/sdk/frontend-modules/members/authentication/prompt-login). Resolves true when the
 * dialog was shown (the member then logs in or cancels); false when it could not open (Members Area missing,
 * not on a live site), so callers show their own "Log in" help text.
 */
export async function promptLogin(): Promise<boolean> {
  try {
    await membersAuth.promptLogin({ mode: 'login', modal: true });
    return true;
  } catch (error) {
    // A cancelled dialog also rejects; it still opened, so only a missing host counts as "not opened".
    const text = error instanceof Error ? error.message : String(error);
    return /cancel/i.test(text);
  }
}
