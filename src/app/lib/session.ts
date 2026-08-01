const SESSION_KEY = "parish-session";

type StoredSession = {
  accessToken?: string | null;
};

function isLikelySupabaseAccessToken(token: string) {
  const parts = token.split(".");
  if (parts.length !== 3) {
    return false;
  }

  try {
    const base64Payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const paddedPayload = base64Payload.padEnd(Math.ceil(base64Payload.length / 4) * 4, "=");
    const payloadJson = atob(paddedPayload);
    const payload = JSON.parse(payloadJson) as { exp?: number };
    if (typeof payload.exp !== "number") {
      return false;
    }
    return payload.exp * 1000 > Date.now() - 30_000;
  } catch {
    return false;
  }
}

export function readStoredSession<T extends StoredSession>(): T | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function clearStoredSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SESSION_KEY);
}

export function readFreshStoredSession<T extends StoredSession>(): T | null {
  const session = readStoredSession<T>();
  if (!session?.accessToken || !isLikelySupabaseAccessToken(session.accessToken)) {
    clearStoredSession();
    return null;
  }
  return session;
}
