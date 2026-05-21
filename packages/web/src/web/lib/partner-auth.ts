// Partner Portal Auth — stored in localStorage, isolated from consumer/admin auth

const TOKEN_KEY  = "mf_partner_token";
const PARTNER_KEY = "mf_partner_data";

export function getPartnerToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getPartnerData(): any | null {
  const raw = localStorage.getItem(PARTNER_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export function savePartner(token: string, partner: any) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(PARTNER_KEY, JSON.stringify(partner));
}

export function clearPartner() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(PARTNER_KEY);
}

/** Only checks localStorage — use verifyPartnerSession() for real security */
export function isPartnerAuthed(): boolean {
  return !!getPartnerToken();
}

/**
 * Verifies partner token SERVER-SIDE via /api/partner/me.
 * Returns partner data if valid, null if invalid/expired/stale.
 * Automatically clears localStorage on invalid token.
 */
export async function verifyPartnerSession(): Promise<any | null> {
  const token = getPartnerToken();
  if (!token) return null;

  try {
    const res = await fetch("/api/partner/me", {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.ok) {
      const data = await res.json() as any;
      // Refresh local cache with latest server data
      savePartner(token, data.partner);
      return data.partner;
    }

    // Token rejected by server — clear stale data
    clearPartner();
    return null;
  } catch {
    // Network error — don't clear (could be offline), let UI decide
    return null;
  }
}

export async function partnerFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const token = getPartnerToken();
  return fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });
}

export async function logoutPartner(): Promise<void> {
  clearPartner();
}
