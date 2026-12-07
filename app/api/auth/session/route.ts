import type { NextRequest } from "next/server";
import { getBearerToken } from "@/lib/auth/bearer";
import { SERVER_SESSION_MAX_AGE_MS } from "@/lib/auth/server-session";
import { createLogger } from "@/lib/observability/logger";
import {
  authJson,
  crossOriginResponse,
  isSameOriginRequest,
} from "@/services/auth/email-code-routes.server";
import { serverSessionResponse } from "@/services/auth/server-session.server";
import { getAdminAuth } from "@/services/firebase/admin";

export const runtime = "nodejs";

const log = createLogger({ route: "auth.session" });

/**
 * Starts or renews the server's copy of a sign-in (`lib/auth/server-session.ts`
 * says why there is one). The app calls it with a fresh ID token at most once a
 * day while it is open.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return crossOriginResponse();

  const token = getBearerToken(request.headers.get("authorization"));
  if (!token) return authJson({ error: "Unauthorized", code: "auth/unauthorized" }, 401);

  const adminAuth = getAdminAuth();
  try {
    await adminAuth.verifyIdToken(token, true);
  } catch {
    // Expired, revoked and forged read the same.
    return authJson({ error: "Unauthorized", code: "auth/unauthorized" }, 401);
  }

  try {
    const sessionCookie = await adminAuth.createSessionCookie(token, {
      expiresIn: SERVER_SESSION_MAX_AGE_MS,
    });
    return serverSessionResponse(request, { ok: true }, 200, sessionCookie);
  } catch (error) {
    log.error("create_failed", { error });
    return authJson({ error: "Try again later.", code: "auth/session-unavailable" }, 503);
  }
}

/** Ends it, on signing out. Clearing a cookie needs no proof of who is asking. */
export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request)) return crossOriginResponse();
  return serverSessionResponse(request, { ok: true }, 200, null);
}
