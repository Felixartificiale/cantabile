"use client";

export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const response = await fetch(input, {
    ...init,
    cache: init?.cache ?? "no-store",
  });
  const url = typeof input === "string" ? input : "";
  if (
    response.status === 401 &&
    url.startsWith("/api/") &&
    !url.startsWith("/api/auth/login") &&
    !url.startsWith("/api/auth/setup")
  ) {
    window.dispatchEvent(new CustomEvent("cer-auth-expired"));
  }
  return response;
}
