import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { ApiException, api, type RealtimeEvent } from '../api';

/** Affiche une erreur d'API de façon lisible (le message vient du serveur, en français). */
export function showError(e: unknown, title = 'Action impossible') {
  const msg = e instanceof Error ? e.message : 'Une erreur est survenue.';
  const extra = e instanceof ApiException && e.retryAfterSec ? `\n\nRéessayez dans ${e.retryAfterSec} s.` : '';
  Alert.alert(title, msg + extra);
}

/** Abonnement aux événements temps réel (WebSocket) pendant la durée de vie de l'écran. */
export function useRealtime(handler: (e: RealtimeEvent) => void, target?: { channelId?: string; conversationId?: string }) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const off = api.connectRealtime((e) => ref.current(e));
    if (target) api.subscribe(target);
    return () => {
      if (target) api.unsubscribe(target);
      off();
    };
  }, [target?.channelId, target?.conversationId]);
}

/** Intervalle déclaratif (rotation du QR, minuteurs de jeu). */
export function useInterval(cb: () => void, ms: number | null) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    if (ms === null) return;
    const id = setInterval(() => ref.current(), ms);
    return () => clearInterval(id);
  }, [ms]);
}
