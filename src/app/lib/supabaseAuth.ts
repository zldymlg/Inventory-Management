import type { Role } from "../components/data";
import { getSupabaseClient, hasSupabaseConfig } from "./supabaseClient";
import { hashPassword } from "./password";

export interface AuthenticatedUser {
  userId: number;
  fullName: string;
  email: string;
  role: Role;
  accessToken: string;
}

function resolveLoginUsername(input: string) {
  const normalized = input.trim();
  return normalized;
}

function resolveLoginEmail(input: string) {
  const normalized = resolveLoginUsername(input);
  if (normalized.includes("@")) {
    return normalized;
  }
  if (normalized.toLowerCase() === "soccom") {
    return (import.meta.env.VITE_DEFAULT_ADMIN_EMAIL || "soccom@parish.org").trim();
  }
  return normalized;
}

function getApiBaseUrl() {
  return ((import.meta.env.PROD ? "" : import.meta.env.VITE_API_BASE_URL) || "http://localhost:4000").replace(/\/$/, "");
}

function normalizeRole(value: unknown): Role {
  return value === "admin" || value === "approver" ? value : "user";
}

type AuthLoginResponse = {
  token: string;
  user: {
    user_id: number;
    full_name: string;
    email: string;
    role: Role;
  };
};

async function loginWithProxy(identifier: string, password: string): Promise<AuthenticatedUser> {
  const response = await fetch("/api/supabase-admin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "login", payload: { identifier, password } }),
  });

  const payload = (await response.json().catch(() => null)) as AuthLoginResponse | { error?: string } | null;
  if (!response.ok || !payload || !("token" in payload) || !("user" in payload)) {
    throw new Error((payload && "error" in payload && payload.error) || "Invalid login credentials.");
  }

  return {
    userId: payload.user.user_id,
    fullName: payload.user.full_name,
    email: payload.user.email,
    role: normalizeRole(payload.user.role),
    accessToken: payload.token,
  };
}

export async function signInWithSupabase(email: string, password: string): Promise<AuthenticatedUser> {
  if (import.meta.env.PROD) {
    return loginWithProxy(resolveLoginEmail(email), password);
  }

  if (hasSupabaseConfig()) {
    const supabase = getSupabaseClient();
    if (!supabase) {
      throw new Error("Supabase is not configured.");
    }

    const resolvedEmail = resolveLoginEmail(email);
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: resolvedEmail,
      password,
    });

    if (authError || !authData.session || !authData.user) {
      const lowered = (authError?.message || "").toLowerCase();
      if (lowered.includes("invalid login credentials") || lowered.includes("email not confirmed")) {
        throw new Error(
          `Supabase Auth login failed for ${resolvedEmail}. Create the user in Supabase Auth first, then match the same email in the users table.`,
        );
      }
      throw new Error(authError?.message || "Invalid login credentials.");
    }

    const { data: profile, error: profileError } = await supabase
      .from("users")
      .select("user_id, full_name, email, role, is_active")
      .eq("email", resolvedEmail)
      .maybeSingle();

    if (profileError) {
      throw new Error(profileError.message);
    }

    if (!profile) {
      throw new Error(
        `No matching user profile was found in the database for ${resolvedEmail}. Create the row in public.users or add a trigger that creates it after Supabase Auth signup.`,
      );
    }

    return {
      userId: profile.user_id,
      fullName: profile.full_name || resolvedEmail,
      email: profile.email,
      role: normalizeRole(profile.role),
      accessToken: authData.session.access_token,
    };
  }

  const apiBaseUrl = getApiBaseUrl();
  const resolvedUsername = resolveLoginUsername(email);

  const response = await fetch(`${apiBaseUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ username: resolvedUsername, password }),
  });

  const payload = (await response.json()) as AuthLoginResponse | { error?: string };

  if (!response.ok) {
    const message = "error" in payload && payload.error ? payload.error : "Invalid login credentials.";
    throw new Error(message);
  }

  const successPayload = payload as AuthLoginResponse;
  const user = successPayload.user;

  if (!user) {
    throw new Error("Server did not return a user session.");
  }

  const fullName = user.full_name || resolvedUsername;
  const role = normalizeRole(user.role);
  const accessToken = successPayload.token;

  return {
    userId: user.user_id,
    fullName,
    email: user.email,
    role,
    accessToken,
  };
}