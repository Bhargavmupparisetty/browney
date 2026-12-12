import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { capabilities, env } from "@/config/env";
import { AppError } from "@/lib/errors";

let adminApp: App | null = null;
let firestoreInstance: Firestore | null = null;
let authInstance: Auth | null = null;

function ensureAdminApp(): App {
  if (adminApp) return adminApp;

  if (!capabilities.hasFirebaseAdmin()) {
    throw new AppError(
      "DATABASE_NOT_CONFIGURED",
      "Firebase Admin credentials are not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.",
      503
    );
  }

  const existing = getApps();
  if (existing.length > 0) {
    adminApp = existing[0]!;
    return adminApp;
  }

  adminApp = initializeApp({
    credential: cert({
      projectId: env.firebaseAdmin.projectId,
      clientEmail: env.firebaseAdmin.clientEmail,
      privateKey: env.firebaseAdmin.privateKey,
    }),
  });

  return adminApp;
}

export function getAdminDb(): Firestore {
  if (firestoreInstance) return firestoreInstance;
  const app = ensureAdminApp();
  firestoreInstance = getFirestore(app);
  try {
    firestoreInstance.settings({ ignoreUndefinedProperties: true });
  } catch {
    // Settings may already be locked on hot-reload in dev mode; safe to ignore.
  }
  return firestoreInstance;
}

export function getAdminAuth(): Auth {
  if (authInstance) return authInstance;
  const app = ensureAdminApp();
  authInstance = getAuth(app);
  return authInstance;
}
