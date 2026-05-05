import {
  getAuth,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  User,
} from "firebase/auth";
import { initializeApp, getApps } from "firebase/app";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const auth = getAuth(app);

// Allowlist of permitted Google emails. Empty = anyone with a Google account
// who can authenticate against your Firebase project. Populate this if you
// want to restrict access (e.g. ["alice@example.com", "bob@example.com"]).
const ALLOWED_EMAILS: string[] = [];

const provider = new GoogleAuthProvider();
provider.addScope("https://www.googleapis.com/auth/calendar.readonly");

let _googleAccessToken: string | null = null;

export async function signIn(): Promise<User | null> {
  const result = await signInWithPopup(auth, provider);

  if (ALLOWED_EMAILS.length > 0 && !ALLOWED_EMAILS.includes(result.user.email || "")) {
    await firebaseSignOut(auth);
    throw new Error("このアカウントではログインできません");
  }

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    _googleAccessToken = credential.accessToken;
    sessionStorage.setItem("google_access_token", credential.accessToken);
  }

  return result.user;
}

export async function signOut(): Promise<void> {
  _googleAccessToken = null;
  sessionStorage.removeItem("google_access_token");
  await firebaseSignOut(auth);
}

export function onAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user && ALLOWED_EMAILS.length > 0 && !ALLOWED_EMAILS.includes(user.email || "")) {
      firebaseSignOut(auth);
      callback(null);
      return;
    }
    callback(user);
  });
}

export function getGoogleAccessToken(): string | null {
  if (_googleAccessToken) return _googleAccessToken;
  if (typeof sessionStorage !== "undefined") {
    return sessionStorage.getItem("google_access_token");
  }
  return null;
}

export async function refreshGoogleAccessToken(): Promise<string | null> {
  const token = getGoogleAccessToken();
  if (token) return token;

  const user = auth.currentUser;
  if (!user) return null;

  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      _googleAccessToken = credential.accessToken;
      sessionStorage.setItem("google_access_token", credential.accessToken);
      return credential.accessToken;
    }
  } catch (e) {
    console.error("Token refresh failed:", e);
  }
  return null;
}

export { auth };
