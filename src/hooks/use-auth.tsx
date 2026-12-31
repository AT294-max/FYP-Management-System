"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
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

interface ProfileState {
  key: string | null;
  user: DemoUser | null;
  status: ProfileStatus;
  error: string | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthContextValue["status"]>("loading");
  const [profileState, setProfileState] = useState<ProfileState>({
    key: null,
    user: null,
    status: "idle",
    error: null,
  });

  useEffect(() => {
    let active = true;
    let authEventVersion = 0;

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      authEventVersion += 1;
      if (!active) return;

      setSession(nextSession);
      setStatus(nextSession ? "authenticated" : "unauthenticated");
    });

    const restoreSession = async () => {
      const versionAtStart = authEventVersion;
      const result: AuthResult<CurrentSessionData> = await getCurrentSession();
      if (!active || authEventVersion !== versionAtStart) return;

      if (result.ok) {
        setSession(result.data.session);
        setStatus(result.data.session ? "authenticated" : "unauthenticated");
      } else {
        setSession(null);
        setStatus("unauthenticated");
      }
    };

    void restoreSession();

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const sessionUserId = session?.user?.id ?? null;
  // Token rotation creates a new key, preventing an old profile from being reused
  // after an account change or a fresh authenticated session.
  const profileKey = session && sessionUserId
    ? `${sessionUserId}:${session.access_token}`
    : null;
  const currentProfile: ProfileState = profileState.key === profileKey
    ? profileState
    : {
        key: profileKey,
        user: null,
        status: profileKey ? "loading" : "idle",
        error: null,
      };
  const user = currentProfile.user;
  const profileStatus = currentProfile.status;
  const profileError = currentProfile.error;

  useEffect(() => {
    if (!profileKey || !sessionUserId) return;

    let active = true;
    const loadProfile = async () => {
      try {
        const profile = await getCurrentUserProfile();
        if (!active) return;
        setProfileState({ key: profileKey, user: profile, status: "ready", error: null });
      } catch (error) {
        if (!active) return;
        const statusByKind: Partial<Record<ApiError["kind"], ProfileStatus>> = {
          unauthorized: "unauthorized",
          forbidden: "forbidden",
          not_found: "not_found",
          network: "network_error",
          configuration: "configuration_error",
        };
        setProfileState({
          key: profileKey,
          user: null,
          status: error instanceof ApiError ? statusByKind[error.kind] ?? "error" : "error",
          error: error instanceof Error ? error.message : "Unable to load the application profile.",
        });
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, [profileKey, sessionUserId]);

  const signIn = useCallback((email: string, password: string) => {
    return loginWithEmail(email, password);
  }, []);

  const signUp = useCallback((email: string, password: string) => {
    return signUpWithEmail(email, password);
  }, []);

  const signOut = useCallback(async () => {
    const result = await serviceLogout();
    if (result.ok) {
      setSession(null);
      setStatus("unauthenticated");
    }
    return result;
  }, []);

  const ready = status !== "loading" && profileStatus !== "loading";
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
