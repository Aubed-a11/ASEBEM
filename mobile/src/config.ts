/**
 * Configuration par variables d'environnement Expo (préfixe EXPO_PUBLIC_).
 *   EXPO_PUBLIC_API_MODE=mock | http     (mock par défaut : backend simulé intégré)
 *   EXPO_PUBLIC_API_URL=https://api.asebem.ma/api/v1
 *   EXPO_PUBLIC_WS_URL=wss://api.asebem.ma/ws/
 */
export const config = {
  apiMode: (process.env.EXPO_PUBLIC_API_MODE ?? 'mock') as 'mock' | 'http',
  apiUrl: process.env.EXPO_PUBLIC_API_URL ?? 'https://api.asebem.ma/api/v1',
  wsUrl: process.env.EXPO_PUBLIC_WS_URL ?? 'wss://api.asebem.ma/ws/',
};
