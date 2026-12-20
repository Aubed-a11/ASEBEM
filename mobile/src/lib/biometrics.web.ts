/** Pas de biométrie dans le navigateur : l'option n'est pas proposée. */
export const biometrics = {
  available: async () => false,
  authenticate: async (_promptMessage: string) => false,
};
