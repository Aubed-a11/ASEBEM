/**
 * Réseau social : canaux, messages, fil d'actu, contacts, stories (§8, R6, R8).
 */
import { can } from './membership';
import { RULES } from './rules';
import type {
  Channel, Member, MemberStatus, Message, Post, RoleAssignment, Story, StoryVisibility, UUID,
} from './types';

const isBureauRole = (roles: RoleAssignment[]) =>
  roles.some((r) => !['visitor', 'member', 'card_verifier'].includes(r.role));

// --- Canaux ---------------------------------------------------------------

export interface WriteContext {
  status: MemberStatus;
  roles: RoleAssignment[];
  memberSectionId: UUID;
  sanctionActive?: boolean; // suspension d'écriture en cours
}

export type WriteDenial =
  | 'read_only_channel'
  | 'announcements_bureau_only'
  | 'status_late_general_only'
  | 'status_no_write'
  | 'not_channel_member'
  | 'other_city'
  | 'sanctioned';

export const WRITE_DENIAL_MESSAGE: Record<WriteDenial, string> = {
  read_only_channel: 'Ce canal est temporairement en lecture seule.',
  announcements_bureau_only: 'Seul le Bureau national publie dans #annonces.',
  status_late_general_only: 'Cotisation expirée : vous pouvez écrire dans #général et en privé. Renouvelez pour écrire ici.',
  status_no_write: 'Réglez votre cotisation pour écrire dans la communauté.',
  not_channel_member: 'Rejoignez ce canal pour y écrire.',
  other_city: 'Vous suivez ce canal en lecture. Seuls les membres de la ville y écrivent.',
  sanctioned: 'Votre droit d’écriture est suspendu.',
};

/** Qui écrit dans quel canal (§8.1, D-01). Retourne null si l'écriture est permise. */
export function channelWriteDenial(channel: Channel, ctx: WriteContext): WriteDenial | null {
  if (ctx.sanctionActive || ctx.status === 'suspended') return 'sanctioned';
  const isChannelAdmin = channel.myRole === 'admin' || channel.myRole === 'moderator';
  if (channel.isReadOnly && !isChannelAdmin) return 'read_only_channel';

  if (channel.type === 'announcements') {
    const national = ctx.roles.some(
      (r) => !r.sectionId && ['president', 'secretary_general', 'communication'].includes(r.role),
    );
    return national ? null : 'announcements_bureau_only';
  }
  if (channel.type === 'bureau') {
    return channel.myRole ? null : 'not_channel_member';
  }
  if (channel.type === 'general') {
    return can(ctx.status, 'write_general') ? null : 'status_no_write';
  }
  // Canaux réservés : ville et clubs → membres à jour uniquement
  if (!can(ctx.status, 'write_reserved_channels')) {
    return can(ctx.status, 'write_general') ? 'status_late_general_only' : 'status_no_write';
  }
  if (channel.type === 'city' && channel.sectionId !== ctx.memberSectionId) return 'other_city';
  if (channel.type === 'club' && !channel.myRole) return 'not_channel_member';
  return null;
}

// --- Messages ---------------------------------------------------------------

export interface DraftMessage {
  body: string;
  photos: number;
  videoSeconds?: number;
  voiceSeconds?: number;
  pdfMb?: number;
  mentionsChannel?: boolean; // @canal
}

export function validateMessage(d: DraftMessage, opts: { isChannelAdmin: boolean }): string | null {
  const text = d.body.trim();
  const hasMedia = d.photos > 0 || !!d.videoSeconds || !!d.voiceSeconds || !!d.pdfMb;
  if (!text && !hasMedia) return 'Le message est vide.';
  if (d.body.length > RULES.MESSAGE_MAX_CHARS) return `${RULES.MESSAGE_MAX_CHARS} caractères maximum.`;
  if (d.photos > RULES.MESSAGE_MAX_PHOTOS) return `${RULES.MESSAGE_MAX_PHOTOS} photos maximum par message.`;
  if ((d.videoSeconds ?? 0) > RULES.VIDEO_MAX_SECONDS) return `Vidéo de ${RULES.VIDEO_MAX_SECONDS} s maximum.`;
  if ((d.voiceSeconds ?? 0) > RULES.VOICE_MAX_SECONDS) return 'Message vocal de 2 minutes maximum.';
  if ((d.pdfMb ?? 0) > RULES.PDF_MAX_MB) return `Fichier de ${RULES.PDF_MAX_MB} Mo maximum.`;
  if ((d.mentionsChannel || /(^|\s)@canal\b/i.test(d.body)) && !opts.isChannelAdmin) {
    return '@canal est réservé aux administrateurs du canal.';
  }
  return null;
}

export function canEditMessage(msg: Message, userId: UUID, now: number): boolean {
  if (msg.author.id !== userId || msg.deletedAt) return false;
  return now - new Date(msg.createdAt).getTime() <= RULES.EDIT_WINDOW_MINUTES * 60_000;
}

export function canDeleteMessage(msg: Message, userId: UUID, channelRole: Channel['myRole']): boolean {
  if (msg.deletedAt) return false;
  return msg.author.id === userId || channelRole === 'admin' || channelRole === 'moderator';
}

/** Mode lent : secondes restantes avant de pouvoir réécrire (0 = autorisé). */
export function slowModeWait(channel: Channel, lastSentAt: number | null, now: number, isChannelAdmin: boolean): number {
  if (!channel.slowModeSeconds || !lastSentAt || isChannelAdmin) return 0;
  return Math.max(0, Math.ceil((lastSentAt + channel.slowModeSeconds * 1000 - now) / 1000));
}

export function canPin(channel: Channel, pinnedCount: number): { ok: boolean; reason?: string } {
  if (channel.myRole !== 'admin') return { ok: false, reason: 'Réservé aux administrateurs du canal.' };
  if (pinnedCount >= RULES.MAX_PINNED) return { ok: false, reason: `${RULES.MAX_PINNED} éléments épinglés maximum.` };
  return { ok: true };
}

export function validatePoll(question: string, options: string[]): string | null {
  const clean = options.map((o) => o.trim()).filter(Boolean);
  if (!question.trim()) return 'Posez une question.';
  if (clean.length < RULES.POLL_MIN_OPTIONS || clean.length > RULES.POLL_MAX_OPTIONS) {
    return `De ${RULES.POLL_MIN_OPTIONS} à ${RULES.POLL_MAX_OPTIONS} choix.`;
  }
  if (new Set(clean.map((o) => o.toLowerCase())).size !== clean.length) return 'Deux choix sont identiques.';
  return null;
}

export function extractMentions(body: string): string[] {
  return Array.from(body.matchAll(/(^|\s)@([\p{L}][\p{L}\-']*)/gu)).map((m) => m[2]);
}

export function extractHashtags(body: string): string[] {
  return Array.from(new Set(Array.from(body.matchAll(/(^|\s)#([\p{L}\p{N}_]{2,50})/gu)).map((m) => m[2])));
}

/** Tri des canaux : #général épinglé, #annonces, ma ville, puis non lus, puis nom. */
export function sortChannels(channels: Channel[], mySectionId: UUID): Channel[] {
  const rank = (c: Channel) =>
    c.type === 'general' ? 0 : c.type === 'announcements' ? 1 : c.type === 'city' && c.sectionId === mySectionId ? 2 : c.type === 'bureau' ? 3 : 4;
  return [...channels].sort(
    (a, b) => rank(a) - rank(b) || b.unreadCount - a.unreadCount || a.name.localeCompare(b.name, 'fr'),
  );
}

/** Canal de ville déduit de la section (changement de ville → changement de canal). */
export function cityChannelFor(channels: Channel[], sectionId: UUID): Channel | undefined {
  return channels.find((c) => c.type === 'city' && c.sectionId === sectionId);
}

// --- Fil d'actu (§8.2) ------------------------------------------------------

export type FeedFilter = 'all' | 'city' | 'official' | 'clubs';

export function filterAndSortFeed<T extends Post>(posts: T[], filter: FeedFilter, me: { sectionId: UUID; clubs: UUID[] }): T[] {
  const filtered = posts.filter((p) => {
    switch (filter) {
      case 'city':
        return p.sectionId === me.sectionId;
      case 'official':
        return p.isOfficial;
      case 'clubs':
        return p.scope === 'club' && !!p.channelId && me.clubs.includes(p.channelId);
      default:
        return true;
    }
  });
  // Officielles épinglées d'abord, puis ordre chronologique. Aucun algorithme de recommandation.
  return filtered.sort((a, b) => {
    const pa = a.isOfficial && a.isPinned ? 1 : 0;
    const pb = b.isOfficial && b.isPinned ? 1 : 0;
    return pb - pa || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

export function validatePost(body: string, photos: number, videos: number): string | null {
  if (!body.trim() && photos === 0 && videos === 0) return 'La publication est vide.';
  if (body.length > RULES.POST_MAX_CHARS) return `${RULES.POST_MAX_CHARS} caractères maximum.`;
  if (photos > RULES.POST_MAX_PHOTOS) return `${RULES.POST_MAX_PHOTOS} photos maximum.`;
  if (videos > 1) return 'Une seule vidéo par publication.';
  return null;
}

export function canReplyToComment(depth: number): boolean {
  return depth < RULES.COMMENT_MAX_DEPTH;
}

// --- Contacts et messages privés (R8, §8.3) --------------------------------

export interface ContactGraph {
  contacts: Set<UUID>; // contacts acceptés de l'utilisateur courant
  blockedByMe: Set<UUID>;
  blockedMe: Set<UUID>;
  pendingOutgoing: Set<UUID>;
  sentToday: number;
}

export type ContactDenial = 'self' | 'already_contact' | 'pending' | 'blocked' | 'daily_limit' | 'status';

export function contactRequestDenial(target: UUID, me: UUID, g: ContactGraph, status: MemberStatus): ContactDenial | null {
  if (target === me) return 'self';
  if (!can(status, 'send_contact_request')) return 'status';
  if (g.contacts.has(target)) return 'already_contact';
  if (g.blockedByMe.has(target) || g.blockedMe.has(target)) return 'blocked';
  if (g.pendingOutgoing.has(target)) return 'pending';
  if (g.sentToday >= RULES.CONTACT_REQUESTS_PER_DAY) return 'daily_limit';
  return null;
}

export const CONTACT_DENIAL_MESSAGE: Record<ContactDenial, string> = {
  self: 'Vous ne pouvez pas vous ajouter vous-même.',
  already_contact: 'Vous êtes déjà en contact.',
  pending: 'Demande déjà envoyée.',
  // Ne révèle pas qui a bloqué qui.
  blocked: 'Impossible d’envoyer une demande à ce membre.',
  daily_limit: `Limite de ${RULES.CONTACT_REQUESTS_PER_DAY} demandes par jour atteinte.`,
  status: 'Seuls les membres à jour peuvent envoyer des demandes de contact.',
};

/** On ne peut écrire en privé qu'à un contact accepté et non bloqué (R8). */
export function canSendDirect(target: UUID, g: ContactGraph, status: MemberStatus): boolean {
  return can(status, 'write_dm') && g.contacts.has(target) && !g.blockedByMe.has(target) && !g.blockedMe.has(target);
}

export function validateGroup(participantIds: UUID[], g: ContactGraph): string | null {
  if (participantIds.length + 1 > RULES.GROUP_MAX_MEMBERS) return `${RULES.GROUP_MAX_MEMBERS} personnes maximum.`;
  if (participantIds.length < 2) return 'Choisissez au moins deux contacts.';
  if (participantIds.some((id) => !g.contacts.has(id))) return 'Un groupe se crée uniquement entre vos contacts.';
  return null;
}

/** Mention obligatoire affichée dans les MP (décision D-04). */
export const DM_PRIVACY_NOTICE =
  'Les messages privés sont chiffrés pendant le transport et sur nos serveurs, mais pas de bout en bout. ' +
  'La modération ne peut lire un message que si l’un des participants le signale ; chaque consultation est journalisée.';

// --- Stories (§8.4) ----------------------------------------------------------

export function storyExpiry(createdAt: Date): Date {
  return new Date(createdAt.getTime() + RULES.STORY_TTL_HOURS * 3600_000);
}

export function isStoryAlive(story: Story, now: number): boolean {
  return new Date(story.expiresAt).getTime() > now;
}

export function canSeeStory(
  story: Story,
  viewer: { id: UUID; sectionId: UUID },
  authorSectionId: UUID,
  g: ContactGraph,
  now: number,
): boolean {
  if (!isStoryAlive(story, now)) return false;
  if (story.author.id === viewer.id) return true;
  if (g.blockedMe.has(story.author.id) || g.blockedByMe.has(story.author.id)) return false;
  if (story.isOfficial) return true;
  const vis: StoryVisibility = story.visibility;
  if (vis === 'all') return true;
  if (vis === 'city') return authorSectionId === viewer.sectionId;
  return g.contacts.has(story.author.id);
}

/** Les réponses à une story arrivent en MP, uniquement entre contacts. */
export function canReplyToStory(story: Story, g: ContactGraph): boolean {
  return g.contacts.has(story.author.id);
}

/** Barre de stories : officielles d'abord, puis non vues, puis vues ; un groupe par auteur. */
export function groupStoriesForBar(stories: Story[]): { authorId: UUID; stories: Story[]; allViewed: boolean; official: boolean }[] {
  const byAuthor = new Map<UUID, Story[]>();
  for (const s of stories) byAuthor.set(s.author.id, [...(byAuthor.get(s.author.id) ?? []), s]);
  return Array.from(byAuthor.entries())
    .map(([authorId, list]) => ({
      authorId,
      stories: list.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      allViewed: list.every((s) => s.viewedByMe),
      official: list.some((s) => s.isOfficial),
    }))
    .sort((a, b) => Number(b.official) - Number(a.official) || Number(a.allViewed) - Number(b.allViewed));
}

export function validateStory(kind: Story['kind'], opts: { videoSeconds?: number; text?: string }): string | null {
  if (kind === 'video' && (opts.videoSeconds ?? 0) > RULES.STORY_VIDEO_MAX_SECONDS) {
    return `Séquence vidéo de ${RULES.STORY_VIDEO_MAX_SECONDS} s maximum.`;
  }
  if (kind === 'text' && !opts.text?.trim()) return 'Écrivez un texte.';
  return null;
}

/** Couleurs de fond des stories texte : palette du drapeau (§8.4). */
export const STORY_BACKGROUNDS = ['#2FBF71', '#F5D547', '#F0534F', '#0A1626', '#E3B04B'];

// --- Profil (§8.5) ---------------------------------------------------------

export function visibleContactFields(
  target: Member,
  viewer: { isContact: boolean },
): { phone?: string } {
  const out: { phone?: string } = {};
  const v = target.privacy.phoneVisibleTo;
  if (v === 'members' || (v === 'contacts' && viewer.isContact)) out.phone = target.phone;
  return out;
}

export { isBureauRole };
