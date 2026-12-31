import type { Session, User } from "@supabase/supabase-js";
import type { Role } from "@/types";
import { supabase, supabaseConfigurationError } from "@/lib/supabase/client";

export type AuthResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface AuthenticatedSession {
  user: User;
  session: Session;
}

export interface SignupData {
  user: User | null;
  session: Session | null;
  confirmationRequired: boolean;
}

export interface CurrentSessionData {
  user: User | null;
  session: Session | null;
}

export type LoginResult = AuthResult<AuthenticatedSession>;

function errorResult<T>(error: unknown): AuthResult<T> {
  return {
    ok: false,
    error: error instanceof Error ? error.message : "An unexpected authentication error occurred.",
  };
}

export async function loginWithEmail(email: string, password: string): Promise<LoginResult> {
  if (supabaseConfigurationError) return { ok: false, error: supabaseConfigurationError };
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) return errorResult(error);
    return { ok: true, data: { user: data.user, session: data.session } };
  } catch (error) {
    return errorResult(error);
  }
}

export async function signUpWithEmail(email: string, password: string): Promise<AuthResult<SignupData>> {
  if (supabaseConfigurationError) return { ok: false, error: supabaseConfigurationError };
  try {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });

    if (error) return errorResult(error);
    return {
      ok: true,
      data: {
        user: data.user,
        session: data.session,
        confirmationRequired: data.session === null,
      },
    };
  } catch (error) {
    return errorResult(error);
  }
}

export async function logout(): Promise<AuthResult<null>> {
  if (supabaseConfigurationError) return { ok: false, error: supabaseConfigurationError };
  try {
    const { error } = await supabase.auth.signOut();
    if (error) return errorResult(error);
    return { ok: true, data: null };
  } catch (error) {
    return errorResult(error);
  }
}

export async function getCurrentSession(): Promise<AuthResult<CurrentSessionData>> {
  if (supabaseConfigurationError) return { ok: false, error: supabaseConfigurationError };
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) return errorResult(error);
    return {
      ok: true,
      data: {
        session: data.session,
        user: data.session?.user ?? null,
      },
    };
  } catch (error) {
    return errorResult(error);
  }
}

export const portalPathForRole = (role: Role): string => `/${role}`;
