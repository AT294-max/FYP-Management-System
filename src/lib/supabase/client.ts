import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigurationError = !supabaseUrl
  ? "Missing NEXT_PUBLIC_SUPABASE_URL. Add it to the project environment."
  : !supabasePublishableKey
    ? "Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Add it to the project environment."
    : null;

// Next.js prerenders client modules without running browser effects. Use an
// inert build-time fallback and reject actual operations when configuration is
// missing instead of throwing while the application is being imported.
export const supabase = createClient(
  supabaseUrl || "https://placeholder.supabase.co",
  supabasePublishableKey || "build-only-placeholder",
  {
    auth: supabaseConfigurationError
      ? { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      : undefined,
  },
);
