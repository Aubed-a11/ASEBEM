/**
 * Version navigateur : localStorage, faute de coffre système. Les jetons d'accès restent
 * courts (rafraîchis par le serveur) et sont effacés à la déconnexion.
 */
function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback; // navigation privée ou stockage désactivé
  }
}

export const storage = {
  get: async (key: string) => safe(() => window.localStorage.getItem(key), null),
  set: async (key: string, value: string) => safe(() => window.localStorage.setItem(key, value), undefined),
  remove: async (key: string) => safe(() => window.localStorage.removeItem(key), undefined),
};
