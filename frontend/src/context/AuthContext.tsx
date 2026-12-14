import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from "firebase/auth";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { setStoredToken } from "../api/client";
import { auth, firestoreDb, googleProvider } from "../firebase";
import { seedFirestoreIfEmpty } from "../services/firebaseSeedData";
import type { User, UserRole } from "../types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  loginWithGoogle: (preferredRole?: UserRole) => Promise<User>;
  register: (fullName: string, email: string, password: string, role: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEMO_ROLE_BY_EMAIL: Record<string, { role: UserRole; name: string }> = {
  "admin@sportsmela.in": { role: "super_admin", name: "Rajeshwar Singh" },
  "organiser@sportsmela.in": { role: "league_organiser", name: "Anurag Tiwari" },
  "auctioneer@sportsmela.in": { role: "auctioneer", name: "Vikramaditya Joshi" },
  "owner@sportsmela.in": { role: "team_owner", name: "Siddharth Pandey" },
  "spectator@sportsmela.in": { role: "spectator", name: "Rohan Verma" },
};

async function ensureFirestoreUserDoc(
  fbUser: FirebaseUser,
  preferredRole?: UserRole,
  preferredName?: string
): Promise<User> {
  const userRef = doc(firestoreDb, "users", fbUser.uid);
  const snap = await getDoc(userRef);
  if (snap.exists()) {
    const d = snap.data();
    return {
      id: Number(d.id || 1),
      uid: fbUser.uid,
      full_name: String(d.full_name || fbUser.displayName || "User"),
      email: String(d.email || fbUser.email || ""),
      role: (d.role as UserRole) || "spectator",
      is_active: d.is_active !== false,
      created_at: String(d.created_at || new Date().toISOString()),
    } as User & { uid: string };
  }

  const email = (fbUser.email || "").toLowerCase();
  const demoMeta = DEMO_ROLE_BY_EMAIL[email];
  // Firestore rules forbid self-creating super_admin; default non-admin demo accounts cleanly
  const requestedRole: UserRole =
    demoMeta?.role === "super_admin"
      ? "league_organiser"
      : demoMeta?.role ||
        (preferredRole && preferredRole !== "super_admin" ? preferredRole : "league_organiser");

  const firestoreDoc = {
    uid: fbUser.uid,
    full_name: preferredName || fbUser.displayName || demoMeta?.name || email.split("@")[0] || "Sportsmela User",
    email,
    role: requestedRole,
    is_active: true,
    created_at: new Date().toISOString(),
  };
  await setDoc(userRef, firestoreDoc);
  if (requestedRole === "league_organiser") {
    seedFirestoreIfEmpty(fbUser.uid).catch(() => {});
  }
  return {
    id: Math.floor(Date.now() / 1000),
    ...firestoreDoc,
  } as User & { uid: string };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setStoredToken(null);
        setUser(null);
        setLoading(false);
        return;
      }
      try {
        const token = await fbUser.getIdToken();
        setStoredToken(token);
        const profile = await ensureFirestoreUserDoc(fbUser);
        setUser(profile);
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    });
    return () => unsub();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const profile = await ensureFirestoreUserDoc(cred.user);
      setUser(profile);
      return profile;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || "";
      // If a demo account hasn't been created in Firebase Auth yet, auto-provision it on login
      if (
        DEMO_ROLE_BY_EMAIL[cleanEmail] &&
        (code === "auth/user-not-found" || code === "auth/invalid-credential")
      ) {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        const meta = DEMO_ROLE_BY_EMAIL[cleanEmail];
        await updateProfile(cred.user, { displayName: meta.name });
        const profile = await ensureFirestoreUserDoc(cred.user, meta.role, meta.name);
        setUser(profile);
        return profile;
      }
      throw err;
    }
  }, []);

  const loginWithGoogle = useCallback(async (preferredRole: UserRole = "league_organiser") => {
    const cred = await signInWithPopup(auth, googleProvider);
    const profile = await ensureFirestoreUserDoc(cred.user, preferredRole);
    setUser(profile);
    return profile;
  }, []);

  const register = useCallback(
    async (fullName: string, email: string, password: string, role: string) => {
      const safeRole = (role === "super_admin" ? "spectator" : role) as UserRole;
      const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      await updateProfile(cred.user, { displayName: fullName.trim() });
      const profile = await ensureFirestoreUserDoc(cred.user, safeRole, fullName.trim());
      setUser(profile);
      return profile;
    },
    []
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setStoredToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, loginWithGoogle, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
