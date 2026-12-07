/**
 * Keeping a student signed in when the browser forgets them.
 *
 * Firebase keeps a sign-in in the browser's own storage, and Safari empties a
 * site's storage after about a week without a visit -- so a student who stayed
 * away that long came back signed out. Cookies set by the server are not
 * emptied that way, so the server also keeps the sign-in, as a Firebase
 * session cookie, and the app trades it back for a sign-in when the browser
 * has forgotten (`app/api/auth/session`).
 */

/** The session itself: HttpOnly, and sent only to the session routes. */
export const SERVER_SESSION_COOKIE = "jami_session";

/**
 * A readable companion that says a session cookie exists, so a visitor who was
 * never signed in is not made to wait for a request that cannot succeed.
 * It carries nothing but "1".
 */
export const SERVER_SESSION_HINT_COOKIE = "jami_signed_in";

export const SERVER_SESSION_PATH = "/api/auth/session";
export const SERVER_SESSION_RESTORE_PATH = `${SERVER_SESSION_PATH}/restore`;

/** The longest session cookie Firebase will make. */
export const SERVER_SESSION_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1_000;

/**
 * How often an open app renews it, so the two weeks count from the last
 * visit rather than the last sign-in.
 */
export const SERVER_SESSION_RENEW_AFTER_MS = 24 * 60 * 60 * 1_000;

export function hasServerSessionHint(cookieHeader: string) {
  return cookieHeader
    .split(";")
    .some((part) => part.trim().startsWith(`${SERVER_SESSION_HINT_COOKIE}=`));
}

/**
 * Whether this student's server session is due a renewal: when there is none
 * on this device, or the last renewal here was a day ago or more.
 */
export function shouldRenewServerSession(input: {
  hasSession: boolean;
  renewedAt: number | null;
  now: number;
}) {
  if (!input.hasSession || input.renewedAt === null) return true;
  const age = input.now - input.renewedAt;
  return age < 0 || age >= SERVER_SESSION_RENEW_AFTER_MS;
}
