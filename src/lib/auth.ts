export type AppRole = "admin" | "operator";

export type SessionUser = {
  id: string;
  username: string;
  displayName: string;
  role: AppRole;
};

export type AuthStatus = {
  authenticated: boolean;
  needsSetup: boolean;
  setupAllowed: boolean;
  user: SessionUser | null;
  storageMode: "postgres" | "pglite";
  localMode: boolean;
  error?: string;
};

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Amministratore",
  operator: "Operatore",
};