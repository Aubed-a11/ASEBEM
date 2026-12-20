/**
 * Câblage complet du contrat Api sur les routes REST du cahier (§15), servies par les
 * microservices Spring Boot derrière la passerelle. Le backend parle camelCase ; la
 * conversion d'entrée reste en place pour tolérer un service qui répondrait en snake_case.
 */
import type { Api, LoginResult, Tokens } from './contract';
import { HttpApi } from './http';
import { normalizeMatricule } from '../domain/auth';

const toCamel = (s: string) => s.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());

function convertKeys(v: unknown, fn: (s: string) => string): unknown {
  if (Array.isArray(v)) return v.map((x) => convertKeys(x, fn));
  if (v && typeof v === 'object' && !(v instanceof FormData)) {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [fn(k), convertKeys(x, fn)]));
  }
  return v;
}
const camel = <T>(v: unknown) => convertKeys(v, toCamel) as T;
const snake = (v: unknown) => v as Record<string, unknown>;

export function createHttpApi(baseUrl: string, wsUrl: string): Api {
  const h = new HttpApi(baseUrl, wsUrl);
  const get = async <T>(p: string) => camel<T>(await h.get(p));
  const post = async <T>(p: string, b: unknown = {}, auth = true) => camel<T>(await h.post(p, snake(b), auth));
  const patch = async <T>(p: string, b: unknown) => camel<T>(await h.patch(p, snake(b)));
  const del = async <T>(p: string) => camel<T>(await h.del(p));
  const m = (x: string) => normalizeMatricule(x) ?? x.trim().toUpperCase();
  const q = (o: Record<string, string | null | undefined>) => {
    const s = Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`).join('&');
    return s ? `?${s}` : '';
  };

  const api: Api = {
    setTokens: (t) => h.setTokens(t),
    onUnauthorized: (cb) => h.onUnauthorized(cb),

    login: (matricule, password) => post<LoginResult>('/auth/login/', { matricule: m(matricule), password }, false),
    verifyTwoFactor: (challengeId, code) => post<Tokens>('/auth/2fa/verify/', { challengeId, code }, false),
    activateRequest: (matricule) => post('/auth/activate/request/', { matricule: m(matricule) }, false),
    activateConfirm: (matricule, code, password) => post<Tokens>('/auth/activate/confirm/', { matricule: m(matricule), code, password }, false),
    register: (input) => post('/auth/register/', input, false),
    registerConfirm: (registrationId, code, password) => post<Tokens>('/auth/register/confirm/', { registrationId, code, password }, false),
    passwordResetRequest: (matricule) => post('/auth/password/reset/request/', { matricule: m(matricule) }, false),
    passwordResetConfirm: (matricule, code, password) => post('/auth/password/reset/confirm/', { matricule: m(matricule), code, password }, false),
    logout: (refresh) => post('/auth/logout/', { refresh }),

    getCharter: () => get('/charter/current/'),
    acceptCharter: (version) => post('/charter/accept/', { version }),

    getMe: async () => {
      // Le profil vient de deux services : identité (compte, rôles, charte) et membres (dossier)
      const [user, member] = await Promise.all([get<Record<string, unknown>>('/auth/me/'), get<Record<string, unknown>>('/members/me/')]);
      return {
        user: {
          id: user.id, matricule: user.matricule || null, email: user.email, twoFactorEnabled: user.twoFactorEnabled,
          charterVersionAccepted: user.charterVersionAccepted || null, charterAcceptedAt: null,
          roles: ((user.roles as string[]) ?? ['member']).map((role) => ({ role, sectionId: null })),
        },
        member: {
          ...member,
          privacy: { phoneVisibleTo: 'nobody', emailVisibleTo: 'nobody', readReceipts: true, showOnline: true, hideNameInLeaderboards: false },
          badges: [], clubs: [], phone: '', arrivalDate: '',
        },
        sanction: null,
        accountCreatedAt: '',
      } as never;
    },
    updateMe: (p) => patch('/members/me/', p),
    listSections: () => get('/sections/'),
    getMembership: async () => {
      const m = await get<{ status: string; adhesionSettled: boolean; validUntil: string | null; due: { code: string; amount: number | string }[] }>('/memberships/me/');
      return {
        status: m.status,
        adhesion: m.adhesionSettled ? { memberId: '', paidAt: 'reglee', waived: false } : null,
        memberships: [],
        validUntil: m.validUntil,
        due: m.due.map((d) => ({ code: d.code, amount: Number(d.amount).toFixed(2) })),
      } as never;
    },
    getProducts: () => get('/products/'),
    initiatePayment: (products, method) => post('/payments/initiate/', { products, method: method.toUpperCase() }),
    // Flux signé (§4) : le fichier part directement vers le stockage, puis sa clé est confirmée ici
    uploadProof: async (paymentId, file) => {
      const { uploadUrl, fileKey } = await post<{ uploadUrl: string; fileKey: string }>('/media/upload-url/', { name: file.name, mimeType: file.mimeType, size: file.size });
      await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.mimeType }, body: await (await fetch(file.uri)).blob() });
      return post(`/payments/${paymentId}/proofs/`, { fileKey });
    },
    listPayments: () => get('/payments/me/'),
    listReceipts: () => get('/receipts/me/'),
    receiptPdfUrl: async (id) => (await get<{ url: string }>(`/receipts/${id}/pdf/`)).url,
    getCard: () => get('/member-cards/me/'),
    getQr: () => get('/member-cards/me/qr/'),
    getOfflineQr: () => get('/member-cards/me/qr/?offline=1'),
    getMemberByMatricule: (matricule) => get(`/members/${encodeURIComponent(m(matricule))}/`),

    listChannels: () => get('/channels/'),
    followChannel: async (id, follow) => {
      if (follow) await post(`/channels/${id}/follow/`);
      else await del(`/channels/${id}/follow/`);
    },
    getChannelMessages: (id, cursor) => get(`/channels/${id}/messages/${q({ cursor })}`),
    sendChannelMessage: (id, input) => post(`/channels/${id}/messages/`, input),
    editMessage: (id, body) => patch(`/messages/${id}/`, { body }),
    deleteMessage: (id) => del(`/messages/${id}/`),
    toggleReaction: (id, emoji) => post(`/messages/${id}/reactions/`, { emoji }),
    pinMessage: (id, pinned) => post(`/messages/${id}/pin/`, { pinned }),
    votePoll: (pollId, optionId) => post(`/polls/${pollId}/vote/`, { optionId }),
    markChannelRead: (id) => post(`/channels/${id}/read/`),

    listConversations: () => get('/conversations/'),
    getConversationMessages: (id, cursor) => get(`/conversations/${id}/messages/${q({ cursor })}`),
    sendDirectMessage: (id, input) => post(`/conversations/${id}/messages/`, input),
    openDirectConversation: (userId) => post('/conversations/', { kind: 'direct', participantIds: [userId] }),
    createGroup: (title, userIds) => post('/conversations/', { kind: 'group', title, participantIds: userIds }),

    listContactRequests: () => get('/contacts/requests/'),
    sendContactRequest: (matricule, source) => post('/contacts/requests/', { matricule: m(matricule), source }),
    answerContactRequest: async (id, accept) => {
      await post(`/contacts/requests/${id}/${accept ? 'accept' : 'ignore'}/`);
    },
    listContacts: () => get('/contacts/'),
    block: async (userId, blocked) => {
      if (blocked) await post(`/blocks/${userId}/`);
      else await del(`/blocks/${userId}/`);
    },

    getFeed: (filter, cursor) => get(`/feed/${q({ filter, cursor })}`),
    createPost: (body, scope) => post('/posts/', { body, scope }),
    toggleLike: (id) => post(`/posts/${id}/like/`),
    getComments: (id) => get(`/posts/${id}/comments/`),
    addComment: (id, body, parentId) => post(`/posts/${id}/comments/`, { body, parentId }),

    listStories: () => get('/stories/'),
    createStory: (input) => post('/stories/', input),
    viewStory: async (id) => {
      await post(`/stories/${id}/view/`);
    },
    storyViewers: (id) => get(`/stories/${id}/viewers/`),

    search: (text, type) => get(`/search/${q({ q: text, type })}`),

    report: async (target, targetId, reason, comment) => {
      await post('/reports/', { targetType: target, targetId, reason, comment });
    },
    appeal: async (sanctionId, text) => {
      await post(`/moderation/actions/${sanctionId}/appeal/`, { text });
    },

    askAI: async (conversationId, question, onToken) => {
      let convId = conversationId;
      if (!convId) convId = (await post<{ id: string }>('/ai/conversations/', {})).id;
      let final: unknown = null;
      await h.streamSSE(`/ai/conversations/${convId}/messages/`, { content: question }, (event, data) => {
        if (event === 'token') onToken(JSON.parse(data).text);
        if (event === 'done') final = JSON.parse(data);
      });
      const done = camel<{ message: never; remaining: number }>(final);
      return { conversationId: convId, message: done.message, remaining: done.remaining };
    },
    summarizeChannel: async (id) => (await post<{ points: string[] }>(`/ai/channels/${id}/summary/`)).points,
    rateAI: async (id, rating) => {
      await post(`/ai/messages/${id}/rating/`, { rating });
    },
    translate: async (text, target) => (await post<{ text: string }>('/ai/translate/', { text, target })).text,

    getQuizToday: () => get('/games/quiz/today/'),
    answerQuiz: (session, questionId, choiceIndex, elapsedMs) => post(`/games/quiz/${session}/answer/`, { questionId, choiceIndex, elapsedMs }),
    startAdji: (opponent) =>
      opponent === 'random' ? post('/games/adji/matchmaking/') : post('/games/adji/invite/', { userId: opponent }),
    playAdji: (gameId, pit) => post(`/games/adji/${gameId}/move/`, { pit }),
    listMatches: () => get('/games/predictions/'),
    predict: (matchId, home, away) => post('/games/predictions/', { matchId, home, away }),
    leaderboard: (scope) => get(`/leaderboards/${q({ scope })}`),
    cityCup: () => get('/leaderboards/cities/'),
    myPoints: () => get('/points/me/'),

    listNotifications: () => get('/notifications/'),
    markNotificationsRead: async () => {
      await post('/notifications/read-all/');
    },
    listServiceRequests: () => get('/service-requests/'),
    createServiceRequest: (service, subject, body) => post('/service-requests/', { service, subject, body }),
    createSupportRequest: (input) => post('/support/', input),

    registerPushToken: async (token, platform) => {
      await post('/devices/push-token/', { token, platform });
    },
    unregisterPushToken: async (token) => {
      await del(`/devices/push-token/${q({ token })}`);
    },

    connectRealtime: (cb) => h.connectRealtime(cb),
    subscribe: (t) => h.subscribe(t),
    unsubscribe: (t) => h.unsubscribe(t),
    sendTyping: (id) => h.sendTyping(id),
  };
  return api;
}
