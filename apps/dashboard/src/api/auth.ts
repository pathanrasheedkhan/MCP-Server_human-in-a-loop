import { apiFetch, setCsrfToken } from "./client";

export async function getSession(): Promise<{ id: string } | null> {
  const response = await apiFetch("/api/auth/session");
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Unable to check reviewer session");
  const data = await response.json();
  setCsrfToken(data.csrfToken);
  return data.reviewer;
}

export async function login(username: string, password: string): Promise<void> {
  const response = await apiFetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Login failed");
  setCsrfToken(data.csrfToken);
}

export async function logout(): Promise<void> {
  const response = await apiFetch("/api/auth/logout", { method: "POST" });
  if (!response.ok) throw new Error("Logout failed");
  setCsrfToken(null);
}
