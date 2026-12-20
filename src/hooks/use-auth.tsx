"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import type { DemoUser } from "@/types";
import {
  getCurrentSession,
  loginWithEmail,
  logout as serviceLogout,
  signUpWithEmail,
  type AuthResult,
  type CurrentSessionData,
  type LoginResult,
  type SignupData,
} from "@/services/auth";
import { ApiError, getCurrentUserProfile } from "@/services/api";
import { supabase } from "@/lib/supabase/client";

type ProfileStatus =
  | "idle"
  | "loading"
  | "ready"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "network_error"
  | "configuration_error"
  | "error";

interface AuthContextValue {
  user: DemoUser | null;
  session: Session | null;
  status: "loading" | "authenticated" | "unauthenticated";
  profileStatus: ProfileStatus;
  profileError: string | null;
  ready: boolean;
  signIn: (email: string, password: string) => Promise<LoginResult>;
  signUp: (email: string, password: string) => Promise<AuthResult<SignupData>>;
  signOut: () => Promise<AuthResult<null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthContextValue["status"]>("loading");
  const [user, setUser] = useState<DemoUser | null>(null);
  const [profileStatus, setProfileStatus] = useState<ProfileStatus>("idle");
  const [profileError, setProfileError] = useState<string | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let authEventVersion = 0;

    const { data: authListener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      console.log("[AUTH EVENT]", {
  event,
  userId: nextSession?.user?.id ?? null,
  loadedUserId: loadedUserIdRef.current,
});
      authEventVersion += 1;
      if (!active) return;

     const sameLoadedUser =
  !!nextSession?.user?.id &&
  loadedUserIdRef.current === nextSession.user.id;
      setSession(nextSession);
      setStatus(nextSession ? "authenticated" : "unauthenticated");

      if (!sameLoadedUser) {
        loadedUserIdRef.current = null;
        setUser(null);
        setProfileStatus(nextSession ? "loading" : "idle");
        setProfileError(null);
      }
    });

    const restoreSession = async () => {
      const versionAtStart = authEventVersion;
      const result: AuthResult<CurrentSessionData> = await getCurrentSession();
      if (!active || authEventVersion !== versionAtStart) return;

      if (result.ok) {
        setSession(result.data.session);
        setStatus(result.data.session ? "authenticated" : "unauthenticated");
        setProfileStatus(result.data.session ? "loading" : "idle");
      } else {
        setSession(null);
        setStatus("unauthenticated");
        setProfileStatus("idle");
      }
    };

    void restoreSession();

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const sessionUserId = session?.user?.id ?? null;

  useEffect(() => {
    if (!sessionUserId) {
      loadedUserIdRef.current = null;
      setUser(null);
      setProfileStatus("idle");
      setProfileError(null);
      return;
    }

    if (loadedUserIdRef.current === sessionUserId) {
      return;
    }

    let active = true;
    setUser(null);
    setProfileStatus("loading");
    setProfileError(null);

    const loadProfile = async () => {
      try {
        const profile = await getCurrentUserProfile();
        if (!active) return;
        loadedUserIdRef.current = sessionUserId;
        setUser(profile);
        setProfileStatus("ready");
      } catch (error) {
        if (!active) return;
        loadedUserIdRef.current = null;
        setUser(null);
        setProfileError(error instanceof Error ? error.message : "Unable to load the application profile.");
        if (error instanceof ApiError) {
          const statusByKind: Partial<Record<ApiError["kind"], ProfileStatus>> = {
            unauthorized: "unauthorized",
            forbidden: "forbidden",
            not_found: "not_found",
            network: "network_error",
            configuration: "configuration_error",
          };
          setProfileStatus(statusByKind[error.kind] ?? "error");
        } else {
          setProfileStatus("error");
        }
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, [sessionUserId]);

  const signIn = useCallback((email: string, password: string) => {
    return loginWithEmail(email, password);
  }, []);

  const signUp = useCallback((email: string, password: string) => {
    return signUpWithEmail(email, password);
  }, []);

  const signOut = useCallback(async () => {
    loadedUserIdRef.current = null;
    const result = await serviceLogout();
    if (result.ok) {
      setSession(null);
      setStatus("unauthenticated");
      setUser(null);
      setProfileStatus("idle");
      setProfileError(null);
    }
    return result;
  }, []);

  const ready = status !== "loading" && profileStatus !== "loading";
  useEffect(() => {
  console.log("[AUTH DEBUG]", {
    status,
    profileStatus,
    profileError,
    user,
    ready,
  });
}, [status, profileStatus, profileError, user, ready]);
  const value = useMemo(
    () => ({ user, session, status, profileStatus, profileError, ready, signIn, signUp, signOut }),
    [user, session, status, profileStatus, profileError, ready, signIn, signUp, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
