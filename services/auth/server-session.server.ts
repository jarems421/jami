import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import {
  SERVER_SESSION_COOKIE,
  SERVER_SESSION_HINT_COOKIE,
  SERVER_SESSION_MAX_AGE_MS,
  SERVER_SESSION_PATH,
} from "@/lib/auth/server-session";

/**
 * A JSON answer from the session routes that sets the session cookie and its
 * readable hint, or clears both when `sessionCookie` is null.
 *
 * Strict same-site: the cookies only ever travel with Jami's own requests, so
 * no other site can sign a visitor in or out.
 */
export function serverSessionResponse(
  request: NextRequest,
  body: Record<string, unknown>,
  status: number,
  sessionCookie: string | null
) {
  const response = NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
  const shared = {
    sameSite: "strict" as const,
    secure: new URL(request.url).protocol === "https:",
    maxAge: sessionCookie ? SERVER_SESSION_MAX_AGE_MS / 1_000 : 0,
  };
  response.cookies.set(SERVER_SESSION_COOKIE, sessionCookie ?? "", {
    ...shared,
    httpOnly: true,
    path: SERVER_SESSION_PATH,
  });
  response.cookies.set(SERVER_SESSION_HINT_COOKIE, sessionCookie ? "1" : "", {
    ...shared,
    httpOnly: false,
    path: "/",
  });
  return response;
}

/**
 * Whether a refused session cookie is finished with -- expired, revoked, for an
 * account that is gone or disabled -- rather than refused because Firebase
 * could not be asked. Only a finished one is cleared.
 */
export function isFinishedSessionError(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && code.startsWith("auth/") && code !== "auth/internal-error";
}
