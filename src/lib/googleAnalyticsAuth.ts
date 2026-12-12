import { FirebaseApp, getApp, getApps, initializeApp } from "firebase/app";
import {
  Auth,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

export const SCOPES = ["https://www.googleapis.com/auth/analytics.readonly"] as const;

let firebaseAppInstance: FirebaseApp | null = null;
let firebaseAuthInstance: Auth | null = null;
let isSigningIn = false;
// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

function getFirebaseAuthInstance(): Auth | null {
  if (typeof window === "undefined") return null;
  if (!firebaseConfig?.apiKey || !firebaseConfig?.authDomain) {
    return null;
  }
  if (!firebaseAppInstance) {
    firebaseAppInstance =
      getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  if (!firebaseAuthInstance) {
    firebaseAuthInstance = getAuth(firebaseAppInstance);
  }
  return firebaseAuthInstance;
}

function createAnalyticsProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: "select_account consent",
  });
  return provider;
}

export function isGoogleAnalyticsAuthConfigured(): boolean {
  return Boolean(firebaseConfig?.apiKey && firebaseConfig?.authDomain);
}

export function getFirebaseProjectId(): string {
  return String(firebaseConfig?.projectId || "");
}

export function initGoogleAnalyticsAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
): () => void {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    if (onAuthFailure) onAuthFailure(null);
    return () => undefined;
  }

  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure(user);
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure(null);
    }
  });
}

export async function googleAnalyticsSignIn(): Promise<{
  user: User;
  accessToken: string;
} | null> {
  const auth = getFirebaseAuthInstance();
  if (!auth) {
    throw new Error("Google OAuth কনফিগার করা নেই।");
  }

  try {
    isSigningIn = true;
    const provider = createAnalyticsProvider();
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Google Analytics অ্যাক্সেস টোকেন পাওয়া যায়নি।");
    }

    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code || "")
        : "";
    if (code === "auth/unauthorized-domain") {
      const host =
        typeof window !== "undefined" ? window.location.hostname : "এই ডোমেইন";
      throw new Error(
        `Firebase Authorized Domains-এ "${host}" যোগ করা নেই। Firebase Console (${getFirebaseProjectId()}) → Authentication → Settings → Authorized domains-এ গিয়ে "${host}" যোগ করুন।`
      );
    }
    if (code === "auth/popup-blocked") {
      throw new Error(
        "ব্রাউজার পপআপ ব্লক করেছে — অনুগ্রহ করে পপআপ Allow করে আবার চেষ্টা করুন।"
      );
    }
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      throw new Error("Google সাইন-ইন পপআপটি বন্ধ করা হয়েছে।");
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleAnalyticsAccessToken(): string | null {
  return cachedAccessToken;
}

export function invalidateGoogleAnalyticsAccessToken(): void {
  cachedAccessToken = null;
}

export async function googleAnalyticsSignOut(): Promise<void> {
  cachedAccessToken = null;
  const auth = getFirebaseAuthInstance();
  if (auth) {
    await signOut(auth);
  }
}
