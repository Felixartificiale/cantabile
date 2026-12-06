"use client";

import {
  Cloud,
  Database,
  Download,
  HardDrive,
  KeyRound,
  LoaderCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  UserCog,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AppRole, SessionUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/auth";
import { apiFetch } from "@/lib/client-api";
import { ImportDataCard } from "./import-data-card";
import { Modal } from "./modal";

type ManagedUser = {
  id: string;
  username: string;
  displayName: string;
  role: AppRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

type UserForm = {
  username: string;
  displayName: string;
  password: string;
  role: AppRole;
  active: boolean;
};

const emptyForm: UserForm = {
  username: "",
  displayName: "",
  password: "",
  role: "operator",
  active: true,
};

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10";

export function SettingsPanel({
  currentUser,
  onNotify,
}: {
  currentUser: SessionUser;
  onNotify: (message: string, type?: "success" | "error") => void;
}) {
  const isAdmin = currentUser.role === "admin";
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(isAdmin);
  const [localMode, setLocalMode] = useState(false);
  const [storageMode, setStorageMode] = useState("postgres");
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [userForm, setUserForm] = useState<UserForm>(emptyForm);
  const [userError, setUserError] = useState("");
  const [savingUser, setSavingUser] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [backupFile, setBackupFile] = useState<File | null>(null);
  const [backupPassword, setBackupPassword] = useState("");
  const [restoreConfirmed, setRestoreConfirmed] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState("");
  const [downloading, setDownloading] = useState(false);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    try {
      const response = await apiFetch("/api/users");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Caricamento non riuscito.");
      setUsers(data);
    } catch (caught) {
      onNotify(
        caught instanceof Error ? caught.message : "Caricamento non riuscito.",
        "error",
      );
    } finally {
      setLoadingUsers(false);
    }
  }, [isAdmin, onNotify]);

  useEffect(() => {
    void loadUsers();
    void fetch("/api/auth/status", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        setLocalMode(Boolean(data.localMode));
        setStorageMode(data.storageMode || "postgres");
      })
      .catch(() => undefined);
  }, [loadUsers]);

  function openAddUser() {
    setEditingUser(null);
    setUserForm(emptyForm);
    setUserError("");
    setUserModalOpen(true);
  }

  function openEditUser(user: ManagedUser) {
    setEditingUser(user);
    setUserForm({
      username: user.username,
      displayName: user.displayName,
      password: "",
      role: user.role,
      active: user.active,
    });
    setUserError("");
    setUserModalOpen(true);
  }

  async function saveUser(event: FormEvent) {
    event.preventDefault();
    setSavingUser(true);
    setUserError("");
    try {
      const response = await apiFetch(
        editingUser ? `/api/users/${editingUser.id}` : "/api/users",
        {
          method: editingUser ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(userForm),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Salvataggio non riuscito.");
      if (editingUser) {
        setUsers((current) =>
          current.map((user) => (user.id === data.id ? data : user)),
        );
      } else {
        setUsers((current) =>
          [...current, data].sort((a, b) => a.username.localeCompare(b.username)),
        );
      }
      setUserModalOpen(false);
      onNotify(
        editingUser ? "Account aggiornato." : "Nuovo account creato.",
      );
    } catch (caught) {
      setUserError(
        caught instanceof Error ? caught.message : "Salvataggio non riuscito.",
      );
    } finally {
      setSavingUser(false);
    }
  }

  async function deleteUser(user: ManagedUser) {
    if (
      !window.confirm(
        `Eliminare l’account ${user.displayName} (${user.username})? L’operazione non elimina soci o riparti.`,
      )
    ) {
      return;
    }
    try {
      const response = await apiFetch(`/api/users/${user.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Eliminazione non riuscita.");
      setUsers((current) => current.filter((item) => item.id !== user.id));
      onNotify("Account eliminato.");
    } catch (caught) {
      onNotify(
        caught instanceof Error ? caught.message : "Eliminazione non riuscita.",
        "error",
      );
    }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError("");
    if (newPassword !== confirmPassword) {
      setPasswordError("Le due nuove password non coincidono.");
      return;
    }
    setChangingPassword(true);
    try {
      const response = await apiFetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Aggiornamento non riuscito.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onNotify("Password aggiornata correttamente.");
    } catch (caught) {
      setPasswordError(
        caught instanceof Error ? caught.message : "Aggiornamento non riuscito.",
      );
    } finally {
      setChangingPassword(false);
    }
  }

  async function downloadBackup() {
    setDownloading(true);
    try {
      const response = await fetch("/api/backup/export");
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Download non riuscito.");
      }
      const blob = await response.blob();
      const disposition = response.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = match?.[1] || `backup-cer-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      onNotify("Backup scaricato. Conservalo in un luogo sicuro.");
    } catch (caught) {
      onNotify(
        caught instanceof Error ? caught.message : "Download non riuscito.",
        "error",
      );
    } finally {
      setDownloading(false);
    }
  }

  async function restoreBackup(event: FormEvent) {
    event.preventDefault();
    setRestoreError("");
    if (!backupFile) {
      setRestoreError("Seleziona il file di backup JSON.");
      return;
    }
    if (!restoreConfirmed) {
      setRestoreError(
        "Conferma di aver compreso che il ripristino sostituisce i dati attuali.",
      );
      return;
    }
    setRestoring(true);
    try {
      const formData = new FormData();
      formData.append("file", backupFile);
      formData.append("currentPassword", backupPassword);
      const response = await fetch("/api/backup/import", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Ripristino non riuscito.");
      window.alert(
        `Backup ripristinato: ${data.counts.members} soci, ${data.counts.distributions} riparti e ${data.counts.users} account. Accedi ora con le credenziali presenti nel backup.`,
      );
      window.location.reload();
    } catch (caught) {
      setRestoreError(
        caught instanceof Error ? caught.message : "Ripristino non riuscito.",
      );
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div className="space-y-7">
      <div>
        <p className="text-sm font-medium text-emerald-700">Configurazione</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">
          Impostazioni e accesso
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          Gestisci le persone che possono entrare, proteggi il tuo account e
          scarica una copia completa del database.
        </p>
      </div>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.035)] md:col-span-2">
          <div className="flex items-start gap-4">
            <span className="rounded-2xl bg-emerald-50 p-3 text-emerald-700">
              {localMode ? <HardDrive size={22} /> : <Cloud size={22} />}
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Modalità di funzionamento
              </p>
              <h2 className="mt-1 font-semibold text-slate-950">
                {localMode
                  ? "PC offline · database locale"
                  : "Online · PostgreSQL"}
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">
                {localMode
                  ? "I salvataggi restano nella cartella data/pglite di questa applicazione. Per spostare tutto su un altro PC, scarica un backup e ripristinalo sulla nuova installazione."
                  : "I dati sono salvati nel database PostgreSQL collegato. Scarica periodicamente un backup per conservarne una copia portabile."}
              </p>
            </div>
          </div>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-[0_8px_30px_rgba(15,23,42,0.035)]">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
            Account collegato
          </p>
          <p className="mt-2 font-semibold text-slate-900">
            {currentUser.displayName}
          </p>
          <p className="mt-1 text-xs text-slate-400">@{currentUser.username}</p>
          <span className="mt-3 inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
            {ROLE_LABELS[currentUser.role]}
          </span>
        </div>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
        <div className="space-y-6">
          {isAdmin ? (
            <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_8px_30px_rgba(15,23,42,0.035)]">
              <div className="flex flex-col gap-4 border-b border-slate-100 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="rounded-xl bg-slate-100 p-2 text-slate-500">
                    <Users size={19} />
                  </span>
                  <div>
                    <h2 className="font-semibold text-slate-950">
                      Account dell’associazione
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Disattiva chi non deve più accedere, senza perdere i dati.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openAddUser}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900"
                >
                  <Plus size={17} /> Nuovo account
                </button>
              </div>

              {loadingUsers ? (
                <div className="px-6 py-12 text-center">
                  <LoaderCircle className="mx-auto animate-spin text-emerald-700" size={24} />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/60 text-xs uppercase tracking-wide text-slate-400">
                        <th className="px-6 py-3.5 font-medium">Persona</th>
                        <th className="px-4 py-3.5 font-medium">Ruolo</th>
                        <th className="px-4 py-3.5 font-medium">Stato</th>
                        <th className="px-6 py-3.5 text-right font-medium">Azioni</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {users.map((user) => (
                        <tr key={user.id} className="hover:bg-slate-50/60">
                          <td className="px-6 py-4">
                            <p className="text-sm font-medium text-slate-800">
                              {user.displayName}
                              {user.id === currentUser.id ? (
                                <span className="ml-2 text-xs font-normal text-emerald-600">
                                  (tu)
                                </span>
                              ) : null}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-400">
                              @{user.username}
                            </p>
                          </td>
                          <td className="px-4 py-4">
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                              {ROLE_LABELS[user.role]}
                            </span>
                          </td>
                          <td className="px-4 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                user.active ? "text-emerald-700" : "text-slate-400"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  user.active ? "bg-emerald-500" : "bg-slate-300"
                                }`}
                              />
                              {user.active ? "Attivo" : "Disattivato"}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openEditUser(user)}
                                className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              >
                                Modifica
                              </button>
                              <button
                                type="button"
                                disabled={user.id === currentUser.id}
                                onClick={() => void deleteUser(user)}
                                className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"
                                aria-label={`Elimina ${user.displayName}`}
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : null}

          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.035)] sm:p-7">
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-slate-100 p-2 text-slate-500">
                <KeyRound size={19} />
              </span>
              <div>
                <h2 className="font-semibold text-slate-950">La tua password</h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Aggiornala periodicamente o quando cambia il responsabile.
                </p>
              </div>
            </div>
            <form onSubmit={changePassword} className="mt-6 grid gap-4 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Password attuale
                </span>
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  className={inputClass}
                />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Nuova password
                </span>
                <input
                  required
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  className={inputClass}
                  placeholder="Minimo 10 caratteri"
                />
              </label>
              <label>
                <span className="mb-1.5 block text-sm font-medium text-slate-700">
                  Conferma nuova password
                </span>
                <input
                  required
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className={inputClass}
                />
              </label>
              {passwordError ? (
                <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-2">
                  {passwordError}
                </p>
              ) : null}
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
                >
                  {changingPassword ? (
                    <LoaderCircle className="animate-spin" size={17} />
                  ) : (
                    <KeyRound size={17} />
                  )}
                  Aggiorna password
                </button>
              </div>
            </form>
          </section>
        </div>

        <aside className="space-y-6">
          <ImportDataCard onNotify={onNotify} />
          {isAdmin ? (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.035)]">
              <div className="flex items-center gap-3">
                <span className="rounded-xl bg-emerald-50 p-2 text-emerald-700">
                  <Database size={19} />
                </span>
                <div>
                  <h2 className="font-semibold text-slate-950">
                    Backup del database
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Soci, riparti, quote e account in un solo file.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void downloadBackup()}
                disabled={downloading}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
              >
                {downloading ? (
                  <LoaderCircle className="animate-spin" size={17} />
                ) : (
                  <Download size={17} />
                )}
                {downloading ? "Preparazione…" : "Scarica backup completo"}
              </button>
              <p className="mt-3 text-xs leading-5 text-slate-400">
                Il file JSON contiene anche gli account con le password protette
                da hash. Non contiene password in chiaro: conservalo comunque in
                modo riservato.
              </p>

              <form onSubmit={restoreBackup} className="mt-6 border-t border-slate-100 pt-6">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <RefreshCw size={16} /> Ripristina un backup
                </h3>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  Sostituisce soci, riparti, quote e account con quelli del file.
                  Dopo il ripristino dovrai accedere con le credenziali del
                  backup.
                </p>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={(event) =>
                    setBackupFile(event.target.files?.[0] ?? null)
                  }
                  className="mt-4 block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-200"
                />
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  value={backupPassword}
                  onChange={(event) => setBackupPassword(event.target.value)}
                  className={`${inputClass} mt-3`}
                  placeholder="La tua password amministratore"
                />
                <label className="mt-3 flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={restoreConfirmed}
                    onChange={(event) => setRestoreConfirmed(event.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-emerald-700"
                  />
                  <span className="text-xs leading-5 text-slate-500">
                    Ho compreso che i dati attuali saranno sostituiti.
                  </span>
                </label>
                {restoreError ? (
                  <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                    {restoreError}
                  </p>
                ) : null}
                <button
                  type="submit"
                  disabled={restoring}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-5 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                >
                  {restoring ? (
                    <LoaderCircle className="animate-spin" size={17} />
                  ) : (
                    <Upload size={17} />
                  )}
                  {restoring ? "Ripristino…" : "Ripristina backup"}
                </button>
              </form>
            </section>
          ) : (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 text-sm leading-6 text-slate-500">
              <ShieldCheck className="text-emerald-700" size={22} />
              <p className="mt-3">
                Gli account e i backup sono gestiti dagli amministratori. Puoi
                comunque aggiornare la tua password in questa pagina.
              </p>
            </section>
          )}

          <section className="rounded-3xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-3">
              <UserCog className="text-slate-400" size={20} />
              <h3 className="text-sm font-semibold text-slate-800">
                Passaggio di consegne
              </h3>
            </div>
            <ol className="mt-4 space-y-3 text-xs leading-5 text-slate-500">
              <li>1. Crea un account per la nuova persona.</li>
              <li>2. Verifica che riesca ad accedere.</li>
              <li>3. Disattiva o elimina il vecchio account.</li>
              <li>4. Scarica un backup aggiornato e conservalo.</li>
            </ol>
          </section>
        </aside>
      </div>

      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? "Modifica account" : "Nuovo account"}
        description="Gli amministratori gestiscono account e backup; gli operatori possono lavorare su soci e riparti."
      >
        <form onSubmit={saveUser} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Nome e cognome
              </span>
              <input
                required
                minLength={2}
                value={userForm.displayName}
                onChange={(event) =>
                  setUserForm({ ...userForm, displayName: event.target.value })
                }
                className={inputClass}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Nome utente
              </span>
              <input
                required
                disabled={Boolean(editingUser)}
                autoCapitalize="none"
                value={userForm.username}
                onChange={(event) =>
                  setUserForm({ ...userForm, username: event.target.value })
                }
                className={`${inputClass} disabled:bg-slate-50 disabled:text-slate-400`}
                placeholder="nome.cognome"
              />
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                Ruolo
              </span>
              <select
                value={userForm.role}
                onChange={(event) =>
                  setUserForm({
                    ...userForm,
                    role: event.target.value as AppRole,
                  })
                }
                className={inputClass}
              >
                <option value="operator">Operatore</option>
                <option value="admin">Amministratore</option>
              </select>
            </label>
            <label>
              <span className="mb-1.5 block text-sm font-medium text-slate-700">
                {editingUser ? "Nuova password (facoltativa)" : "Password iniziale"}
              </span>
              <input
                required={!editingUser}
                type="password"
                autoComplete="new-password"
                value={userForm.password}
                onChange={(event) =>
                  setUserForm({ ...userForm, password: event.target.value })
                }
                className={inputClass}
                placeholder={editingUser ? "Lascia vuoto per non cambiarla" : "Minimo 10 caratteri"}
              />
            </label>
          </div>
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <input
              type="checkbox"
              checked={userForm.active}
              disabled={editingUser?.id === currentUser.id}
              onChange={(event) =>
                setUserForm({ ...userForm, active: event.target.checked })
              }
              className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-emerald-700"
            />
            <span>
              <span className="block text-sm font-medium text-slate-800">
                Account attivo
              </span>
              <span className="mt-0.5 block text-xs leading-5 text-slate-500">
                Se disattivato, la persona non potrà più accedere.
              </span>
            </span>
          </label>
          {userError ? (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {userError}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setUserModalOpen(false)}
              className="rounded-xl px-5 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={savingUser}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
            >
              {savingUser ? <LoaderCircle className="animate-spin" size={17} /> : null}
              {editingUser ? "Salva modifiche" : "Crea account"}
            </button>
          </div>
        </form>
      </Modal>

      <p className="text-xs text-slate-400">
        Modalità database: {storageMode === "pglite" ? "PGlite locale" : "PostgreSQL"}.
      </p>
    </div>
  );
}