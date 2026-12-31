import type { DemoUser, Role } from "@/types";
import { supabase, supabaseConfigurationError } from "@/lib/supabase/client";

export type ApiErrorKind =
  | "configuration"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "network"
  | "http"
  | "invalid_response";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly kind: ApiErrorKind,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "");

async function extractErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("json")) return fallback;
    const payload = (await response.json()) as {
      title?: unknown;
      detail?: unknown;
      message?: unknown;
      errors?: Record<string, unknown>;
    } | null;
    if (!payload || typeof payload !== "object") return fallback;

    const detail = typeof payload.detail === "string" ? payload.detail.trim() : "";
    const title = typeof payload.title === "string" ? payload.title.trim() : "";
    const message = typeof payload.message === "string" ? payload.message.trim() : "";
    if (detail && title && detail !== title) return `${title}: ${detail}`;
    if (detail) return detail;
    if (title) return title;
    if (message) return message;
    if (payload.errors && typeof payload.errors === "object") {
      const firstList = Object.values(payload.errors).find((v) => Array.isArray(v) && typeof v[0] === "string") as string[] | undefined;
      if (firstList?.[0]) return firstList[0];
    }
  } catch {
    // Ignore parse errors and return the fallback message.
  }
  return fallback;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (supabaseConfigurationError) throw new ApiError(supabaseConfigurationError, "configuration");
  if (!apiBaseUrl) {
    throw new ApiError("Missing NEXT_PUBLIC_API_BASE_URL configuration.", "configuration");
  }

  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new ApiError(error?.message ?? "Sign in is required to access this resource.", "unauthorized", 401);
  }

  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${data.session.access_token}`);
  headers.set("Accept", "application/json");

  let response: Response;
  try {
    const url = new URL(path.replace(/^\/+/, ""), `${apiBaseUrl}/`);
    response = await fetch(url, { ...options, headers });
  } catch (err) {
    throw new ApiError(
      err instanceof Error ? err.message : "Unable to reach the backend API.",
      "network",
    );
  }

  if (response.status === 401) {
    throw new ApiError(
      await extractErrorMessage(response, "The backend rejected the access token."),
      "unauthorized",
      401,
    );
  }
  if (response.status === 403) {
    throw new ApiError(
      await extractErrorMessage(response, "The application profile is inactive or access is forbidden."),
      "forbidden",
      403,
    );
  }
  if (response.status === 404) {
    throw new ApiError(
      await extractErrorMessage(response, "The requested resource was not found."),
      "not_found",
      404,
    );
  }
  if (!response.ok) {
    throw new ApiError(
      await extractErrorMessage(response, `Backend request failed with status ${response.status}.`),
      "http",
      response.status,
    );
  }

  if (response.status === 204) return undefined as T;

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError("The backend returned an invalid response.", "invalid_response", response.status);
  }
}

export async function apiDownload(path: string, fallbackFileName: string): Promise<void> {
  if (supabaseConfigurationError) throw new ApiError(supabaseConfigurationError, "configuration");
  if (!apiBaseUrl) {
    throw new ApiError("Missing NEXT_PUBLIC_API_BASE_URL configuration.", "configuration");
  }

  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new ApiError(error?.message ?? "Sign in is required to download files.", "unauthorized", 401);
  }

  let response: Response;
  try {
    const url = new URL(path.replace(/^\/+/, ""), `${apiBaseUrl}/`);
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${data.session.access_token}` },
    });
  } catch (err) {
    throw new ApiError(err instanceof Error ? err.message : "Unable to reach the backend API.", "network");
  }

  if (!response.ok) {
    throw new ApiError(
      await extractErrorMessage(response, `File download failed with status ${response.status}.`),
      response.status === 404 ? "not_found" : "http",
      response.status,
    );
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fallbackFileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Keep the object URL alive until the browser has started the download.
  // Revoking it synchronously can cancel downloads in some browsers.
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

interface RawUserProfile {
  Id?: unknown;
  id?: unknown;
  FullName?: unknown;
  fullName?: unknown;
  Email?: unknown;
  email?: unknown;
  Role?: unknown;
  role?: unknown;
}

const applicationRoles = new Set<Role>(["admin", "advisor", "student"]);

export async function getCurrentUserProfile(): Promise<DemoUser> {
  const profile = await apiRequest<RawUserProfile>("/api/users/me");
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) {
    throw new ApiError("The backend returned an invalid profile response.", "invalid_response");
  }
  const id = profile.Id ?? profile.id;
  const fullName = profile.FullName ?? profile.fullName;
  const email = profile.Email ?? profile.email;
  const roleValue = profile.Role ?? profile.role;
  const role = typeof roleValue === "string" ? (roleValue.toLowerCase() as Role) : null;

  if (
    typeof id !== "string" ||
    typeof fullName !== "string" ||
    typeof email !== "string" ||
    !role ||
    !applicationRoles.has(role)
  ) {
    throw new ApiError("The backend profile is missing required fields or has an unsupported role.", "invalid_response");
  }

  return { id, name: fullName, email, role };
}
