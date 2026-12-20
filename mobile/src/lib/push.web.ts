/** Notifications push : réservées aux applications mobiles. Dans le navigateur, rien à faire. */
export async function registerPushToken(): Promise<'registered' | 'denied' | 'unavailable'> {
  return 'unavailable';
}
export async function unregisterPushToken(): Promise<void> {}
export function onForegroundPush(_handler: () => void): () => void {
  return () => undefined;
}
