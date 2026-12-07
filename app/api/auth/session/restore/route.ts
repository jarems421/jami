import type { NextRequest } from "next/server";
import { SERVER_SESSION_COOKIE } from "@/lib/auth/server-session";
import { createLogger } from "@/lib/observability/logger";
import {
  authJson,
  crossOriginResponse,
  isSameOriginRequest,
} from "@/services/auth/email-code-routes.server";
import {
  isFinishedSessionError,
  serverSessionResponse,
} from "@/services/auth/server-session.server";
import { getAdminAuth } from "@/services/firebase/admin";

export const runtime = "nodejs";

const log = createLogger({ route: "auth.session.restore" });

function signedOutResponse(request: NextRequest) {
  return serverSessionResponse(
    request,
    { error: "Signed out", code: "auth/no-session" },
    401,
    null
  );
}

/**
 * Trades the server's copy of a sign-in for a one-time Firebase custom token,
 * for when the browser has forgotten its own.
 *
 * The cookie is checked for revocation, so changing a password, signing out
 * everywhere or deleting the account ends it too.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return crossOriginResponse();

  const sessionCookie = request.cookies.get(SERVER_SESSION_COOKIE)?.value;
  if (!sessionCookie) return signedOutResponse(request);

  const adminAuth = getAdminAuth();
  let uid: string;
  try {
    uid = (await adminAuth.verifySessionCookie(sessionCookie, true)).uid;
  } catch (error) {
    if (isFinishedSessionError(error)) return signedOutResponse(request);
    log.error("verify_failed", { error });
    return authJson({ error: "Try again later.", code: "auth/session-unavailable" }, 503);
  }

  try {
    return authJson({ token: await adminAuth.createCustomToken(uid) });
  } catch (error) {
    log.error("token_failed", { error });
    return authJson({ error: "Try again later.", code: "auth/session-unavailable" }, 503);
  }
}
