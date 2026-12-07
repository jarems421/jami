"use client";

import { auth } from "@/services/firebase/client";
import { onAuthStateChanged, type User } from "firebase/auth";
import { restoreServerSession } from "@/services/auth/server-session";

export const listenToAuth = (
  callback: (user: User | null) => void | Promise<void>
) => {
  let active = true;
  const deliver = (user: User | null) => {
    if (!active) return;
    // Fire-and-forget async callback, while still surfacing errors.
    void Promise.resolve(callback(user)).catch((e) => {
      console.error("Auth listener callback failed:", e);
    });
  };

  const unsubscribe = onAuthStateChanged(auth, (user) => {
    if (user) {
      deliver(user);
      return;
    }
    // The browser may have forgotten a student who is still signed in on the
    // server. A restored sign-in arrives here as a user, so "signed out" is
    // only reported when there was nothing to restore.
    void restoreServerSession().then((restored) => {
      if (!restored) deliver(null);
    });
  });

  return () => {
    active = false;
    unsubscribe();
  };
};
