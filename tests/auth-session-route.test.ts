import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/*
 * The server's copy of a sign-in: made from an ID token, traded back for a
 * custom token when the browser has forgotten, and cleared on sign-out.
 * Firebase Admin is stubbed; the routes' own checks and cookies are real.
 */

const mocks = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  createSessionCookie: vi.fn(),
  verifySessionCookie: vi.fn(),
  createCustomToken: vi.fn(),
}));

vi.mock("@/services/firebase/admin", () => ({
  getAdminAuth: () => mocks,
}));

type Handler = (request: NextRequest) => Promise<Response>;
let startSession: Handler;
let endSession: Handler;
let restoreSession: Handler;

function request(
  path: string,
  method: string,
  options: { token?: string; cookie?: string; origin?: string } = {}
) {
  return new NextRequest(`https://jami.test${path}`, {
    method,
    headers: {
      Origin: options.origin ?? "https://jami.test",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.cookie ? { Cookie: `jami_session=${options.cookie}` } : {}),
    },
  });
}

function setCookies(response: Response) {
  return response.headers.getSetCookie();
}

beforeAll(async () => {
  ({ POST: startSession, DELETE: endSession } = await import(
    "@/app/api/auth/session/route"
  ));
  ({ POST: restoreSession } = await import("@/app/api/auth/session/restore/route"));
}, 120_000);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.verifyIdToken.mockResolvedValue({ uid: "sam" });
  mocks.createSessionCookie.mockResolvedValue("session-for-sam");
  mocks.verifySessionCookie.mockResolvedValue({ uid: "sam" });
  mocks.createCustomToken.mockResolvedValue("custom-for-sam");
});

describe("starting a server session", () => {
  it("makes a two-week HttpOnly cookie, sent only to the session routes, from a checked ID token", async () => {
    const response = await startSession(request("/api/auth/session", "POST", { token: "id-token" }));

    expect(response.status).toBe(200);
    expect(mocks.verifyIdToken).toHaveBeenCalledWith("id-token", true);
    expect(mocks.createSessionCookie).toHaveBeenCalledWith("id-token", {
      expiresIn: 14 * 24 * 60 * 60 * 1_000,
    });
    const [session, hint] = setCookies(response);
    expect(session).toContain("jami_session=session-for-sam");
    expect(session).toMatch(/HttpOnly/i);
    expect(session).toMatch(/Secure/i);
    expect(session).toMatch(/SameSite=strict/i);
    expect(session).toContain("Path=/api/auth/session");
    expect(session).toContain("Max-Age=1209600");
    expect(hint).toContain("jami_signed_in=1");
    expect(hint).not.toMatch(/HttpOnly/i);
    expect(hint).toContain("Path=/");
  });

  it("refuses a missing or rejected token without making a cookie", async () => {
    expect((await startSession(request("/api/auth/session", "POST"))).status).toBe(401);

    mocks.verifyIdToken.mockRejectedValue(new Error("revoked"));
    const response = await startSession(request("/api/auth/session", "POST", { token: "old" }));
    expect(response.status).toBe(401);
    expect(mocks.createSessionCookie).not.toHaveBeenCalled();
    expect(setCookies(response)).toEqual([]);
  });

  it("refuses a request from another site", async () => {
    const response = await startSession(
      request("/api/auth/session", "POST", { token: "id-token", origin: "https://elsewhere.test" })
    );
    expect(response.status).toBe(403);
    expect(mocks.verifyIdToken).not.toHaveBeenCalled();
  });
});

describe("ending a server session", () => {
  it("clears both cookies", async () => {
    const response = await endSession(request("/api/auth/session", "DELETE"));

    expect(response.status).toBe(200);
    const cookies = setCookies(response);
    expect(cookies).toHaveLength(2);
    for (const cookie of cookies) expect(cookie).toContain("Max-Age=0");
  });
});

describe("restoring a sign-in", () => {
  it("trades a session cookie that is still good for a custom token for its own account", async () => {
    const response = await restoreSession(
      request("/api/auth/session/restore", "POST", { cookie: "session-for-sam" })
    );

    expect(response.status).toBe(200);
    expect(mocks.verifySessionCookie).toHaveBeenCalledWith("session-for-sam", true);
    expect(mocks.createCustomToken).toHaveBeenCalledWith("sam");
    await expect(response.json()).resolves.toEqual({ token: "custom-for-sam" });
  });

  it("says signed out, and clears the cookies, when there is no session", async () => {
    const response = await restoreSession(request("/api/auth/session/restore", "POST"));

    expect(response.status).toBe(401);
    expect(mocks.verifySessionCookie).not.toHaveBeenCalled();
    expect(setCookies(response).every((cookie) => cookie.includes("Max-Age=0"))).toBe(true);
  });

  it("clears a revoked session, as after a password change", async () => {
    mocks.verifySessionCookie.mockRejectedValue({ code: "auth/session-cookie-revoked" });
    const response = await restoreSession(
      request("/api/auth/session/restore", "POST", { cookie: "session-for-sam" })
    );

    expect(response.status).toBe(401);
    expect(mocks.createCustomToken).not.toHaveBeenCalled();
    expect(setCookies(response)).toHaveLength(2);
  });

  it("keeps the session when Firebase could not be asked", async () => {
    mocks.verifySessionCookie.mockRejectedValue(new Error("network"));
    const response = await restoreSession(
      request("/api/auth/session/restore", "POST", { cookie: "session-for-sam" })
    );

    expect(response.status).toBe(503);
    expect(setCookies(response)).toEqual([]);
  });

  it("refuses a request from another site", async () => {
    const response = await restoreSession(
      request("/api/auth/session/restore", "POST", {
        cookie: "session-for-sam",
        origin: "https://elsewhere.test",
      })
    );
    expect(response.status).toBe(403);
    expect(mocks.createCustomToken).not.toHaveBeenCalled();
  });
});
