/**
 * Types métier partagés — reflet du modèle de données (cahier technique §14).
 * Les identifiants exposés sont des UUID (chaînes). Les dates sont des ISO 8601 UTC.
 * Les montants sont des chaînes décimales "200.00" (jamais de flottants pour l'argent).
 */

export type UUID = string;
export type ISODate = string;
export type Money = string; // "200.00"

export type MemberStatus =
  | 'created' // Compte créé, droit d'adhésion non payé
  | 'up_to_date' // Membre à jour
  | 'late' // Cotisation expirée depuis < 6 mois
  | 'inactive' // Cotisation expirée depuis > 6 mois
  | 'suspended' // Décision de modération
  | 'struck_off'; // Radié par le Bureau

export type RoleCode =
  | 'visitor'
  | 'member'
  | 'president'
  | 'secretary_general'
  | 'treasurer'
  | 'auditor'
  | 'communication'
  | 'events'
  | 'games'
  | 'moderator_national'
  | 'moderator_city'
  | 'city_bureau'
  | 'listener'
  | 'listener_coordinator'
  | 'card_verifier'
  | 'tech_admin';

export interface RoleAssignment {
  role: RoleCode;
  sectionId?: UUID | null; // périmètre ville ; null = national
}

export interface Section {
  id: UUID;
  name: string; // "Rabat"
  slug: string; // "rabat"
}

export interface User {
  id: UUID;
  matricule: string | null; // null avant validation de l'adhésion
  email: string;
  twoFactorEnabled: boolean;
  charterVersionAccepted: number | null;
  charterAcceptedAt: ISODate | null;
  roles: RoleAssignment[];
}

export interface PrivacySettings {
  phoneVisibleTo: 'nobody' | 'contacts' | 'members';
  emailVisibleTo: 'nobody' | 'contacts' | 'members';
  readReceipts: boolean;
  showOnline: boolean;
  hideNameInLeaderboards: boolean;
}

export interface Member {
  id: UUID;
  userId: UUID;
  firstName: string;
  lastName: string;
  phone: string;
  city: string;
  sectionId: UUID;
  school: string;
  field: string;
  arrivalDate: ISODate;
  photoUrl?: string | null;
  status: MemberStatus;
  privacy: PrivacySettings;
  badges: string[];
  clubs: UUID[];
}

export type ProductCode = 'ADHESION' | 'COTISATION';

export interface Product {
  code: ProductCode;
  label: string;
  amount: Money;
  currency: 'MAD';
  validFrom: ISODate;
  validTo: ISODate | null;
}

export type MembershipStatus = 'unpaid' | 'pending' | 'paid' | 'rejected' | 'expired';

export interface Membership {
  id: UUID;
  memberId: UUID;
  periodStart: ISODate;
  periodEnd: ISODate;
  status: MembershipStatus;
  paymentId?: UUID | null;
}

export interface Adhesion {
  memberId: UUID;
  paidAt: ISODate | null;
  waived: boolean;
  waivedReason?: string;
}

export type PaymentMethod = 'mobile_money' | 'card' | 'transfer' | 'cash';
export type PaymentStatus = 'initiated' | 'pending' | 'paid' | 'rejected' | 'refunded';

export interface Payment {
  id: UUID;
  memberId: UUID;
  product: ProductCode;
  amount: Money;
  method: PaymentMethod;
  provider?: string;
  providerReference?: string | null;
  status: PaymentStatus;
  initiatedAt: ISODate;
  validatedAt?: ISODate | null;
  rejectionReason?: string | null;
  proofs: { id: UUID; uploadedAt: ISODate; fileName: string }[];
}

export interface Receipt {
  id: UUID;
  paymentId: UUID;
  number: string; // REC-2027-000123
  product: ProductCode;
  amount: Money;
  issuedAt: ISODate;
  pdfUrl?: string;
}

export interface MemberCard {
  memberId: UUID;
  matricule: string;
  fullName: string;
  city: string;
  field: string;
  photoUrl?: string | null;
  status: MemberStatus;
  validUntil: ISODate | null;
  revokedAt: ISODate | null;
}

export type ChannelType = 'general' | 'announcements' | 'city' | 'club' | 'bureau';
export type ChannelRole = 'admin' | 'moderator' | 'member';

export interface Channel {
  id: UUID;
  type: ChannelType;
  name: string;
  slug: string;
  description: string;
  sectionId?: UUID | null;
  isReadOnly: boolean; // mode « lecture seule » temporaire
  slowModeSeconds: number;
  memberCount: number;
  onlineCount: number;
  unreadCount: number;
  pinned: boolean;
  myRole: ChannelRole | null; // null = je suis en simple lecture (canal suivi)
  followed: boolean;
}

export type ReactionEmoji = '👍' | '❤️' | '😂' | '😮' | '😢' | '🙏';

export interface Attachment {
  id: UUID;
  kind: 'image' | 'video' | 'audio' | 'file';
  url: string;
  thumbnailUrl?: string;
  size: number;
  durationSec?: number;
  mimeType: string;
  name?: string;
}

export interface PollOption {
  id: UUID;
  label: string;
  votes: number;
}

export interface Poll {
  id: UUID;
  question: string;
  options: PollOption[];
  isAnonymous: boolean;
  closesAt: ISODate | null;
  myVote: UUID | null;
}

export interface AuthorSummary {
  id: UUID;
  matricule: string;
  fullName: string;
  city: string;
  isOfficial: boolean;
  photoUrl?: string | null;
}

export interface Message {
  id: UUID;
  channelId?: UUID | null;
  conversationId?: UUID | null;
  author: AuthorSummary; // jamais nul : aucune publication anonyme (R6)
  body: string;
  kind: 'text' | 'poll' | 'system' | 'event';
  createdAt: ISODate;
  editedAt?: ISODate | null;
  deletedAt?: ISODate | null;
  isPinned: boolean;
  hiddenByModeration: boolean;
  replyToId?: UUID | null;
  attachments: Attachment[];
  reactions: Partial<Record<ReactionEmoji, number>>;
  myReactions: ReactionEmoji[];
  poll?: Poll;
  mentions: UUID[];
}

export interface Conversation {
  id: UUID;
  kind: 'direct' | 'group';
  title: string;
  participants: AuthorSummary[];
  lastMessage?: Message;
  unreadCount: number;
}

export type ContactSource = 'qr' | 'matricule' | 'profile';

export interface ContactRequest {
  id: UUID;
  from: AuthorSummary;
  to: AuthorSummary;
  status: 'pending' | 'accepted' | 'ignored';
  source: ContactSource;
  createdAt: ISODate;
}

export interface Post {
  id: UUID;
  author: AuthorSummary;
  body: string;
  scope: 'all' | 'city' | 'club';
  sectionId?: UUID | null;
  channelId?: UUID | null;
  isOfficial: boolean;
  isPinned: boolean;
  createdAt: ISODate;
  likes: number;
  likedByMe: boolean;
  commentCount: number;
  attachments: Attachment[];
  hashtags: string[];
}

export interface Comment {
  id: UUID;
  postId: UUID;
  parentId: UUID | null;
  author: AuthorSummary;
  body: string;
  createdAt: ISODate;
}

export type StoryVisibility = 'all' | 'city' | 'contacts';

export interface Story {
  id: UUID;
  author: AuthorSummary;
  kind: 'photo' | 'video' | 'text';
  mediaUrl?: string;
  text?: string;
  background?: string;
  visibility: StoryVisibility;
  isOfficial: boolean;
  ctaLabel?: string | null;
  ctaLink?: string | null;
  createdAt: ISODate;
  expiresAt: ISODate;
  viewedByMe: boolean;
  viewCount?: number; // visible de l'auteur uniquement
}

export type ReportReason =
  | 'insult'
  | 'threat'
  | 'harassment'
  | 'defamation'
  | 'sexual'
  | 'spam'
  | 'misinformation'
  | 'other';

export type ReportTarget = 'message' | 'post' | 'comment' | 'story' | 'profile';

export interface Sanction {
  level: 1 | 2 | 3 | 4;
  startsAt: ISODate;
  endsAt: ISODate | null;
  reason: string;
  scope: 'write' | 'all';
  appealed: boolean;
}

export interface AISource {
  documentId: UUID;
  title: string;
  excerpt: string;
}

export interface AIMessage {
  id: UUID;
  role: 'user' | 'assistant';
  content: string;
  sources: AISource[];
  checklist?: { label: string; done: boolean }[];
  rating?: 'useful' | 'not_useful' | null;
  createdAt: ISODate;
}

export interface QuizQuestion {
  id: UUID;
  text: string;
  choices: string[];
  category: 'benin' | 'maroc' | 'student_life' | 'asebem';
}

export interface Notification {
  id: UUID;
  type: 'message' | 'mention' | 'announcement' | 'reminder' | 'contact' | 'moderation' | 'alert';
  title: string;
  body: string;
  createdAt: ISODate;
  read: boolean;
  deepLink?: string;
}

export interface ServiceRequest {
  id: UUID;
  service: 'amci' | 'embassy' | 'schooling' | 'certificate' | 'newcomer' | 'other';
  subject: string;
  status: 'open' | 'in_progress' | 'answered' | 'closed';
  createdAt: ISODate;
  dueAt: ISODate; // réponse cible sous 24 h (R9)
  messages: { id: UUID; fromBureau: boolean; body: string; createdAt: ISODate }[];
}

export interface ApiError {
  code: string;
  message: string;
  fields?: Record<string, string[]>;
  retryAfterSec?: number;
}
