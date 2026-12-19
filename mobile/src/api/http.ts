/**
 * Client REST + WebSocket du backend Django (§15).
 * - Jeton d'accès 15 min, rafraîchissement 30 jours rotatif (une seule requête de
 *   rafraîchissement à la fois, les appels en attente sont rejoués).
 * - Erreurs au format {"code","message","fields"} ; 429 + Retry-After.
 * - WebSocket : DÉCISION D-03 — le jeton JWT ne passe plus dans l'URL. Le client obtient
 *   un ticket à usage unique (30 s) via POST /realtime/ticket/ puis ouvre
 *   wss://api.asebem.ma/ws/?ticket=… . Le serveur invalide le ticket à la première
 *   utilisation. Reconnexion avec backoff exponentiel.
 */
import type { Api, RealtimeEvent, Tokens } from './contract';
import { ApiException } from './contract';
import { isTokenExpiring, normalizeMatricule } from '../domain/auth';

type Json = Record<string, unknown> | unknown[];

export class HttpApi implements Partial<Api> {
  private tokens: Tokens | null = null;
  private refreshing: Promise<Tokens> | null = null;
  private unauthorizedCb: (() => void) | null = null;
  private onTokensRefreshed: ((t: Tokens) => void) | null = null;

  private ws: WebSocket | null = null;
  private wsHandlers = new Set<(e: RealtimeEvent) => void>();
  private wsSubscriptions = new Set<string>();
  private wsRetry = 0;
  private wsClosedByUser = false;

  constructor(private baseUrl: string, private wsUrl: string) {}

  setTokens(t: Tokens | null) {
    this.tokens = t;
  }
  onUnauthorized(cb: () => void) {
    this.unauthorizedCb = cb;
  }
  onRefresh(cb: (t: Tokens) => void) {
    this.onTokensRefreshed = cb;
  }

  // --- Cœur HTTP -----------------------------------------------------------

  private async refresh(): Promise<Tokens> {
    if (!this.tokens) throw new ApiException('not_authenticated', 'Session expirée.', undefined, undefined, 401);
    if (!this.refreshing) {
      const refresh = this.tokens.refresh;
      this.refreshing = fetch(`${this.baseUrl}/auth/token/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      })
        .then(async (r) => {
          if (!r.ok) throw new ApiException('session_expired', 'Session expirée.', undefined, undefined, r.status);
          const data = (await r.json()) as { access: string; refresh?: string };
          const t = { access: data.access, refresh: data.refresh ?? refresh };
          this.tokens = t;
          this.onTokensRefreshed?.(t);
          return t;
        })
        .finally(() => {
          this.refreshing = null;
        });
    }
    return this.refreshing;
  }

  async request<T>(method: string, path: string, body?: Json | FormData, opts: { auth?: boolean; retried?: boolean } = {}): Promise<T> {
    const auth = opts.auth !== false;
    if (auth && this.tokens && isTokenExpiring(this.tokens.access, Date.now())) {
      await this.refresh().catch(() => undefined);
    }
    const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': 'fr' };
    if (!(body instanceof FormData) && body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth && this.tokens) headers.Authorization = `Bearer ${this.tokens.access}`;

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      });
    } catch {
      throw new ApiException('network', 'Connexion impossible. Vérifiez votre réseau.');
    }

    if (res.status === 401 && auth && !opts.retried && this.tokens) {
      try {
        await this.refresh();
        return this.request<T>(method, path, body, { ...opts, retried: true });
      } catch {
        this.unauthorizedCb?.();
        throw new ApiException('session_expired', 'Session expirée, reconnectez-vous.', undefined, undefined, 401);
      }
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    const data = text ? JSON.parse(text) : undefined;
    if (!res.ok) {
      const retryAfter = Number(res.headers.get('Retry-After') ?? '') || undefined;
      throw new ApiException(
        data?.code ?? `http_${res.status}`,
        data?.message ?? (res.status === 429 ? 'Trop de tentatives, réessayez plus tard.' : 'Une erreur est survenue.'),
        data?.fields,
        retryAfter,
        res.status,
      );
    }
    return data as T;
  }

  get = <T>(p: string) => this.request<T>('GET', p);
  post = <T>(p: string, b?: Json | FormData, auth = true) => this.request<T>('POST', p, b ?? {}, { auth });
  patch = <T>(p: string, b: Json) => this.request<T>('PATCH', p, b);
  del = <T>(p: string) => this.request<T>('DELETE', p);

  // --- Exemples de routes (le reste est câblé de la même façon dans createHttpApi) ---

  login(matricule: string, password: string) {
    const m = normalizeMatricule(matricule) ?? matricule;
    return this.post<{ kind: 'ok'; tokens: Tokens } | { kind: 'two_factor'; challengeId: string; maskedEmail: string }>(
      '/auth/login/', { matricule: m, password }, false,
    );
  }

  /** Réponse IA en Server-Sent Events via XHR (fetch ne lit pas les flux dans React Native). */
  streamSSE(path: string, body: Json, onEvent: (event: string, data: string) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${this.baseUrl}${path}`);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('Accept', 'text/event-stream');
      if (this.tokens) xhr.setRequestHeader('Authorization', `Bearer ${this.tokens.access}`);
      let seen = 0;
      let buffer = '';
      const flush = () => {
        buffer += xhr.responseText.slice(seen);
        seen = xhr.responseText.length;
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';
        for (const block of blocks) {
          let event = 'message';
          const data: string[] = [];
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) event = line.slice(6).trim();
            else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
          }
          onEvent(event, data.join('\n'));
        }
      };
      xhr.onprogress = flush;
      xhr.onload = () => {
        flush();
        if (xhr.status >= 400) {
          try {
            const e = JSON.parse(xhr.responseText);
            reject(new ApiException(e.code, e.message, e.fields, undefined, xhr.status));
          } catch {
            reject(new ApiException(`http_${xhr.status}`, 'Une erreur est survenue.'));
          }
        } else resolve();
      };
      xhr.onerror = () => reject(new ApiException('network', 'Connexion impossible.'));
      xhr.send(JSON.stringify(body));
    });
  }

  // --- WebSocket -----------------------------------------------------------

  connectRealtime(onEvent: (e: RealtimeEvent) => void): () => void {
    this.wsHandlers.add(onEvent);
    this.wsClosedByUser = false;
    if (!this.ws) void this.openSocket();
    return () => {
      this.wsHandlers.delete(onEvent);
      if (this.wsHandlers.size === 0) {
        this.wsClosedByUser = true;
        this.ws?.close();
        this.ws = null;
      }
    };
  }

  private async openSocket() {
    try {
      const { ticket } = await this.post<{ ticket: string }>('/realtime/ticket/');
      const ws = new WebSocket(`${this.wsUrl}?ticket=${encodeURIComponent(ticket)}`);
      this.ws = ws;
      ws.onopen = () => {
        this.wsRetry = 0;
        for (const s of this.wsSubscriptions) ws.send(s);
      };
      ws.onmessage = (ev) => {
        try {
          const evt = JSON.parse(String(ev.data)) as RealtimeEvent;
          this.wsHandlers.forEach((h) => h(evt));
        } catch {
          /* message ignoré */
        }
      };
      ws.onclose = () => {
        this.ws = null;
        if (!this.wsClosedByUser) this.scheduleReconnect();
      };
      ws.onerror = () => ws.close();
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    const delay = Math.min(30_000, 1000 * 2 ** this.wsRetry++) + Math.random() * 500;
    setTimeout(() => {
      if (!this.wsClosedByUser && this.wsHandlers.size) void this.openSocket();
    }, delay);
  }

  private wsSend(type: string, data: object) {
    const frame = JSON.stringify({ type, data });
    if (type === 'subscribe') this.wsSubscriptions.add(frame);
    if (this.ws?.readyState === 1) this.ws.send(frame);
  }

  subscribe(t: { channelId?: string; conversationId?: string }) {
    this.wsSend('subscribe', { channel_id: t.channelId, conversation_id: t.conversationId });
  }
  unsubscribe(t: { channelId?: string; conversationId?: string }) {
    const sub = JSON.stringify({ type: 'subscribe', data: { channel_id: t.channelId, conversation_id: t.conversationId } });
    this.wsSubscriptions.delete(sub);
    this.wsSend('unsubscribe', { channel_id: t.channelId, conversation_id: t.conversationId });
  }
  sendTyping(targetId: string) {
    this.wsSend('typing', { target: targetId });
  }
}
