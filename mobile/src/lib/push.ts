/**
 * Notifications push (§3, §13) : obtient le jeton FCM du téléphone et l'enregistre auprès
 * du service notifications. Le module natif Firebase n'existe que dans un build de
 * développement ou de production (pas dans Expo Go) : il est chargé seulement s'il est là.
 */
import { PermissionsAndroid, Platform } from 'react-native';
import { api, isDemo } from '../api';

type MessagingModule = typeof import('@react-native-firebase/messaging');

let currentToken: string | null = null;
let unsubscribeRefresh: (() => void) | null = null;

function loadMessaging(): MessagingModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-firebase/messaging') as MessagingModule;
  } catch {
    return null; // Expo Go ou build sans Firebase : pas de push
  }
}

async function androidPermission(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return true;
  const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  return res === PermissionsAndroid.RESULTS.GRANTED;
}

/** À appeler après chaque connexion réussie. Ne bloque jamais la connexion en cas d'échec. */
export async function registerPushToken(): Promise<'registered' | 'denied' | 'unavailable'> {
  if (isDemo) return 'unavailable';
  const m = loadMessaging();
  if (!m) return 'unavailable';
  try {
    const messaging = m.getMessaging();
    const status = await m.requestPermission(messaging);
    const allowed = status === m.AuthorizationStatus.AUTHORIZED || status === m.AuthorizationStatus.PROVISIONAL;
    if (!allowed || !(await androidPermission())) return 'denied';

    const token = await m.getToken(messaging);
    await api.registerPushToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
    currentToken = token;

    // FCM peut changer le jeton (réinstallation, restauration) : on réenregistre aussitôt
    unsubscribeRefresh?.();
    unsubscribeRefresh = m.onTokenRefresh(messaging, (fresh) => {
      currentToken = fresh;
      void api.registerPushToken(fresh, Platform.OS === 'ios' ? 'ios' : 'android').catch(() => undefined);
    });
    return 'registered';
  } catch {
    return 'unavailable';
  }
}

/** À appeler à la déconnexion : le téléphone ne reçoit plus les notifications de ce compte. */
export async function unregisterPushToken(): Promise<void> {
  unsubscribeRefresh?.();
  unsubscribeRefresh = null;
  if (!currentToken) return;
  const token = currentToken;
  currentToken = null;
  try {
    await api.unregisterPushToken(token);
    const m = loadMessaging();
    if (m) await m.deleteToken(m.getMessaging());
  } catch {
    // le jeton sera de toute façon purgé par le serveur quand FCM le déclarera invalide
  }
}

/** Notification reçue pendant que l'app est ouverte : on rafraîchit l'écran au lieu d'afficher une bannière. */
export function onForegroundPush(handler: () => void): () => void {
  if (isDemo) return () => undefined;
  const m = loadMessaging();
  if (!m) return () => undefined;
  return m.onMessage(m.getMessaging(), async () => handler());
}
