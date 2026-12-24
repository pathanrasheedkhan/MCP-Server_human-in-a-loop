const apiBaseUrl = (import.meta.env.VITE_SECUREOPS_API_BASE_URL ?? "").replace(/\/$/, "");
let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

export function apiUrl(path: string): string {
  return `${apiBaseUrl}${path}`;
}

export const apiFetch = (path: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  if (["POST", "PUT", "PATCH", "DELETE"].includes((init?.method ?? "GET").toUpperCase()) && csrfToken) {
    headers.set("X-CSRF-Token", csrfToken);
  }
  return fetch(apiUrl(path), { ...init, headers, credentials: "include" });
};
