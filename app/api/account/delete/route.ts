import type { NextRequest } from "next/server";
import { hasRecentAuthentication } from "@/lib/auth/account-deletion";
import { ACCOUNT_DELETION_CONFIRMATION } from "@/lib/auth/account-deletion-contract";
import { getBearerToken } from "@/lib/auth/bearer";
import { deleteAccountWithAdmin } from "@/services/auth/account-deletion-admin";
import { getAdminAuth } from "@/services/firebase/admin";
import { createLogger } from "@/lib/observability/logger";

export const runtime = "nodejs";
export const maxDuration = 300;

function json(body: Record<string, unknown>, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function isSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

export async function DELETE(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return json({ error: "Forbidden", code: "account/origin-mismatch" }, 403);
  }

  let body: { confirmation?: unknown };
  try {
    body = (await request.json()) as { confirmation?: unknown };
  } catch {
    // Malformed JSON is a client error with nothing to log; the parser message
    // would only describe the caller's own payload back to them.
    return json(
      { error: "Invalid request body", code: "account/invalid-request" },
      400
    );
  }

  if (body.confirmation !== ACCOUNT_DELETION_CONFIRMATION) {
    return json(
      {
        error: "Account deletion was not confirmed.",
        code: "account/confirmation-required",
      },
      400
    );
  }

  const token = getBearerToken(request.headers.get("authorization"));
  if (!token) {
    return json({ error: "Unauthorized", code: "auth/unauthorized" }, 401);
  }

  let uid: string;
  try {
    const decoded = await getAdminAuth().verifyIdToken(token, true);
    uid = decoded.uid;
    // A sign-in restored from the server's session cookie is fresh but proves
    // nothing new, so it still has to be confirmed with the student's own.
    if (
      !hasRecentAuthentication(decoded.auth_time) ||
      decoded.firebase?.sign_in_provider === "custom"
    ) {
      return json(
        {
          error: "Sign in again before deleting your account.",
          code: "auth/requires-recent-login",
        },
        409
      );
    }
  } catch {
    // An expired, malformed and forged token must be indistinguishable in the
    // response, so the verifier's reason is deliberately not surfaced.
    return json({ error: "Unauthorized", code: "auth/unauthorized" }, 401);
  }

  try {
    const deleted = await deleteAccountWithAdmin(uid);
    return json({ ok: true, deleted });
  } catch (error) {
    const code =
      typeof error === "object" && error && "code" in error
        ? String((error as { code?: unknown }).code)
        : "unknown";
    // Deliberately the error's code and not the error: a failure here is
    // reported while the user still has an account and can retry, and the
    // message can carry document paths from their own data.
    createLogger({ route: "account.delete" }).error("deletion.incomplete", {
      code,
    });
    return json(
      {
        error:
          "Jami could not finish removing all account data. Your sign-in was kept so you can retry safely.",
        code: "account/deletion-incomplete",
      },
      500
    );
  }
}
