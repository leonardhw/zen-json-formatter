export const REMEMBER_PASTES_STORAGE_KEY = "zen-json-formatter.rememberPastes";

interface PreferenceStorage { getItem(key: string): string | null; setItem(key: string, value: string): void; }

export function readRememberPastes(storage: PreferenceStorage = localStorage): boolean {
  try { return storage.getItem(REMEMBER_PASTES_STORAGE_KEY) === "true"; }
  catch { return false; }
}

export function writeRememberPastes(remember: boolean, storage: PreferenceStorage = localStorage): void {
  try { storage.setItem(REMEMBER_PASTES_STORAGE_KEY, String(remember)); }
  catch { /* the choice still applies until the popup closes */ }
}
