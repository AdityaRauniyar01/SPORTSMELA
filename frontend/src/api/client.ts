import { firebaseApiFetch } from "../services/firebaseApiRouter";

const TOKEN_KEY = "sportsmela_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  // Primary backend: Firebase Cloud Firestore + Firebase Auth + Firebase Storage
  return firebaseApiFetch<T>(path, options);
}

export function getAuctionWsUrl(leagueId: number): string {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws/auction/${leagueId}`;
}
