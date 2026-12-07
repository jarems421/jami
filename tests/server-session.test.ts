// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shouldRenewServerSession } from "@/lib/auth/server-session";

/*
 * The browser's side of the server's copy of a sign-in: renewing it, restoring
 * from it when the browser forgot, and never restoring past a sign-out.
 */

const mocks = vi.hoisted(() => ({
  auth: { currentUser: null },
  signInWithCustomToken: vi.fn(),
  setPersistence: vi.fn(),
  authListeners: [] as Array<(user: { uid: string } | null) => void>,
}));

vi.mock("@/services/firebase/client", () => ({ auth: mocks.auth }));

vi.mock("firebase/auth", () => ({
  browserLocalPersistence: {},
  setPersistence: mocks.setPersistence,
  signInWithCustomToken: mocks.signInWithCustomToken,
  onAuthStateChanged: (_auth: unknown, listener: (user: { uid: string } | null) => void) => {
    mocks.authListeners.push(listener);
    return () => undefined;
  },
}));

const DAY = 24 * 60 * 60 * 1_000;
let fetchMock: ReturnType<typeof vi.fn>;

function setHint(present: boolean) {
  document.cookie = present ? "jami_signed_in=1; Path=/" : "jami_signed_in=; Max-Age=0; Path=/";
}

async function loadSession() {
  vi.resetModules();
  return import("@/services/auth/server-session");
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authListeners.length = 0;
  mocks.setPersistence.mockResolvedValue(undefined);
  mocks.signInWithCustomToken.mockResolvedValue({ user: { uid: "sam" } });
  fetchMock = vi.fn(async () => Response.json({ token: "custom-for-sam" }));
  vi.stubGlobal("fetch", fetchMock);
  window.localStorage.clear();
  setHint(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("shouldRenewServerSession", () => {
  it("renews when there is no session here, or it was renewed a day or more ago", () => {
    const now = 10 * DAY;
    expect(shouldRenewServerSession({ hasSession: false, renewedAt: now, now })).toBe(true);
    expect(shouldRenewServerSession({ hasSession: true, renewedAt: null, now })).toBe(true);
    expect(shouldRenewServerSession({ hasSession: true, renewedAt: now - DAY, now })).toBe(true);
    expect(shouldRenewServerSession({ hasSession: true, renewedAt: now - DAY + 1, now })).toBe(false);
    // A clock set back is not trusted to mean "recent".
    expect(shouldRenewServerSession({ hasSession: true, renewedAt: now + 1, now })).toBe(true);
  });
});

describe("restoreServerSession", () => {
  it("asks nothing of the server on a device that was never signed in", async () => {
    const { restoreServerSession } = await loadSession();

    await expect(restoreServerSession()).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("signs back in with the server's token, once per page load", async () => {
    setHint(true);
    const { restoreServerSession } = await loadSession();

    const [first, second] = await Promise.all([restoreServerSession(), restoreServerSession()]);
    expect([first, second]).toEqual([true, true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/session/restore", expect.objectContaining({ method: "POST" }));
    expect(mocks.signInWithCustomToken).toHaveBeenCalledWith(mocks.auth, "custom-for-sam");

    // A later sign-out is reported as it is, not restored again.
    await expect(restoreServerSession()).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("reports signed out when the server has no session", async () => {
    setHint(true);
    fetchMock.mockResolvedValue(Response.json({ code: "auth/no-session" }, { status: 401 }));
    const { restoreServerSession } = await loadSession();

    await expect(restoreServerSession()).resolves.toBe(false);
    expect(mocks.signInWithCustomToken).not.toHaveBeenCalled();
  });

  it("is not tried after signing out, even when the server could not be reached", async () => {
    setHint(true);
    fetchMock.mockRejectedValue(new TypeError("offline"));
    const { endServerSession, restoreServerSession } = await loadSession();

    await endServerSession();
    expect(document.cookie).not.toContain("jami_signed_in=1");
    await expect(restoreServerSession()).resolves.toBe(false);
    expect(mocks.signInWithCustomToken).not.toHaveBeenCalled();
  });
});

describe("keepServerSession", () => {
  function user(uid = "sam") {
    return { uid, getIdToken: vi.fn(async () => `id-token-${uid}`) } as never;
  }

  it("renews at most once a day for the same student", async () => {
    fetchMock.mockImplementation(async () => {
      setHint(true);
      return Response.json({ ok: true });
    });
    const { keepServerSession } = await loadSession();

    await keepServerSession(user());
    await keepServerSession(user());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/session",
      expect.objectContaining({
        method: "POST",
        headers: { Authorization: "Bearer id-token-sam" },
      })
    );

    // Somebody else signing in on this device gets their own.
    await keepServerSession(user("alex"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("listenToAuth", () => {
  async function listen() {
    vi.resetModules();
    const { listenToAuth } = await import("@/services/auth/auth-listener");
    const seen: Array<string | null> = [];
    listenToAuth((user) => {
      seen.push(user?.uid ?? null);
    });
    return { seen, emit: mocks.authListeners[mocks.authListeners.length - 1] };
  }

  it("reports a forgotten student as signed in once the server restores them", async () => {
    setHint(true);
    const { seen, emit } = await listen();

    emit(null);
    await vi.waitFor(() => expect(mocks.signInWithCustomToken).toHaveBeenCalled());
    emit({ uid: "sam" });
    await vi.waitFor(() => expect(seen).toEqual(["sam"]));
  });

  it("reports signed out when there is nothing to restore", async () => {
    const { seen, emit } = await listen();

    emit(null);
    await vi.waitFor(() => expect(seen).toEqual([null]));
  });
});
