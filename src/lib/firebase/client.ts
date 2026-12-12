"use client";

import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type Auth,
} from "firebase/auth";

let clientApp: FirebaseApp | null = null;
let clientAuth: Auth | null = null;

export function isFirebaseClientConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  );
}

export function getClientAuth(): Auth {
  if (clientAuth) return clientAuth;

  if (!isFirebaseClientConfigured()) {
    throw new Error(
      "Firebase Google Sign-In is not configured yet. Add NEXT_PUBLIC_FIREBASE_* keys to .env.local."
    );
  }

  const existing = getApps();
  clientApp =
    existing.length > 0
      ? existing[0]!
      : initializeApp({
          apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
          authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
          projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
          appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
        });

  clientAuth = getAuth(clientApp);
  return clientAuth;
}

export async function signInWithGooglePopup(): Promise<{
  idToken: string;
  email: string | null;
  displayName: string | null;
}> {
  const auth = getClientAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  const credential = await signInWithPopup(auth, provider);
  const idToken = await credential.user.getIdToken(true);
  return {
    idToken,
    email: credential.user.email,
    displayName: credential.user.displayName,
  };
}

export async function signOutFirebaseClient(): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  try {
    const auth = getClientAuth();
    await signOut(auth);
  } catch {
    // Non-fatal on client sign-out
  }
}
