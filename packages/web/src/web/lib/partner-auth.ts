// Partner Portal Auth — stored in localStorage, separate from user auth

const TOKEN_KEY = "mf_partner_token";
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

export function isPartnerAuthed(): boolean {
  return !!getPartnerToken();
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
