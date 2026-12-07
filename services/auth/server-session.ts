import { signInWithCustomToken, type User } from "firebase/auth";
import {
  hasServerSessionHint,
  SERVER_SESSION_HINT_COOKIE,
  SERVER_SESSION_PATH,
  SERVER_SESSION_RESTORE_PATH,
  shouldRenewServerSession,
} from "@/lib/auth/server-session";
import { auth } from "@/services/firebase/client";
import { initAuth } from "@/services/auth/init";

/**
 * The browser's side of the server's copy of a sign-in
 * (`lib/auth/server-session.ts` says why there is one).
 */

const RENEWED_KEY = "jami:server-session-renewed";
const REQUEST_TIMEOUT_MS = 5_000;

let restoreAttempt: Promise<boolean> | null = null;
let restoreFinished = false;

function readCookies() {
  return typeof document === "undefined" ? "" : document.cookie;
}

function readRenewedAt(uid: string) {
  try {
    const stored = JSON.parse(window.localStorage.getItem(RENEWED_KEY) ?? "null") as unknown;
    if (
      stored &&
      typeof stored === "object" &&
      (stored as { uid?: unknown }).uid === uid &&
      typeof (stored as { at?: unknown }).at === "number"
    ) {
      return (stored as { at: number }).at;
    }
  } catch {
    // Unreadable storage only means renewing again.
  }
  return null;
}

function writeRenewedAt(value: { uid: string; at: number } | null) {
  try {
    if (value) window.localStorage.setItem(RENEWED_KEY, JSON.stringify(value));
    else window.localStorage.removeItem(RENEWED_KEY);
  } catch {
    // As above.
  }
}

/**
 * Starts or renews the server's copy of this student's sign-in, at most once a
 * day, so two weeks away from Jami are counted from their last visit.
 */
export async function keepServerSession(user: User) {
  const now = Date.now();
  if (
    !shouldRenewServerSession({
      hasSession: hasServerSessionHint(readCookies()),
      renewedAt: readRenewedAt(user.uid),
      now,
    })
  ) {
    return;
  }
  try {
    const token = await user.getIdToken();
    const response = await fetch(SERVER_SESSION_PATH, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.ok) writeRenewedAt({ uid: user.uid, at: now });
  } catch {
    // Offline or slow: the next launch tries again.
  }
}

async function attemptRestore() {
  // Never signed in on this device, or signed out since: nothing to ask for.
  if (!hasServerSessionHint(readCookies())) return false;
  try {
    const response = await fetch(SERVER_SESSION_RESTORE_PATH, {
      method: "POST",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return false;
    const body = (await response.json().catch(() => null)) as { token?: unknown } | null;
    if (typeof body?.token !== "string") return false;
    await initAuth();
    await signInWithCustomToken(auth, body.token);
    return true;
  } catch {
    return false;
  }
}

/**
 * Signs the student back in from the server's copy when the browser has
 * forgotten them. Tried once per page load: every caller waiting at the time
 * shares the one attempt, and once it is over a later sign-out is reported as
 * it is.
 */
export function restoreServerSession(): Promise<boolean> {
  if (restoreFinished) return Promise.resolve(false);
  restoreAttempt ??= attemptRestore().finally(() => {
    restoreFinished = true;
  });
  return restoreAttempt;
}

/**
 * Ends the server's copy, before signing out: otherwise the sign-out would be
 * restored straight back.
 */
export async function endServerSession() {
  restoreFinished = true;
  writeRenewedAt(null);
  // Restoring needs the hint, which the page can clear itself, so even a
  // sign-out that cannot reach the server stays signed out on this device.
  if (typeof document !== "undefined") {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${SERVER_SESSION_HINT_COOKIE}=; Max-Age=0; Path=/; SameSite=Strict${secure}`;
  }
  try {
    await fetch(SERVER_SESSION_PATH, {
      method: "DELETE",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    // Offline: the HttpOnly cookie lasts until it expires, unused.
  }
}
