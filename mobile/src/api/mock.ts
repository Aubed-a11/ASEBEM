/**
 * Backend simulé en mémoire. Il applique la logique métier du dossier domain/ comme le
 * ferait le serveur Django, pour que l'application soit utilisable sans backend
 * (démo, développement des écrans, tests de bout en bout).
 *
 * Comptes de démonstration (mot de passe : Cotonou2026!, code e-mail : 123456) :
 *   ASEBEM-2026-0142  Aïcha, Rabat, à jour
 *   ASEBEM-2025-0087  Rodrigue, Casablanca, en retard (écrit seulement dans #général et en MP)
 *   ASEBEM-2024-0031  Koffi, Fès, compte à activer (« Activer mon compte »)
 *   ASEBEM-2023-0001  Président, double authentification (code 123456)
 */
import type {
  Api, Charter, LoginResult, Me, MembershipOverview, Page, RealtimeEvent, RegisterInput, SendMessageInput, Tokens,
  QuizSession, AdjiGame, Match, LeaderRow,
} from './contract';
import { ApiException } from './contract';
import {
  BANNED_TERMS, CHARTER_TEXT, CHAT_REPLIES, DEMO_CODE, DEMO_MEMBERS, DEMO_PASSWORD, KNOWLEDGE, QUIZ_BANK, SECTIONS,
} from './mockData';
import {
  LOGIN_ERROR_MESSAGE, checkPassword, formatMatricule, lockoutMinutes, maskEmail, normalizeMatricule,
} from '../domain/auth';
import { addMonths, amountsDue, computePeriod, computeStatus, isOnTimeRenewal, latestPaidEnd } from '../domain/membership';
import { ReceiptSequence, assertTransition, splitByProduct, statusAfterInitiation } from '../domain/payments';
import { OFFLINE_QR_TTL_MS, ONLINE_QR_TTL_MS } from '../domain/card';
import {
  CONTACT_DENIAL_MESSAGE, WRITE_DENIAL_MESSAGE, canEditMessage, canSendDirect, channelWriteDenial, contactRequestDenial,
  extractHashtags, filterAndSortFeed, storyExpiry, validateMessage, validatePoll, validatePost, canSeeStory, validateGroup,
} from '../domain/social';
import { DuplicateDetector, filterContent, initialSeverity, linkLimitDenial, messageLimiter, shouldHide } from '../domain/moderation';
import * as Adji from '../domain/adji';
import { adjiPoints, cityCup, leaderboardName, quizPoints, isAnswerInTime, seasonOf, type LedgerEntry } from '../domain/gamification';
import { aiDailyQuota, looksLikeDistress, scrubPersonalData, serviceDueAt } from '../domain/services';
import { RULES } from '../domain/rules';
import type {
  Adhesion, AIMessage, AuthorSummary, Channel, Comment, ContactRequest, Conversation, Member, MemberCard, Membership,
  Message, Notification, Payment, Post, Product, ProductCode, Receipt, ReactionEmoji, RoleCode, Sanction,
  ServiceRequest, Story, User, UUID,
} from '../domain/types';

// --- Utilitaires -------------------------------------------------------------

let idSeq = 0;
const uid = (p = 'id') => `${p}-${Date.now().toString(36)}-${(idSeq++).toString(36)}`;
const iso = (t: number = Date.now()) => new Date(t).toISOString();
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const fail = (code: string, message: string, status = 400, retryAfterSec?: number): never => {
  throw new ApiException(code, message, undefined, retryAfterSec, status);
};
const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sectionName = (id: UUID) => SECTIONS.find((s) => s.id === id)?.name ?? '';

interface Account {
  user: User;
  member: Member;
  passwordSet: boolean;
  password: string | null;
  failures: number;
  lockedUntil: number;
  adhesion: Adhesion | null;
  memberships: Membership[];
  ledger: LedgerEntry[];
  aiUsed: { day: string; count: number };
  sanction: Sanction | null;
  createdAt: number;
  contacts: Set<UUID>;
  blocked: Set<UUID>;
  contactRequestsToday: { day: string; count: number };
  lastSentInChannel: Map<UUID, number>;
}

const today = () => new Date().toISOString().slice(0, 10);

// --- Le serveur simulé ---------------------------------------------------------

export class MockApi implements Api {
  private accounts = new Map<UUID, Account>();
  private byMatricule = new Map<string, UUID>();
  private session: UUID | null = null;
  private tokens: Tokens | null = null;
  private unauthorizedCb: (() => void) | null = null;

  private charter: Charter = { version: 2, text: CHARTER_TEXT, publishedAt: '2026-12-15T10:00:00Z' };
  private products: Product[] = [
    { code: 'ADHESION', label: 'Droit d’adhésion', amount: RULES.ADHESION_AMOUNT, currency: 'MAD', validFrom: '2026-12-01T00:00:00Z', validTo: null },
    { code: 'COTISATION', label: 'Cotisation annuelle', amount: RULES.COTISATION_AMOUNT, currency: 'MAD', validFrom: '2026-12-01T00:00:00Z', validTo: null },
  ];
  private payments: Payment[] = [];
  private receipts: Receipt[] = [];
  private receiptSeq = new ReceiptSequence();
  private matriculeSeq = new Map<number, number>([[2026, 300]]);
  private pendingRegistrations = new Map<string, { input: RegisterInput }>();
  private twoFactorChallenges = new Map<string, UUID>();

  private channels: (Omit<Channel, 'myRole' | 'unreadCount' | 'followed' | 'memberCount' | 'onlineCount'> & { admins: Set<UUID>; clubMembers: Set<UUID>; followers: Set<UUID> })[] = [];
  private messages: Message[] = [];
  private lastRead = new Map<string, number>(); // `${userId}:${channelId}` → horodatage
  private reportsByTarget = new Map<UUID, Set<UUID>>();
  private conversations: { id: UUID; kind: 'direct' | 'group'; title: string; participants: Set<UUID> }[] = [];
  private contactRequests: (ContactRequest & { fromId: UUID; toId: UUID })[] = [];
  private posts: (Post & { likers: Set<UUID> })[] = [];
  private comments: Comment[] = [];
  private stories: (Story & { viewers: Set<UUID>; authorSectionId: UUID })[] = [];
  private notifications = new Map<UUID, Notification[]>();
  private serviceRequests = new Map<UUID, ServiceRequest[]>();
  private quizSessions = new Map<string, { userId: UUID; questionIdx: number[]; answered: Set<string>; correct: number; day: string; finished: boolean }>();
  private adjiGames = new Map<UUID, AdjiGame & { players: [UUID, UUID] }>();
  private adjiPairs = new Map<string, number>();
  private matches: (Match & { predictions: Map<UUID, { home: number; away: number }> })[] = [];

  private listeners = new Set<(e: RealtimeEvent) => void>();
  private subscriptions = new Set<UUID>();
  private limiter = new Map<UUID, ReturnType<typeof messageLimiter>>();
  private dup = new DuplicateDetector();

  constructor() {
    this.seed();
  }

  // --- Seed -----------------------------------------------------------------
  private seed() {
    const now = Date.now();
    const currentPeriod = computePeriod(new Date(now));
    const previousStart = addMonths(currentPeriod.start, -12);
    const previous = computePeriod(previousStart);

    for (const d of DEMO_MEMBERS) {
      const id = uid('usr');
      const year = Number(d.matricule.slice(7, 11));
      const user: User = {
        id,
        matricule: d.matricule,
        email: d.email,
        twoFactorEnabled: d.roles.some((r) => r !== 'member'),
        charterVersionAccepted: d.password ? 2 : null,
        charterAcceptedAt: d.password ? iso(now - 86_400_000 * 3) : null,
        roles: d.roles.map((r) => ({ role: r as RoleCode, sectionId: r === 'city_bureau' ? d.section : null })),
      };
      const member: Member = {
        id: uid('mbr'), userId: id, firstName: d.first, lastName: d.last, phone: '+212 6 00 00 00 00', city: sectionName(d.section),
        sectionId: d.section, school: d.school, field: d.field, arrivalDate: `${year}-09-15`, photoUrl: null, status: d.state,
        privacy: { phoneVisibleTo: 'nobody', emailVisibleTo: 'nobody', readReceipts: true, showOnline: true, hideNameInLeaderboards: false },
        badges: year <= 2024 ? ['pioneer'] : [], clubs: [],
      };
      const period = d.state === 'late' ? previous : currentPeriod;
      const memberships: Membership[] = [
        { id: uid('ms'), memberId: member.id, periodStart: iso(period.start.getTime()), periodEnd: iso(period.end.getTime()), status: 'paid' },
      ];
      const acc: Account = {
        user, member, passwordSet: d.password, password: d.password ? DEMO_PASSWORD : null, failures: 0, lockedUntil: 0,
        adhesion: { memberId: member.id, paidAt: `${year}-10-01T10:00:00Z`, waived: false },
        memberships,
        ledger: [
          { reason: 'quiz', points: 35 + Math.floor(Math.random() * 120), at: iso(now - 86_400_000 * 2) },
          { reason: 'event_attendance', points: 30, sourceId: 'evt-seed', at: iso(now - 86_400_000 * 5) },
        ],
        aiUsed: { day: today(), count: 0 },
        sanction: null,
        createdAt: now - 86_400_000 * 400,
        contacts: new Set(),
        blocked: new Set(),
        contactRequestsToday: { day: today(), count: 0 },
        lastSentInChannel: new Map(),
      };
      this.accounts.set(id, acc);
      this.byMatricule.set(d.matricule, id);
      this.refreshStatus(acc);
    }

    const aicha = this.acc('ASEBEM-2026-0142');
    const mariam = this.acc('ASEBEM-2026-0201');
    const fiacre = this.acc('ASEBEM-2025-0110');
    const president = this.acc('ASEBEM-2023-0001');
    const rodrigue = this.acc('ASEBEM-2025-0087');
    // Contacts
    for (const [a, b] of [[aicha, mariam], [aicha, fiacre], [aicha, rodrigue]] as const) {
      a.contacts.add(b.user.id);
      b.contacts.add(a.user.id);
    }

    // Canaux
    const mk = (type: Channel['type'], name: string, slug: string, description: string, sectionId: UUID | null = null, admins: UUID[] = []) => {
      const c = { id: uid('chn'), type, name, slug, description, sectionId, isReadOnly: false, slowModeSeconds: 0, pinned: type === 'general', admins: new Set(admins), clubMembers: new Set<UUID>(), followers: new Set<UUID>() };
      this.channels.push(c);
      return c;
    };
    const general = mk('general', 'général', 'general', 'Le canal de tous les membres de l’ASEBEM.', null, [president.user.id]);
    mk('announcements', 'annonces', 'annonces', 'Communiqués officiels du Bureau national.', null, [president.user.id]);
    for (const s of SECTIONS) mk('city', s.slug, s.slug, `Membres de ${s.name}.`, s.id, s.id === 'sec-rabat' ? [fiacre.user.id] : []);
    const club = mk('club', 'Innovation & Research Club', 'innovation', 'Projets tech, recherche, hackathons.');
    club.clubMembers.add(aicha.user.id).add(mariam.user.id);
    mk('club', 'ASEBEM Football Cup', 'football-cup', 'Calendrier, équipes, résultats.');
    mk('bureau', 'Bureau national', 'bureau-national', 'Espace privé du Bureau.', null, [president.user.id]);
    const rabat = this.channels.find((c) => c.slug === 'rabat')!;

    const seedMsg = (channelId: UUID, author: Account, body: string, minutesAgo: number, extra: Partial<Message> = {}) => {
      this.messages.push({
        id: uid('msg'), channelId, conversationId: null, author: this.author(author), body, kind: 'text', createdAt: iso(now - minutesAgo * 60_000),
        editedAt: null, deletedAt: null, isPinned: false, hiddenByModeration: false, replyToId: null, attachments: [], reactions: {}, myReactions: [], mentions: [], ...extra,
      });
    };
    seedMsg(general.id, president, 'Bienvenue sur l’application officielle de l’ASEBEM ! Désormais, toutes les demandes passent par ici. Merci de respecter la charte.', 60 * 26, { isPinned: true, reactions: { '🙏': 42, '❤️': 18 } });
    seedMsg(general.id, mariam, 'Enfin une app à nous 🔥 Bravo au bureau.', 60 * 20, { reactions: { '👍': 9 } });
    seedMsg(rabat.id, fiacre, 'Réunion de la section Rabat samedi à 15 h, amphi B de l’EMI. Ordre du jour : accueil des nouveaux et Triduum 2027.', 60 * 5, { isPinned: true, kind: 'event' });
    seedMsg(rabat.id, mariam, 'Je serai là. Quelqu’un pour covoiturer depuis Agdal ?', 60 * 4);
    this.messages.push({
      id: uid('msg'), channelId: rabat.id, conversationId: null, author: this.author(fiacre), body: '', kind: 'poll', createdAt: iso(now - 60 * 60_000),
      editedAt: null, deletedAt: null, isPinned: false, hiddenByModeration: false, replyToId: null, attachments: [], reactions: {}, myReactions: [], mentions: [],
      poll: { id: uid('poll'), question: 'Quel créneau pour la soirée culturelle ?', isAnonymous: false, closesAt: iso(now + 3 * 86_400_000), myVote: null,
        options: [{ id: uid('opt'), label: 'Vendredi soir', votes: 12 }, { id: uid('opt'), label: 'Samedi après-midi', votes: 21 }, { id: uid('opt'), label: 'Dimanche', votes: 5 }] },
    });
    seedMsg(club.id, mariam, 'Hackathon Smart City à l’INPT le mois prochain, qui monte une équipe ?', 90);

    // Conversation privée
    const conv = { id: uid('cnv'), kind: 'direct' as const, title: '', participants: new Set([aicha.user.id, mariam.user.id]) };
    this.conversations.push(conv);
    this.messages.push({
      id: uid('msg'), channelId: null, conversationId: conv.id, author: this.author(mariam), body: 'Tu as reçu ton reçu de cotisation ?', kind: 'text',
      createdAt: iso(now - 30 * 60_000), editedAt: null, deletedAt: null, isPinned: false, hiddenByModeration: false, replyToId: null, attachments: [], reactions: {}, myReactions: [], mentions: [],
    });
    // Demande de contact reçue
    const yannick = this.acc('ASEBEM-2024-0059');
    this.contactRequests.push({ id: uid('crq'), from: this.author(yannick), to: this.author(aicha), fromId: yannick.user.id, toId: aicha.user.id, status: 'pending', source: 'matricule', createdAt: iso(now - 3600_000) });

    // Fil d'actu
    const mkPost = (author: Account, body: string, hoursAgo: number, extra: Partial<Post> = {}) =>
      this.posts.push({ id: uid('pst'), author: this.author(author), body, scope: 'all', sectionId: author.member.sectionId, channelId: null, isOfficial: author.user.roles.some((r) => r.role !== 'member'), isPinned: false, createdAt: iso(now - hoursAgo * 3600_000), likes: Math.floor(Math.random() * 40), likedByMe: false, commentCount: 0, attachments: [], hashtags: extractHashtags(body), likers: new Set(), ...extra });
    mkPost(president, 'Les inscriptions au #Triduum2027 sont ouvertes ! Trois jours de culture, de sport et de partage. Inscrivez-vous depuis l’onglet Événements.', 10, { isPinned: true });
    mkPost(mariam, 'Retour sur la journée d’intégration à Rabat : merci à tous les bénévoles 🙏 #Rabat', 30);
    mkPost(yannick, 'Offre de stage en développement mobile à Tanger, publiée dans Opportunités. #Stage', 50);

    // Stories
    const mkStory = (author: Account, text: string, bg: string, hoursAgo: number, extra: Partial<Story> = {}) =>
      this.stories.push({ id: uid('sty'), author: this.author(author), kind: 'text', text, background: bg, visibility: 'all', isOfficial: author.user.roles.some((r) => r.role !== 'member'), createdAt: iso(now - hoursAgo * 3600_000), expiresAt: iso(storyExpiry(new Date(now - hoursAgo * 3600_000)).getTime()), viewedByMe: false, viewers: new Set(), authorSectionId: author.member.sectionId, ctaLabel: null, ctaLink: null, ...extra });
    mkStory(president, 'Triduum 2027 · Inscriptions ouvertes', '#E3B04B', 2, { ctaLabel: 'Je m’inscris', ctaLink: 'asebem://evenement/triduum-2027' });
    mkStory(mariam, 'Révisions à la BU ce soir, qui vient ?', '#2FBF71', 5);
    mkStory(fiacre, 'Section Rabat : réunion samedi 15 h', '#F0534F', 8, { visibility: 'city' });
    mkStory(mariam, 'Ancienne story', '#F5D547', 30); // expirée : jamais servie

    // Matchs
    this.matches.push(
      { id: uid('mch'), home: 'Rabat', away: 'Casablanca', kickoff: iso(now + 2 * 86_400_000), myPrediction: null, result: null, predictions: new Map() },
      { id: uid('mch'), home: 'Fès', away: 'Marrakech', kickoff: iso(now + 3 * 86_400_000), myPrediction: null, result: null, predictions: new Map() },
      { id: uid('mch'), home: 'Tanger', away: 'Oujda', kickoff: iso(now - 86_400_000), myPrediction: null, result: { home: 2, away: 1 }, predictions: new Map() },
    );

    // Notifications
    for (const acc of this.accounts.values()) {
      this.notifications.set(acc.user.id, [
        { id: uid('ntf'), type: 'announcement', title: 'Nouveau communiqué', body: 'Inscriptions au Triduum 2027 ouvertes.', createdAt: iso(now - 7200_000), read: false },
      ]);
      this.serviceRequests.set(acc.user.id, []);
    }
  }

  // --- Aides internes ---------------------------------------------------------
  private acc(matricule: string): Account {
    const id = this.byMatricule.get(matricule);
    if (!id) throw new Error(`Compte de démo manquant : ${matricule}`);
    return this.accounts.get(id)!;
  }
  private me(): Account {
    if (!this.session) {
      this.unauthorizedCb?.();
      return fail('not_authenticated', 'Session expirée, reconnectez-vous.', 401);
    }
    return this.accounts.get(this.session)!;
  }
  private author(a: Account): AuthorSummary {
    return {
      id: a.user.id, matricule: a.user.matricule ?? '', fullName: `${a.member.firstName} ${a.member.lastName}`, city: a.member.city,
      isOfficial: a.user.roles.some((r) => !['member', 'visitor', 'card_verifier'].includes(r.role)), photoUrl: a.member.photoUrl,
    };
  }
  private refreshStatus(a: Account) {
    const sanctionActive = !!a.sanction && a.sanction.level >= 2 && (a.sanction.endsAt === null || new Date(a.sanction.endsAt) > new Date());
    a.member.status = computeStatus({ adhesion: a.adhesion, memberships: a.memberships, suspended: sanctionActive && a.sanction?.scope === 'all', now: new Date() });
  }
  private issueTokens(userId: UUID): Tokens {
    this.session = userId;
    const exp = Math.floor(Date.now() / 1000) + RULES.ACCESS_TOKEN_MINUTES * 60;
    const access = `${b64url('{"alg":"none"}')}.${b64url(JSON.stringify({ sub: userId, exp }))}.mock`;
    this.tokens = { access, refresh: `refresh-${uid()}` };
    return this.tokens;
  }
  private emit(e: RealtimeEvent) {
    this.listeners.forEach((l) => l(e));
  }
  private notify(userId: UUID, n: Omit<Notification, 'id' | 'createdAt' | 'read'>) {
    const list = this.notifications.get(userId) ?? [];
    const item = { ...n, id: uid('ntf'), createdAt: iso(), read: false };
    list.unshift(item);
    this.notifications.set(userId, list);
    if (userId === this.session) this.emit({ type: 'notification.new', data: item });
  }
  private reactors = new Map<UUID, Map<ReactionEmoji, Set<UUID>>>();
  private pollVotes = new Map<UUID, Map<UUID, UUID>>(); // poll → user → option
  private decorate(m: Message, viewer: UUID): Message {
    const r = this.reactors.get(m.id);
    const myReactions = r ? (Array.from(r.entries()).filter(([, s]) => s.has(viewer)).map(([e]) => e)) : [];
    const poll = m.poll ? { ...m.poll, myVote: this.pollVotes.get(m.poll.id)?.get(viewer) ?? null } : undefined;
    return { ...m, myReactions, poll, body: m.deletedAt ? 'Message supprimé' : m.hiddenByModeration ? 'Contenu masqué en attente de modération' : m.body };
  }
  private channelView(c: MockApi['channels'][number], a: Account): Channel {
    const isCityMember = c.type === 'city' && c.sectionId === a.member.sectionId;
    const isBureau = c.type === 'bureau' && a.user.roles.some((r) => r.role !== 'member');
    const myRole: Channel['myRole'] = c.admins.has(a.user.id)
      ? 'admin'
      : c.type === 'general' || c.type === 'announcements' || isCityMember || c.clubMembers.has(a.user.id) || isBureau
        ? 'member'
        : null;
    const lastRead = this.lastRead.get(`${a.user.id}:${c.id}`) ?? 0;
    const unreadCount = this.messages.filter((m) => m.channelId === c.id && new Date(m.createdAt).getTime() > lastRead && m.author.id !== a.user.id).length;
    return {
      id: c.id, type: c.type, name: c.name, slug: c.slug, description: c.description, sectionId: c.sectionId, isReadOnly: c.isReadOnly,
      slowModeSeconds: c.slowModeSeconds, pinned: c.pinned, myRole, followed: myRole !== null || c.followers.has(a.user.id), unreadCount,
      memberCount: c.type === 'general' || c.type === 'announcements' ? 1240 : c.type === 'city' ? 80 + c.name.length * 17 : 34 + c.clubMembers.size,
      onlineCount: 3 + (c.name.length % 9),
    };
  }
  private canReadChannel(c: MockApi['channels'][number], a: Account): boolean {
    if (c.type === 'bureau') return a.user.roles.some((r) => r.role !== 'member');
    // Lecture des contenus réservés aux membres : à jour, en retard ou suspendus (lecture seule)
    return ['up_to_date', 'late', 'suspended'].includes(a.member.status);
  }
  private graph(a: Account) {
    const blockedMe = new Set(Array.from(this.accounts.values()).filter((x) => x.blocked.has(a.user.id)).map((x) => x.user.id));
    if (a.contactRequestsToday.day !== today()) a.contactRequestsToday = { day: today(), count: 0 };
    return {
      contacts: a.contacts,
      blockedByMe: a.blocked,
      blockedMe,
      pendingOutgoing: new Set(this.contactRequests.filter((r) => r.fromId === a.user.id && r.status === 'pending').map((r) => r.toId)),
      sentToday: a.contactRequestsToday.count,
    };
  }
  private sanctionActive(a: Account) {
    return !!a.sanction && a.sanction.level >= 2 && (a.sanction.endsAt === null || new Date(a.sanction.endsAt) > new Date());
  }
  /** Contrôles communs à tout envoi (§9.2) : filtre, débit, liens, doublons. */
  private moderateOutgoing(a: Account, body: string, targetId: UUID): { review: boolean } {
    const lim = this.limiter.get(a.user.id) ?? messageLimiter();
    this.limiter.set(a.user.id, lim);
    const hit = lim.tryHit(Date.now());
    if (!hit.ok) fail('rate_limited', 'Vous envoyez trop de messages. Patientez un instant.', 429, hit.retryAfterSec);
    const link = linkLimitDenial(body, new Date(a.createdAt), new Date());
    if (link) fail('links_limited', link);
    const f = filterContent(body, BANNED_TERMS);
    if (f.action === 'block') fail('content_blocked', f.message, 422);
    if (this.dup.isSpam(body, targetId, Date.now())) fail('duplicate_spam', 'Message identique déjà envoyé dans plusieurs canaux.', 422);
    return { review: f.action === 'review' };
  }
  private buildMessage(a: Account, input: SendMessageInput, target: { channelId?: UUID; conversationId?: UUID }, review: boolean): Message {
    return {
      id: uid('msg'), channelId: target.channelId ?? null, conversationId: target.conversationId ?? null, author: this.author(a), body: input.body,
      kind: input.poll ? 'poll' : 'text', createdAt: iso(), editedAt: null, deletedAt: null, isPinned: false, hiddenByModeration: false,
      replyToId: input.replyToId ?? null,
      attachments: (input.attachments ?? []).map((f) => ({ id: uid('att'), kind: f.kind, url: f.localUri, size: f.size, mimeType: f.mimeType, durationSec: f.durationSec, name: f.name })),
      reactions: {}, myReactions: [], mentions: [],
      poll: input.poll ? { id: uid('poll'), question: input.poll.question, isAnonymous: input.poll.isAnonymous, closesAt: input.poll.closesAt, myVote: null, options: input.poll.options.map((o) => ({ id: uid('opt'), label: o, votes: 0 })) } : undefined,
      ...(review ? {} : {}),
    };
  }
  private simulateReply(target: { channelId?: UUID; conversationId?: UUID }, me: Account) {
    const others = Array.from(this.accounts.values()).filter((x) => x.user.id !== me.user.id && x.passwordSet);
    const conv = target.conversationId ? this.conversations.find((c) => c.id === target.conversationId) : null;
    const pool = conv ? others.filter((o) => conv.participants.has(o.user.id)) : others;
    if (!pool.length || Math.random() < (conv ? 0.1 : 0.4)) return;
    const who = pool[Math.floor(Math.random() * pool.length)];
    const targetId = (target.channelId ?? target.conversationId)!;
    setTimeout(() => this.emit({ type: 'typing', data: { targetId, user: this.author(who) } }), 900);
    setTimeout(() => {
      const m: Message = { ...this.buildMessage(who, { body: CHAT_REPLIES[Math.floor(Math.random() * CHAT_REPLIES.length)] }, target, false) };
      this.messages.push(m);
      if (this.subscriptions.has(targetId)) this.emit({ type: 'message.new', data: this.decorate(m, me.user.id) });
    }, 2600);
  }
  private addPoints(a: Account, entry: Omit<LedgerEntry, 'at'>) {
    if (entry.points > 0) a.ledger.push({ ...entry, at: iso() });
  }

  // --- Auth ---------------------------------------------------------------------
  setTokens(t: Tokens | null) {
    this.tokens = t;
    if (!t) this.session = null;
    else if (!this.session) {
      // Reprise d'une session stockée : on décode le sujet du jeton simulé
      try {
        const payload = JSON.parse(decodeURIComponent(escape(atob(t.access.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))));
        if (this.accounts.has(payload.sub)) this.session = payload.sub;
      } catch {
        this.session = null;
      }
    }
  }
  onUnauthorized(cb: () => void) {
    this.unauthorizedCb = cb;
  }

  async login(matricule: string, password: string): Promise<LoginResult> {
    await wait();
    const m = normalizeMatricule(matricule);
    const id = m ? this.byMatricule.get(m) : undefined;
    const a = id ? this.accounts.get(id) : undefined;
    if (a && a.lockedUntil > Date.now()) {
      fail('locked', `Trop d’échecs. Réessayez dans ${Math.ceil((a.lockedUntil - Date.now()) / 60_000)} min.`, 429, Math.ceil((a.lockedUntil - Date.now()) / 1000));
    }
    if (!a || !a.passwordSet || a.password !== password) {
      if (a) {
        a.failures++;
        const lock = lockoutMinutes(a.failures);
        if (lock) a.lockedUntil = Date.now() + lock * 60_000; // + alerte e-mail au titulaire côté serveur
      }
      fail('invalid_credentials', LOGIN_ERROR_MESSAGE, 401);
    }
    const acc = a!;
    if (acc.member.status === 'struck_off') fail('struck_off', 'Ce compte a été radié.', 403);
    acc.failures = 0;
    if (acc.user.twoFactorEnabled) {
      const challengeId = uid('2fa');
      this.twoFactorChallenges.set(challengeId, acc.user.id);
      return { kind: 'two_factor', challengeId, maskedEmail: maskEmail(acc.user.email) };
    }
    return { kind: 'ok', tokens: this.issueTokens(acc.user.id) };
  }

  async verifyTwoFactor(challengeId: string, code: string): Promise<Tokens> {
    await wait();
    const userId = this.twoFactorChallenges.get(challengeId);
    if (!userId) fail('challenge_expired', 'Code expiré, reconnectez-vous.');
    if (code !== DEMO_CODE) fail('invalid_code', 'Code incorrect.');
    this.twoFactorChallenges.delete(challengeId);
    return this.issueTokens(userId!);
  }

  async activateRequest(matricule: string) {
    await wait();
    const m = normalizeMatricule(matricule);
    const a = m ? this.accounts.get(this.byMatricule.get(m) ?? '') : undefined;
    // Réponse identique si le matricule n'existe pas (pas d'énumération)
    if (!a) return { maskedEmail: 'votre adresse enregistrée' };
    if (a.passwordSet) fail('already_active', 'Ce compte est déjà activé. Utilisez « Mot de passe oublié » si besoin.');
    return { maskedEmail: maskEmail(a.user.email) };
  }

  async activateConfirm(matricule: string, code: string, password: string): Promise<Tokens> {
    await wait();
    const m = normalizeMatricule(matricule);
    const a = m ? this.accounts.get(this.byMatricule.get(m) ?? '') : undefined;
    if (!a || code !== DEMO_CODE) fail('invalid_code', 'Code incorrect ou expiré.');
    const pc = checkPassword(password, { matricule: m, email: a!.user.email });
    if (!pc.ok) throw new ApiException('weak_password', pc.errors[0], { password: pc.errors });
    a!.password = password;
    a!.passwordSet = true;
    return this.issueTokens(a!.user.id);
  }

  async register(input: RegisterInput) {
    await wait();
    const exists = Array.from(this.accounts.values()).some((a) => a.user.email.toLowerCase() === input.email.toLowerCase());
    if (exists) throw new ApiException('email_taken', 'Un compte existe déjà avec cet e-mail. Utilisez « Activer mon compte ».', { email: ['Déjà utilisé.'] });
    const registrationId = uid('reg');
    this.pendingRegistrations.set(registrationId, { input });
    return { maskedEmail: maskEmail(input.email), registrationId };
  }

  async registerConfirm(registrationId: string, code: string, password: string): Promise<Tokens> {
    await wait();
    const reg = this.pendingRegistrations.get(registrationId);
    if (!reg) fail('registration_expired', 'Inscription expirée, recommencez.');
    if (code !== DEMO_CODE) fail('invalid_code', 'Code incorrect.');
    const pc = checkPassword(password, { email: reg!.input.email });
    if (!pc.ok) throw new ApiException('weak_password', pc.errors[0], { password: pc.errors });
    const id = uid('usr');
    const i = reg!.input;
    const acc: Account = {
      user: { id, matricule: null, email: i.email, twoFactorEnabled: false, charterVersionAccepted: null, charterAcceptedAt: null, roles: [{ role: 'member' }] },
      member: {
        id: uid('mbr'), userId: id, firstName: i.firstName, lastName: i.lastName, phone: i.phone, city: sectionName(i.sectionId), sectionId: i.sectionId,
        school: i.school, field: i.field, arrivalDate: i.arrivalDate, photoUrl: null, status: 'created',
        privacy: { phoneVisibleTo: 'nobody', emailVisibleTo: 'nobody', readReceipts: true, showOnline: true, hideNameInLeaderboards: false }, badges: [], clubs: [],
      },
      passwordSet: true, password, failures: 0, lockedUntil: 0, adhesion: null, memberships: [], ledger: [], aiUsed: { day: today(), count: 0 },
      sanction: null, createdAt: Date.now(), contacts: new Set(), blocked: new Set(), contactRequestsToday: { day: today(), count: 0 }, lastSentInChannel: new Map(),
    };
    this.accounts.set(id, acc);
    this.notifications.set(id, []);
    this.serviceRequests.set(id, []);
    this.pendingRegistrations.delete(registrationId);
    return this.issueTokens(id);
  }

  async passwordResetRequest(matricule: string) {
    await wait();
    const m = normalizeMatricule(matricule);
    const a = m ? this.accounts.get(this.byMatricule.get(m) ?? '') : undefined;
    return { maskedEmail: a ? maskEmail(a.user.email) : 'votre adresse enregistrée' };
  }

  async passwordResetConfirm(matricule: string, code: string, password: string) {
    await wait();
    const m = normalizeMatricule(matricule);
    const a = m ? this.accounts.get(this.byMatricule.get(m) ?? '') : undefined;
    if (!a || code !== DEMO_CODE) fail('invalid_code', 'Code incorrect ou expiré.');
    const pc = checkPassword(password, { matricule: m, email: a!.user.email });
    if (!pc.ok) throw new ApiException('weak_password', pc.errors[0], { password: pc.errors });
    a!.password = password;
    a!.passwordSet = true;
    a!.failures = 0;
    a!.lockedUntil = 0;
    // Toutes les sessions sont déconnectées
    if (this.session === a!.user.id) this.session = null;
  }

  async logout() {
    this.session = null;
    this.tokens = null;
  }

  async getCharter() {
    await wait(100);
    return this.charter;
  }
  async acceptCharter(version: number) {
    const a = this.me();
    if (version !== this.charter.version) fail('charter_outdated', 'Une nouvelle version de la charte est disponible.');
    a.user.charterVersionAccepted = version;
    a.user.charterAcceptedAt = iso();
  }

  // --- Membre, adhésion, paiements, carte -----------------------------------------
  async getMe(): Promise<Me> {
    await wait(120);
    const a = this.me();
    this.refreshStatus(a);
    return { user: { ...a.user }, member: { ...a.member }, sanction: a.sanction, accountCreatedAt: iso(a.createdAt) };
  }

  async updateMe(patch: Parameters<Api['updateMe']>[0]) {
    const a = this.me();
    if (patch.sectionId) {
      // Changement de ville → changement de canal de ville automatique
      a.member.sectionId = patch.sectionId;
      a.member.city = sectionName(patch.sectionId);
    }
    Object.assign(a.member, { ...patch, city: a.member.city });
    return this.getMe();
  }

  async listSections() {
    return SECTIONS;
  }

  async getMembership(): Promise<MembershipOverview> {
    await wait(120);
    const a = this.me();
    this.refreshStatus(a);
    const end = latestPaidEnd(a.memberships);
    const pendingProducts = new Set(this.payments.filter((p) => p.memberId === a.member.id && p.status === 'pending').map((p) => p.product));
    return {
      status: a.member.status,
      adhesion: a.adhesion,
      memberships: a.memberships,
      validUntil: end ? iso(end.getTime()) : null,
      due: amountsDue({ adhesion: a.adhesion, status: a.member.status }).filter((d) => !pendingProducts.has(d.code)),
    };
  }

  async getProducts() {
    return this.products;
  }

  async initiatePayment(products: ProductCode[], method: Payment['method']) {
    await wait();
    const a = this.me();
    const due = amountsDue({ adhesion: a.adhesion, status: a.member.status }).map((d) => d.code);
    const list = splitByProduct(products);
    if (list.some((p) => !due.includes(p))) fail('not_due', 'Ce paiement n’est pas dû.');
    if (list.includes('COTISATION') && !list.includes('ADHESION') && !due.includes('COTISATION')) fail('not_due', 'Cotisation déjà réglée.');
    const status = statusAfterInitiation(method);
    const payments = list.map((code) => {
      const p: Payment = {
        id: uid('pay'), memberId: a.member.id, product: code, amount: this.products.find((x) => x.code === code)!.amount, method,
        provider: method === 'mobile_money' || method === 'card' ? 'prestataire-demo' : undefined, providerReference: null, status,
        initiatedAt: iso(), validatedAt: null, rejectionReason: null, proofs: [],
      };
      this.payments.push(p);
      return p;
    });
    const redirectUrl = method === 'mobile_money' || method === 'card' ? 'https://paiement.exemple/demo' : null;
    return { payments, redirectUrl };
  }

  /** Simulation : le prestataire confirme (webhook serveur à serveur vérifié par un second appel). */
  async confirmProviderReturn(paymentIds: UUID[]) {
    await wait(600);
    for (const id of paymentIds) this.validatePayment(id);
  }

  /** Validation (prestataire ou trésorier) : reçu, matricule, période, carte. */
  private validatePayment(paymentId: UUID) {
    const p = this.payments.find((x) => x.id === paymentId);
    if (!p || p.status === 'paid') return; // idempotence
    assertTransition(p.status, 'paid');
    const a = Array.from(this.accounts.values()).find((x) => x.member.id === p.memberId)!;
    p.status = 'paid';
    p.validatedAt = iso();
    p.providerReference = p.providerReference ?? uid('ref');
    const now = new Date();
    if (p.product === 'ADHESION') {
      a.adhesion = { memberId: a.member.id, paidAt: iso(), waived: false };
      if (!a.user.matricule) {
        const year = now.getUTCFullYear();
        const seq = (this.matriculeSeq.get(year) ?? 0) + 1;
        this.matriculeSeq.set(year, seq);
        a.user.matricule = formatMatricule(year, seq);
        this.byMatricule.set(a.user.matricule, a.user.id);
        this.notify(a.user.id, { type: 'reminder', title: 'Bienvenue à l’ASEBEM', body: `Votre matricule : ${a.user.matricule}. Il vous sert désormais à vous connecter.` });
      }
    } else {
      const prevEnd = latestPaidEnd(a.memberships);
      // Renouvellement anticipé : la nouvelle période commence après la précédente
      const base = prevEnd && prevEnd > now ? new Date(prevEnd.getTime() + 1000) : now;
      const period = computePeriod(base);
      a.memberships.push({ id: uid('ms'), memberId: a.member.id, periodStart: iso(period.start.getTime()), periodEnd: iso(period.end.getTime()), status: 'paid', paymentId: p.id });
      if (isOnTimeRenewal(now, prevEnd)) this.addPoints(a, { reason: 'on_time_fee', points: RULES.POINTS_ON_TIME_FEE });
    }
    this.receipts.push({ id: uid('rec'), paymentId: p.id, number: this.receiptSeq.next(now.getUTCFullYear()), product: p.product, amount: p.amount, issuedAt: iso() });
    this.refreshStatus(a);
    this.notify(a.user.id, { type: 'reminder', title: 'Paiement validé', body: `${p.product === 'ADHESION' ? 'Droit d’adhésion' : 'Cotisation'} de ${p.amount.replace('.00', '')} DH : reçu disponible.` });
  }

  async uploadProof(paymentId: UUID, file: { uri: string; name: string; mimeType: string; size: number }) {
    await wait(400);
    const a = this.me();
    const p = this.payments.find((x) => x.id === paymentId && x.memberId === a.member.id);
    if (!p) return fail('not_found', 'Paiement introuvable.', 404);
    if (p.status !== 'pending') fail('bad_state', 'Ce paiement n’attend pas de justificatif.');
    p.proofs.push({ id: uid('prf'), uploadedAt: iso(), fileName: file.name });
    // Démo : le « trésorier » valide 4 s plus tard
    setTimeout(() => this.validatePayment(p.id), 4000);
    return p;
  }

  async listPayments() {
    const a = this.me();
    return this.payments.filter((p) => p.memberId === a.member.id).sort((x, y) => y.initiatedAt.localeCompare(x.initiatedAt));
  }
  async listReceipts() {
    const a = this.me();
    const ids = new Set(this.payments.filter((p) => p.memberId === a.member.id).map((p) => p.id));
    return this.receipts.filter((r) => ids.has(r.paymentId)).sort((x, y) => y.issuedAt.localeCompare(x.issuedAt));
  }
  async receiptPdfUrl(id: UUID) {
    return `https://api.asebem.ma/demo/receipts/${id}.pdf`;
  }

  async getCard(): Promise<MemberCard> {
    await wait(120);
    const a = this.me();
    this.refreshStatus(a);
    if (!a.user.matricule) fail('no_card', 'Votre carte sera créée après le paiement du droit d’adhésion.', 404);
    const end = latestPaidEnd(a.memberships);
    return {
      memberId: a.member.id, matricule: a.user.matricule!, fullName: `${a.member.firstName} ${a.member.lastName}`, city: a.member.city, field: a.member.field,
      photoUrl: a.member.photoUrl, status: a.member.status, validUntil: end ? iso(end.getTime()) : null,
      revokedAt: a.member.status === 'suspended' || a.member.status === 'struck_off' ? iso() : null,
    };
  }
  async getQr() {
    const a = this.me();
    const now = Date.now();
    return { token: `c1.${b64url(uid('qr'))}.${b64url(a.member.id).slice(0, 8)}`, issuedAt: now, expiresAt: now + ONLINE_QR_TTL_MS, offline: false };
  }
  async getOfflineQr() {
    const now = Date.now();
    return { token: `c1o.${b64url(uid('qro'))}`, issuedAt: now, expiresAt: now + OFFLINE_QR_TTL_MS, offline: true };
  }
  async getMemberByMatricule(matricule: string) {
    await wait(150);
    const a = this.me();
    const m = normalizeMatricule(matricule);
    const t = m ? this.accounts.get(this.byMatricule.get(m) ?? '') : undefined;
    if (!t || this.graph(a).blockedMe.has(t.user.id)) return fail('not_found', 'Aucun membre avec ce matricule.', 404);
    return { ...this.author(t), school: t.member.school, field: t.member.field, badges: t.member.badges, isContact: a.contacts.has(t.user.id) };
  }

  // --- Canaux -----------------------------------------------------------------------
  async listChannels() {
    await wait(150);
    const a = this.me();
    return this.channels
      .filter((c) => c.type !== 'bureau' || a.user.roles.some((r) => r.role !== 'member'))
      .map((c) => this.channelView(c, a));
  }
  async followChannel(id: UUID, follow: boolean) {
    const a = this.me();
    const c = this.channels.find((x) => x.id === id);
    if (!c) return fail('not_found', 'Canal introuvable.', 404);
    if (c.type === 'club') {
      if (follow) c.clubMembers.add(a.user.id);
      else c.clubMembers.delete(a.user.id);
    } else if (follow) c.followers.add(a.user.id);
    else c.followers.delete(a.user.id);
  }
  async getChannelMessages(id: UUID, cursor?: string | null): Promise<Page<Message>> {
    await wait(150);
    const a = this.me();
    const c = this.channels.find((x) => x.id === id);
    if (!c) return fail('not_found', 'Canal introuvable.', 404);
    if (!this.canReadChannel(c, a)) fail('forbidden', 'Renouvelez votre cotisation pour lire la communauté.', 403);
    const all = this.messages.filter((m) => m.channelId === id).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    const start = cursor ? all.findIndex((m) => m.id === cursor) + 1 : 0;
    const items = all.slice(start, start + 30).map((m) => this.decorate(m, a.user.id));
    return { items, nextCursor: all.length > start + 30 ? items[items.length - 1].id : null };
  }

  async sendChannelMessage(id: UUID, input: SendMessageInput) {
    await wait(120);
    const a = this.me();
    this.refreshStatus(a);
    const c = this.channels.find((x) => x.id === id);
    if (!c) return fail('not_found', 'Canal introuvable.', 404);
    const view = this.channelView(c, a);
    const denial = channelWriteDenial(view, { status: a.member.status, roles: a.user.roles, memberSectionId: a.member.sectionId, sanctionActive: this.sanctionActive(a) });
    if (denial) fail(denial, WRITE_DENIAL_MESSAGE[denial], 403);
    const isAdmin = view.myRole === 'admin' || view.myRole === 'moderator';
    if (c.slowModeSeconds && !isAdmin) {
      const last = a.lastSentInChannel.get(id) ?? 0;
      const waitSec = Math.ceil((last + c.slowModeSeconds * 1000 - Date.now()) / 1000);
      if (waitSec > 0) fail('slow_mode', `Mode lent : patientez ${waitSec} s.`, 429, waitSec);
    }
    const err = validateMessage(
      { body: input.body, photos: (input.attachments ?? []).filter((x) => x.kind === 'image').length, voiceSeconds: input.attachments?.find((x) => x.kind === 'audio')?.durationSec },
      { isChannelAdmin: isAdmin },
    );
    if (err && !(input.poll && !input.body.trim())) fail('invalid_message', err, 422);
    if (input.poll) {
      const pe = validatePoll(input.poll.question, input.poll.options);
      if (pe) fail('invalid_poll', pe, 422);
    }
    const { review } = this.moderateOutgoing(a, input.body + ' ' + (input.poll?.question ?? ''), id);
    const m = this.buildMessage(a, input, { channelId: id }, review);
    this.messages.push(m);
    a.lastSentInChannel.set(id, Date.now());
    this.lastRead.set(`${a.user.id}:${id}`, Date.now());
    this.simulateReply({ channelId: id }, a);
    return this.decorate(m, a.user.id);
  }

  async editMessage(id: UUID, body: string) {
    const a = this.me();
    const m = this.messages.find((x) => x.id === id);
    if (!m) return fail('not_found', 'Message introuvable.', 404);
    if (!canEditMessage(m, a.user.id, Date.now())) fail('edit_window', 'Un message ne peut être modifié que pendant 15 minutes.', 403);
    this.moderateOutgoing(a, body, m.channelId ?? m.conversationId ?? '');
    m.body = body;
    m.editedAt = iso();
    return this.decorate(m, a.user.id);
  }

  async deleteMessage(id: UUID) {
    const a = this.me();
    const m = this.messages.find((x) => x.id === id);
    if (!m) return fail('not_found', 'Message introuvable.', 404);
    const c = m.channelId ? this.channels.find((x) => x.id === m.channelId) : null;
    if (m.author.id !== a.user.id && !(c && c.admins.has(a.user.id))) fail('forbidden', 'Vous ne pouvez pas supprimer ce message.', 403);
    m.deletedAt = iso(); // suppression douce : conservé pour la modération
  }

  async toggleReaction(id: UUID, emoji: ReactionEmoji) {
    const a = this.me();
    const m = this.messages.find((x) => x.id === id);
    if (!m) return fail('not_found', 'Message introuvable.', 404);
    if (!(RULES.REACTIONS as readonly string[]).includes(emoji)) fail('invalid_emoji', 'Réaction non autorisée.');
    const map = this.reactors.get(id) ?? new Map<ReactionEmoji, Set<UUID>>();
    const set = map.get(emoji) ?? new Set<UUID>();
    if (set.has(a.user.id)) set.delete(a.user.id);
    else set.add(a.user.id);
    map.set(emoji, set);
    this.reactors.set(id, map);
    const base = m.reactions[emoji] ?? 0;
    m.reactions = { ...m.reactions, [emoji]: Math.max(0, base + (set.has(a.user.id) ? 1 : -1)) };
    return this.decorate(m, a.user.id);
  }

  async pinMessage(id: UUID, pinned: boolean) {
    const a = this.me();
    const m = this.messages.find((x) => x.id === id);
    if (!m?.channelId) return fail('not_found', 'Message introuvable.', 404);
    const c = this.channels.find((x) => x.id === m.channelId)!;
    if (!c.admins.has(a.user.id)) fail('forbidden', 'Réservé aux administrateurs du canal.', 403);
    if (pinned && this.messages.filter((x) => x.channelId === c.id && x.isPinned).length >= RULES.MAX_PINNED) fail('pin_limit', '5 éléments épinglés maximum.');
    m.isPinned = pinned;
    return this.decorate(m, a.user.id);
  }

  async votePoll(pollId: UUID, optionId: UUID) {
    const a = this.me();
    const m = this.messages.find((x) => x.poll?.id === pollId);
    if (!m?.poll) return fail('not_found', 'Sondage introuvable.', 404);
    if (m.poll.closesAt && new Date(m.poll.closesAt) < new Date()) fail('poll_closed', 'Ce sondage est clos.');
    const votes = this.pollVotes.get(pollId) ?? new Map<UUID, UUID>();
    const prev = votes.get(a.user.id);
    if (prev) m.poll.options = m.poll.options.map((o) => (o.id === prev ? { ...o, votes: o.votes - 1 } : o));
    votes.set(a.user.id, optionId);
    this.pollVotes.set(pollId, votes);
    m.poll.options = m.poll.options.map((o) => (o.id === optionId ? { ...o, votes: o.votes + 1 } : o));
    return this.decorate(m, a.user.id);
  }

  async markChannelRead(id: UUID) {
    const a = this.me();
    this.lastRead.set(`${a.user.id}:${id}`, Date.now());
  }

  // --- Messages privés -----------------------------------------------------------------
  async listConversations(): Promise<Conversation[]> {
    await wait(150);
    const a = this.me();
    return this.conversations
      .filter((c) => c.participants.has(a.user.id))
      .map((c) => {
        const msgs = this.messages.filter((m) => m.conversationId === c.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
        const others = Array.from(c.participants).filter((p) => p !== a.user.id).map((p) => this.author(this.accounts.get(p)!));
        const lastRead = this.lastRead.get(`${a.user.id}:${c.id}`) ?? 0;
        return {
          id: c.id, kind: c.kind, title: c.kind === 'direct' ? others[0]?.fullName ?? '' : c.title, participants: others,
          lastMessage: msgs[0] ? this.decorate(msgs[0], a.user.id) : undefined,
          unreadCount: msgs.filter((m) => m.author.id !== a.user.id && new Date(m.createdAt).getTime() > lastRead).length,
        };
      })
      .sort((x, y) => (y.lastMessage?.createdAt ?? '').localeCompare(x.lastMessage?.createdAt ?? ''));
  }
  async getConversationMessages(id: UUID, cursor?: string | null): Promise<Page<Message>> {
    const a = this.me();
    const c = this.conversations.find((x) => x.id === id && x.participants.has(a.user.id));
    if (!c) return fail('not_found', 'Conversation introuvable.', 404);
    this.lastRead.set(`${a.user.id}:${id}`, Date.now());
    const all = this.messages.filter((m) => m.conversationId === id).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
    const start = cursor ? all.findIndex((m) => m.id === cursor) + 1 : 0;
    const items = all.slice(start, start + 30).map((m) => this.decorate(m, a.user.id));
    return { items, nextCursor: all.length > start + 30 ? items[items.length - 1].id : null };
  }
  async sendDirectMessage(id: UUID, input: SendMessageInput) {
    await wait(100);
    const a = this.me();
    this.refreshStatus(a);
    const c = this.conversations.find((x) => x.id === id && x.participants.has(a.user.id));
    if (!c) return fail('not_found', 'Conversation introuvable.', 404);
    if (this.sanctionActive(a)) fail('sanctioned', WRITE_DENIAL_MESSAGE.sanctioned, 403);
    const g = this.graph(a);
    const others = Array.from(c.participants).filter((p) => p !== a.user.id);
    if (c.kind === 'direct' && !canSendDirect(others[0], g, a.member.status)) {
      fail('dm_forbidden', a.member.status === 'inactive' || a.member.status === 'created' ? 'Renouvelez votre cotisation pour écrire en privé.' : 'Vous ne pouvez écrire qu’à vos contacts.', 403);
    }
    if (input.poll) fail('no_poll_in_dm', 'Les sondages ne sont pas disponibles en message privé.');
    const err = validateMessage({ body: input.body, photos: (input.attachments ?? []).filter((x) => x.kind === 'image').length }, { isChannelAdmin: false });
    if (err) fail('invalid_message', err, 422);
    this.moderateOutgoing(a, input.body, id);
    const m = this.buildMessage(a, input, { conversationId: id }, false);
    this.messages.push(m);
    for (const o of others) this.notify(o, { type: 'message', title: this.author(a).fullName, body: input.body.slice(0, 80) });
    this.simulateReply({ conversationId: id }, a);
    return this.decorate(m, a.user.id);
  }
  async openDirectConversation(userId: UUID) {
    const a = this.me();
    if (!canSendDirect(userId, this.graph(a), a.member.status)) fail('dm_forbidden', 'Ajoutez d’abord ce membre en contact.', 403);
    let c = this.conversations.find((x) => x.kind === 'direct' && x.participants.has(a.user.id) && x.participants.has(userId));
    if (!c) {
      c = { id: uid('cnv'), kind: 'direct', title: '', participants: new Set([a.user.id, userId]) };
      this.conversations.push(c);
    }
    return (await this.listConversations()).find((x) => x.id === c!.id)!;
  }
  async createGroup(title: string, userIds: UUID[]) {
    const a = this.me();
    const err = validateGroup(userIds, this.graph(a));
    if (err) fail('invalid_group', err);
    const c = { id: uid('cnv'), kind: 'group' as const, title: title.trim() || 'Groupe', participants: new Set([a.user.id, ...userIds]) };
    this.conversations.push(c);
    return (await this.listConversations()).find((x) => x.id === c.id)!;
  }

  // --- Contacts ------------------------------------------------------------------------
  async listContactRequests() {
    const a = this.me();
    const strip = ({ fromId: _f, toId: _t, ...r }: MockApi['contactRequests'][number]) => r;
    return {
      received: this.contactRequests.filter((r) => r.toId === a.user.id && r.status === 'pending').map(strip),
      sent: this.contactRequests.filter((r) => r.fromId === a.user.id).map(strip),
    };
  }
  async sendContactRequest(matricule: string, source: ContactRequest['source']) {
    await wait(150);
    const a = this.me();
    const m = normalizeMatricule(matricule);
    const t = m ? this.accounts.get(this.byMatricule.get(m) ?? '') : undefined;
    if (!t) return fail('not_found', 'Aucun membre avec ce matricule.', 404);
    const denial = contactRequestDenial(t.user.id, a.user.id, this.graph(a), a.member.status);
    if (denial) fail(denial, CONTACT_DENIAL_MESSAGE[denial], 422);
    a.contactRequestsToday.count++;
    const r = { id: uid('crq'), from: this.author(a), to: this.author(t), fromId: a.user.id, toId: t.user.id, status: 'pending' as const, source, createdAt: iso() };
    this.contactRequests.push(r);
    // Démo : acceptation automatique après 5 s
    setTimeout(() => {
      if (r.status !== 'pending') return;
      (r as ContactRequest).status = 'accepted';
      a.contacts.add(t.user.id);
      t.contacts.add(a.user.id);
      this.notify(a.user.id, { type: 'contact', title: 'Demande acceptée', body: `${this.author(t).fullName} a accepté votre demande.` });
    }, 5000);
    const { fromId: _f, toId: _t, ...pub } = r;
    return pub;
  }
  async answerContactRequest(id: UUID, accept: boolean) {
    const a = this.me();
    const r = this.contactRequests.find((x) => x.id === id && x.toId === a.user.id);
    if (!r) return fail('not_found', 'Demande introuvable.', 404);
    // Une demande ignorée n'est pas signalée à l'expéditeur
    r.status = accept ? 'accepted' : 'ignored';
    if (accept) {
      a.contacts.add(r.fromId);
      this.accounts.get(r.fromId)?.contacts.add(a.user.id);
    }
  }
  async listContacts() {
    const a = this.me();
    return Array.from(a.contacts).map((id) => this.author(this.accounts.get(id)!));
  }
  async block(userId: UUID, blocked: boolean) {
    const a = this.me();
    if (blocked) {
      a.blocked.add(userId);
      a.contacts.delete(userId);
      this.accounts.get(userId)?.contacts.delete(a.user.id);
    } else a.blocked.delete(userId);
  }

  // --- Fil d'actu ------------------------------------------------------------------------
  async getFeed(filter: Parameters<Api['getFeed']>[0]): Promise<Page<Post>> {
    await wait(150);
    const a = this.me();
    if (!this.canReadChannel({ type: 'general' } as MockApi['channels'][number], a)) fail('forbidden', 'Renouvelez votre cotisation pour voir le fil d’actu.', 403);
    const g = this.graph(a);
    const visible = this.posts.filter((p) => !g.blockedMe.has(p.author.id) && !g.blockedByMe.has(p.author.id));
    const clubs = this.channels.filter((c) => c.clubMembers.has(a.user.id)).map((c) => c.id);
    const items = filterAndSortFeed(visible, filter, { sectionId: a.member.sectionId, clubs }).map(({ likers, ...p }) => ({ ...p, likedByMe: likers.has(a.user.id), commentCount: this.comments.filter((c) => c.postId === p.id).length }));
    return { items, nextCursor: null };
  }
  async createPost(body: string, scope: Post['scope']) {
    const a = this.me();
    this.refreshStatus(a);
    if (this.sanctionActive(a)) fail('sanctioned', WRITE_DENIAL_MESSAGE.sanctioned, 403);
    if (a.member.status !== 'up_to_date') fail('status', 'Seuls les membres à jour publient dans le fil d’actu.', 403);
    const err = validatePost(body, 0, 0);
    if (err) fail('invalid_post', err, 422);
    this.moderateOutgoing(a, body, 'feed');
    const p = { id: uid('pst'), author: this.author(a), body, scope, sectionId: a.member.sectionId, channelId: null, isOfficial: this.author(a).isOfficial, isPinned: false, createdAt: iso(), likes: 0, likedByMe: false, commentCount: 0, attachments: [], hashtags: extractHashtags(body), likers: new Set<UUID>() };
    this.posts.push(p);
    const { likers: _l, ...pub } = p;
    return pub;
  }
  async toggleLike(id: UUID) {
    const a = this.me();
    const p = this.posts.find((x) => x.id === id);
    if (!p) return fail('not_found', 'Publication introuvable.', 404);
    if (p.likers.has(a.user.id)) {
      p.likers.delete(a.user.id);
      p.likes--;
    } else {
      p.likers.add(a.user.id);
      p.likes++;
    }
    const { likers, ...pub } = p;
    return { ...pub, likedByMe: likers.has(a.user.id) };
  }
  async getComments(postId: UUID) {
    return this.comments.filter((c) => c.postId === postId).sort((x, y) => x.createdAt.localeCompare(y.createdAt));
  }
  async addComment(postId: UUID, body: string, parentId: UUID | null) {
    const a = this.me();
    if (a.member.status !== 'up_to_date') fail('status', 'Seuls les membres à jour commentent.', 403);
    if (parentId) {
      const parent = this.comments.find((c) => c.id === parentId);
      if (parent?.parentId) fail('depth', 'Les commentaires sont limités à deux niveaux.');
    }
    this.moderateOutgoing(a, body, `post:${postId}`);
    const c: Comment = { id: uid('cmt'), postId, parentId, author: this.author(a), body, createdAt: iso() };
    this.comments.push(c);
    return c;
  }

  // --- Stories ----------------------------------------------------------------------------
  async listStories() {
    await wait(120);
    const a = this.me();
    const g = this.graph(a);
    const now = Date.now();
    return this.stories
      .filter((s) => canSeeStory(s, { id: a.user.id, sectionId: a.member.sectionId }, s.authorSectionId, g, now))
      .map(({ viewers, authorSectionId: _s, ...s }) => ({ ...s, viewedByMe: viewers.has(a.user.id), viewCount: s.author.id === a.user.id ? viewers.size : undefined }));
  }
  async createStory(input: Parameters<Api['createStory']>[0]) {
    const a = this.me();
    this.refreshStatus(a);
    if (a.member.status !== 'up_to_date') fail('status', 'Seuls les membres à jour publient des stories.', 403);
    if (input.text) this.moderateOutgoing(a, input.text, 'stories');
    const now = Date.now();
    const s = { id: uid('sty'), author: this.author(a), kind: input.kind, text: input.text, background: input.background, mediaUrl: input.mediaUri, visibility: input.visibility, isOfficial: false, createdAt: iso(now), expiresAt: iso(storyExpiry(new Date(now)).getTime()), viewedByMe: true, viewers: new Set<UUID>(), authorSectionId: a.member.sectionId, ctaLabel: null, ctaLink: null };
    this.stories.push(s);
    const { viewers: _v, authorSectionId: _x, ...pub } = s;
    return { ...pub, viewCount: 0 };
  }
  async viewStory(id: UUID) {
    const a = this.me();
    this.stories.find((s) => s.id === id)?.viewers.add(a.user.id);
  }
  async storyViewers(id: UUID) {
    const a = this.me();
    const s = this.stories.find((x) => x.id === id);
    if (!s || s.author.id !== a.user.id) return fail('forbidden', 'Seul l’auteur voit la liste des vues.', 403);
    return Array.from(s.viewers).map((v) => this.author(this.accounts.get(v)!));
  }

  async search(q: string, type: Parameters<Api['search']>[1]) {
    await wait(150);
    const a = this.me();
    const needle = q.trim().toLowerCase();
    if (needle.length < 2) return [];
    if (type === 'members') {
      return Array.from(this.accounts.values())
        .filter((x) => x.user.matricule && `${x.member.firstName} ${x.member.lastName} ${x.member.school} ${x.member.city}`.toLowerCase().includes(needle))
        .map((x) => ({ id: x.user.matricule!, title: `${x.member.firstName} ${x.member.lastName}`, subtitle: `${x.member.city} · ${x.member.school}` }));
    }
    if (type === 'channels') {
      return this.channels.filter((c) => c.type !== 'bureau' && c.name.toLowerCase().includes(needle)).map((c) => ({ id: c.id, title: c.type === 'club' ? c.name : `#${c.name}`, subtitle: c.description }));
    }
    if (type === 'messages') {
      const readable = new Set(this.channels.filter((c) => this.canReadChannel(c, a)).map((c) => c.id));
      return this.messages.filter((m) => m.channelId && readable.has(m.channelId) && !m.deletedAt && m.body.toLowerCase().includes(needle)).slice(0, 20).map((m) => ({ id: m.channelId!, title: m.author.fullName, subtitle: m.body.slice(0, 80) }));
    }
    return KNOWLEDGE.filter((k) => k.title.toLowerCase().includes(needle) || k.text.toLowerCase().includes(needle)).map((k) => ({ id: k.id, title: k.title, subtitle: k.text.slice(0, 80) }));
  }

  // --- Modération -----------------------------------------------------------------------------
  async report(target: Parameters<Api['report']>[0], targetId: UUID, reason: Parameters<Api['report']>[2], comment?: string) {
    await wait(200);
    const a = this.me();
    const set = this.reportsByTarget.get(targetId) ?? new Set<UUID>();
    set.add(a.user.id);
    this.reportsByTarget.set(targetId, set);
    void comment;
    void initialSeverity(reason);
    if (target === 'message' && shouldHide(set.size)) {
      const m = this.messages.find((x) => x.id === targetId);
      if (m) m.hiddenByModeration = true;
    }
    // Menace → alerte immédiate (push + e-mail) au modérateur de garde et au président
    if (reason === 'threat') {
      const president = this.acc('ASEBEM-2023-0001');
      this.notify(president.user.id, { type: 'alert', title: 'Alerte : menace signalée', body: 'Un contenu signalé pour menace attend une décision immédiate.' });
    }
  }
  async appeal(_sanctionId: UUID, text: string) {
    const a = this.me();
    if (!a.sanction) return fail('no_sanction', 'Aucune sanction en cours.');
    if (a.sanction.appealed) fail('already_appealed', 'Un seul recours par décision.');
    if (text.trim().length < 20) fail('too_short', 'Expliquez votre recours en quelques phrases.');
    a.sanction.appealed = true;
  }

  // --- IA ---------------------------------------------------------------------------------------
  private aiConversations = new Map<UUID, AIMessage[]>();
  async askAI(conversationId: UUID | null, question: string, onToken: (chunk: string) => void) {
    const a = this.me();
    if (a.aiUsed.day !== today()) a.aiUsed = { day: today(), count: 0 };
    const quota = aiDailyQuota(a.user.roles);
    if (a.aiUsed.count >= quota) fail('ai_quota', `Vous avez utilisé vos ${quota} questions du jour. Revenez demain.`, 429);
    a.aiUsed.count++;
    const convId = conversationId ?? uid('aic');
    const history = this.aiConversations.get(convId) ?? [];
    history.push({ id: uid('aim'), role: 'user', content: question, sources: [], createdAt: iso() });

    const clean = scrubPersonalData(question).toLowerCase(); // ce qui partirait chez le fournisseur
    let content: string;
    let sources: AIMessage['sources'] = [];
    let checklist: AIMessage['checklist'];
    if (looksLikeDistress(question)) {
      content =
        'Ce que vous vivez compte, et vous n’avez pas à le porter seul·e. Je ne suis pas la bonne aide pour cela, mais des personnes de l’ASEBEM sont là pour vous écouter en toute confidentialité : ouvrez la Cellule d’écoute depuis votre profil. ' +
        'En cas de danger immédiat, appelez le 19 (police) ou le 15 (urgences).';
    } else {
      const scored = KNOWLEDGE.map((k) => ({ k, score: k.keywords.filter((w) => clean.includes(w)).length })).filter((x) => x.score > 0).sort((x, y) => y.score - x.score);
      if (!scored.length) {
        content = 'Je ne trouve pas la réponse dans les textes officiels de l’ASEBEM. Je préfère ne pas inventer : posez la question à votre bureau de ville via une demande de service, il répond sous 24 h.';
      } else {
        const best = scored[0].k;
        content = best.text;
        sources = scored.slice(0, 2).map(({ k }) => ({ documentId: k.id, title: k.title, excerpt: k.text.slice(0, 120) + '…' }));
        if (best.checklist.length && /comment|quelles?|pièces|étapes|procédure|faire/.test(clean)) {
          checklist = best.checklist.map((label) => ({ label, done: false }));
        }
      }
    }
    for (const word of content.split(/(\s+)/)) {
      onToken(word);
      await wait(18);
    }
    const message: AIMessage = { id: uid('aim'), role: 'assistant', content, sources, checklist, rating: null, createdAt: iso() };
    history.push(message);
    this.aiConversations.set(convId, history);
    return { conversationId: convId, message, remaining: quota - a.aiUsed.count };
  }
  async summarizeChannel(id: UUID) {
    await wait(900);
    const a = this.me();
    const msgs = this.messages.filter((m) => m.channelId === id && !m.deletedAt && m.body).slice(-100);
    if (!msgs.length) return ['Aucun message à résumer.'];
    void a;
    const pinned = msgs.filter((m) => m.isPinned).map((m) => `Épinglé : ${m.body.slice(0, 90)}`);
    const authors = new Set(msgs.map((m) => m.author.fullName));
    return [
      ...pinned.slice(0, 2),
      `${msgs.length} messages de ${authors.size} membres.`,
      `Dernier sujet : ${msgs[msgs.length - 1].body.slice(0, 90)}`,
      msgs.some((m) => m.kind === 'poll' || m.poll) ? 'Un sondage est en cours : pensez à voter.' : 'Aucun sondage en cours.',
    ].slice(0, 5);
  }
  async rateAI() {
    await wait(100);
  }
  async translate(text: string, target: 'fr' | 'darija' | 'ar' | 'en') {
    await wait(400);
    const labels = { fr: 'français', darija: 'darija', ar: 'arabe', en: 'anglais' };
    return `[Traduction ${labels[target]}, démo] ${text}`;
  }

  // --- Jeux --------------------------------------------------------------------------------------
  async getQuizToday(): Promise<QuizSession> {
    await wait(150);
    const a = this.me();
    const key = `${a.user.id}:${today()}`;
    let s = this.quizSessions.get(key);
    if (!s) {
      const seed = Number(today().replace(/-/g, ''));
      const idx = QUIZ_BANK.map((_, i) => i).sort((x, y) => ((x * 7919 + seed) % 13) - ((y * 7919 + seed) % 13)).slice(0, RULES.QUIZ_QUESTIONS);
      s = { userId: a.user.id, questionIdx: idx, answered: new Set(), correct: 0, day: today(), finished: false };
      this.quizSessions.set(key, s);
    }
    return {
      sessionId: key,
      alreadyPlayed: s.finished,
      score: s.finished ? s.correct : undefined,
      // Les bonnes réponses ne sont jamais envoyées au client
      questions: s.questionIdx.map((i) => ({ id: `q${i}`, text: QUIZ_BANK[i].text, choices: QUIZ_BANK[i].choices, category: QUIZ_BANK[i].category as never })),
    };
  }
  async answerQuiz(sessionId: UUID, questionId: UUID, choiceIndex: number | null, elapsedMs: number) {
    await wait(100);
    const a = this.me();
    const s = this.quizSessions.get(sessionId);
    if (!s || s.userId !== a.user.id) return fail('not_found', 'Partie introuvable.', 404);
    if (s.finished) fail('already_played', 'Une partie par jour.');
    if (s.answered.has(questionId)) fail('already_answered', 'Question déjà répondue.');
    const q = QUIZ_BANK[Number(questionId.slice(1))];
    s.answered.add(questionId);
    const correct = choiceIndex !== null && isAnswerInTime(elapsedMs) && choiceIndex === q.correct;
    if (correct) s.correct++;
    const done = s.answered.size >= s.questionIdx.length;
    let totalPoints: number | undefined;
    if (done) {
      s.finished = true;
      totalPoints = quizPoints(s.correct);
      this.addPoints(a, { reason: 'quiz', points: totalPoints, sourceId: sessionId });
      if (s.correct === RULES.QUIZ_QUESTIONS && !a.member.badges.includes('quiz_champion')) a.member.badges.push('quiz_champion');
    }
    return { correct, correctIndex: q.correct, explanation: q.explanation, done, totalPoints };
  }

  async startAdji(opponent: 'random' | UUID) {
    await wait(500);
    const a = this.me();
    const pool = Array.from(this.accounts.values()).filter((x) => x.user.id !== a.user.id && x.passwordSet);
    const opp = opponent === 'random' ? pool[Math.floor(Math.random() * pool.length)] : this.accounts.get(opponent);
    if (!opp) return fail('not_found', 'Adversaire introuvable.', 404);
    const g = {
      id: uid('adj'), opponent: this.author(opp), me: 0 as const, state: Adji.initialState(0), moveDeadline: iso(Date.now() + RULES.ADJI_SECONDS_PER_MOVE * 1000),
      players: [a.user.id, opp.user.id] as [UUID, UUID],
    };
    this.adjiGames.set(g.id, g);
    const { players: _p, ...pub } = g;
    return pub;
  }
  async playAdji(gameId: UUID, pit: number) {
    const a = this.me();
    const g = this.adjiGames.get(gameId);
    if (!g || g.players[0] !== a.user.id) return fail('not_found', 'Partie introuvable.', 404);
    if (g.state.toMove !== g.me) fail('not_your_turn', 'Ce n’est pas votre tour.');
    try {
      g.state = Adji.applyMove(g.state, pit); // validité du coup calculée côté serveur
    } catch {
      fail('illegal_move', 'Coup impossible : choisissez une case de votre camp qui contient des graines (et nourrissez l’adversaire s’il n’en a plus).');
    }
    // Coup de l'adversaire simulé
    while (!g.state.finished && g.state.toMove !== g.me) {
      await wait(700);
      g.state = Adji.applyMove(g.state, Adji.greedyMove(g.state));
      this.emit({ type: 'adji.state', data: (({ players: _p, ...x }) => x)(g) });
    }
    g.moveDeadline = g.state.finished ? null : iso(Date.now() + RULES.ADJI_SECONDS_PER_MOVE * 1000);
    if (g.state.finished) {
      const pairKey = `${today()}:${[...g.players].sort().join(':')}`;
      const n = this.adjiPairs.get(pairKey) ?? 0;
      this.adjiPairs.set(pairKey, n + 1);
      const result = g.state.winner === 'draw' ? 'draw' : g.state.winner === g.me ? 'win' : 'loss';
      this.addPoints(a, { reason: 'adji', points: adjiPoints(result, n), sourceId: g.id });
    }
    const { players: _p, ...pub } = g;
    return pub;
  }
  async listMatches() {
    const a = this.me();
    return this.matches.map(({ predictions, ...m }) => ({ ...m, myPrediction: predictions.get(a.user.id) ?? null }));
  }
  async predict(matchId: UUID, home: number, away: number) {
    const a = this.me();
    const m = this.matches.find((x) => x.id === matchId);
    if (!m) return fail('not_found', 'Match introuvable.', 404);
    if (new Date(m.kickoff) <= new Date()) fail('closed', 'Les pronostics sont fermés au coup d’envoi.');
    if (![home, away].every((n) => Number.isInteger(n) && n >= 0 && n <= 20)) fail('invalid', 'Score invalide.');
    m.predictions.set(a.user.id, { home, away });
    const { predictions, ...pub } = m;
    return { ...pub, myPrediction: predictions.get(a.user.id)! };
  }
  async leaderboard(scope: 'city' | 'national'): Promise<LeaderRow[]> {
    await wait(150);
    const a = this.me();
    const season = seasonOf(new Date());
    return Array.from(this.accounts.values())
      .filter((x) => x.user.matricule && (scope === 'national' || x.member.sectionId === a.member.sectionId))
      .map((x) => ({
        name: leaderboardName(`${x.member.firstName} ${x.member.lastName.charAt(0)}.`, x.member.city, x.member.privacy.hideNameInLeaderboards),
        city: x.member.city,
        points: x.ledger.filter((e) => new Date(e.at) >= season.start).reduce((s, e) => s + e.points, 0),
        isMe: x.user.id === a.user.id,
      }))
      .sort((x, y) => y.points - x.points)
      .map((r, i) => ({ ...r, rank: i + 1 }));
  }
  async cityCup() {
    await wait(150);
    const season = seasonOf(new Date());
    const base: Record<string, { raw: number; members: number }> = {
      'sec-rabat': { raw: 18400, members: 410 }, 'sec-casa': { raw: 15900, members: 380 }, 'sec-fes': { raw: 7100, members: 150 },
      'sec-marrakech': { raw: 6900, members: 140 }, 'sec-tanger': { raw: 4200, members: 90 }, 'sec-oujda': { raw: 3600, members: 64 },
      'sec-agadir': { raw: 2500, members: 58 }, 'sec-meknes': { raw: 2900, members: 70 },
    };
    for (const acc of this.accounts.values()) {
      const pts = acc.ledger.filter((e) => new Date(e.at) >= season.start).reduce((s, e) => s + e.points, 0);
      if (base[acc.member.sectionId]) base[acc.member.sectionId].raw += pts;
    }
    return cityCup(SECTIONS.map((s) => ({ sectionId: s.id, city: s.name, rawPoints: base[s.id].raw, upToDateMembers: base[s.id].members })));
  }
  async myPoints() {
    const a = this.me();
    const season = seasonOf(new Date());
    const board = await this.leaderboard('city');
    return {
      seasonPoints: a.ledger.filter((e) => new Date(e.at) >= season.start).reduce((s, e) => s + e.points, 0),
      totalPoints: a.ledger.reduce((s, e) => s + e.points, 0),
      cityRank: board.find((r) => r.isMe)?.rank ?? null,
      badges: a.member.badges,
    };
  }

  // --- Autres modules ----------------------------------------------------------------------------
  async listNotifications() {
    const a = this.me();
    return this.notifications.get(a.user.id) ?? [];
  }
  async markNotificationsRead() {
    const a = this.me();
    (this.notifications.get(a.user.id) ?? []).forEach((n) => (n.read = true));
  }
  async listServiceRequests() {
    const a = this.me();
    return this.serviceRequests.get(a.user.id) ?? [];
  }
  async createServiceRequest(service: ServiceRequest['service'], subject: string, body: string) {
    await wait(300);
    const a = this.me();
    this.refreshStatus(a);
    // R4 : seule une carte valide ouvre les services administratifs
    if (a.member.status !== 'up_to_date') fail('card_required', 'Une carte membre valide est nécessaire pour les demandes de service. Pour une urgence grave, utilisez la cellule d’écoute ou les numéros d’urgence.', 403);
    if (subject.trim().length < 4 || body.trim().length < 10) fail('invalid', 'Précisez l’objet et décrivez votre demande.');
    const now = new Date();
    const req: ServiceRequest = {
      id: uid('srv'), service, subject: subject.trim(), status: 'open', createdAt: iso(now.getTime()), dueAt: iso(serviceDueAt(now).getTime()),
      messages: [{ id: uid('srm'), fromBureau: false, body, createdAt: iso(now.getTime()) }],
    };
    this.serviceRequests.get(a.user.id)!.unshift(req);
    setTimeout(() => {
      req.status = 'in_progress';
      req.messages.push({ id: uid('srm'), fromBureau: true, body: 'Bonjour, votre demande est prise en charge par le service concerné. Nous revenons vers vous rapidement.', createdAt: iso() });
      this.notify(a.user.id, { type: 'message', title: 'Demande de service', body: `« ${req.subject} » est en cours de traitement.` });
    }, 6000);
    return req;
  }
  async createSupportRequest(input: { pseudonym: string | null; body: string; urgent: boolean }) {
    await wait(300);
    this.me(); // compte identifié côté serveur, même avec un pseudonyme (D-02, §13)
    if (input.body.trim().length < 5) fail('invalid', 'Écrivez quelques mots pour que l’écoutant puisse vous répondre.');
    return { id: uid('sup') };
  }

  // --- Notifications push : sans effet en démo --------------------------------------------------
  private pushTokens = new Map<string, UUID>();
  async registerPushToken(token: string) {
    this.pushTokens.set(token, this.me().user.id);
  }
  async unregisterPushToken(token: string) {
    this.pushTokens.delete(token);
  }

  // --- Temps réel ---------------------------------------------------------------------------------
  connectRealtime(onEvent: (e: RealtimeEvent) => void) {
    this.listeners.add(onEvent);
    return () => this.listeners.delete(onEvent);
  }
  subscribe(t: { channelId?: UUID; conversationId?: UUID }) {
    const id = t.channelId ?? t.conversationId;
    if (id) this.subscriptions.add(id);
  }
  unsubscribe(t: { channelId?: UUID; conversationId?: UUID }) {
    const id = t.channelId ?? t.conversationId;
    if (id) this.subscriptions.delete(id);
  }
  sendTyping() {
    /* rien à faire en démo */
  }
}
