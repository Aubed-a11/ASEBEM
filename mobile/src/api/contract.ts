/**
 * Contrat d'API utilisé par les écrans. Deux implémentations :
 *  - HttpApi : appelle le backend Django (routes du cahier §15, base /api/v1/).
 *  - MockApi : backend simulé en mémoire qui applique la logique métier du dossier domain/.
 * Les écrans ne connaissent que cette interface.
 */
import type {
  Adhesion, AIMessage, Channel, Comment, ContactRequest, ContactSource, Conversation, Member, MemberCard,
  MemberStatus, Membership, Message, Notification, Payment, PaymentMethod, Post, Product, ProductCode,
  Receipt, ReportReason, ReportTarget, Sanction, ServiceRequest, Story, StoryVisibility, User, UUID,
  AuthorSummary, QuizQuestion, ReactionEmoji,
} from '../domain/types';
import type { QrToken } from '../domain/card';
import type { AdjiState } from '../domain/adji';
import type { FeedFilter } from '../domain/social';
import type { CityRank } from '../domain/gamification';

export interface Tokens {
  access: string;
  refresh: string;
}

export type LoginResult =
  | { kind: 'ok'; tokens: Tokens }
  | { kind: 'two_factor'; challengeId: string; maskedEmail: string };

export interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  sectionId: UUID;
  school: string;
  field: string;
  arrivalDate: string;
}

export interface Me {
  user: User;
  member: Member;
  sanction: Sanction | null;
  accountCreatedAt: string;
}

export interface MembershipOverview {
  status: MemberStatus;
  adhesion: Adhesion | null;
  memberships: Membership[];
  validUntil: string | null;
  due: { code: ProductCode; amount: string }[];
}

export interface Charter {
  version: number;
  text: string;
  publishedAt: string;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface SendMessageInput {
  body: string;
  replyToId?: UUID;
  attachments?: { localUri: string; kind: 'image' | 'video' | 'audio' | 'file'; mimeType: string; size: number; durationSec?: number; name?: string }[];
  poll?: { question: string; options: string[]; isAnonymous: boolean; closesAt: string | null };
}

export interface QuizSession {
  sessionId: UUID;
  questions: QuizQuestion[]; // sans les bonnes réponses (§11.1)
  alreadyPlayed: boolean;
  score?: number;
}

export interface QuizAnswerResult {
  correct: boolean;
  correctIndex: number;
  explanation: string;
  done: boolean;
  totalPoints?: number;
}

export interface AdjiGame {
  id: UUID;
  opponent: AuthorSummary;
  me: 0 | 1;
  state: AdjiState;
  moveDeadline: string | null;
}

export interface Match {
  id: UUID;
  home: string;
  away: string;
  kickoff: string;
  myPrediction: { home: number; away: number } | null;
  result: { home: number; away: number } | null;
}

export interface LeaderRow {
  rank: number;
  name: string;
  city: string;
  points: number;
  isMe: boolean;
}

export interface PointsSummary {
  seasonPoints: number;
  totalPoints: number;
  cityRank: number | null;
  badges: string[];
}

export type RealtimeEvent =
  | { type: 'message.new'; data: Message }
  | { type: 'message.updated'; data: Message }
  | { type: 'message.deleted'; data: { id: UUID; channelId?: UUID; conversationId?: UUID } }
  | { type: 'reaction.updated'; data: Message }
  | { type: 'poll.updated'; data: Message }
  | { type: 'typing'; data: { targetId: UUID; user: AuthorSummary } }
  | { type: 'presence'; data: { channelId: UUID; online: number } }
  | { type: 'notification.new'; data: Notification }
  | { type: 'contact.request'; data: ContactRequest }
  | { type: 'story.new'; data: Story }
  | { type: 'adji.state'; data: AdjiGame }
  | { type: 'sanction.applied'; data: Sanction };

export interface Api {
  // Authentification (§7, §15.1)
  login(matricule: string, password: string): Promise<LoginResult>;
  verifyTwoFactor(challengeId: string, code: string): Promise<Tokens>;
  activateRequest(matricule: string): Promise<{ maskedEmail: string }>;
  activateConfirm(matricule: string, code: string, password: string): Promise<Tokens>;
  register(input: RegisterInput): Promise<{ maskedEmail: string; registrationId: string }>;
  registerConfirm(registrationId: string, code: string, password: string): Promise<Tokens>;
  passwordResetRequest(matricule: string): Promise<{ maskedEmail: string }>;
  passwordResetConfirm(matricule: string, code: string, password: string): Promise<void>;
  logout(refresh: string): Promise<void>;
  setTokens(tokens: Tokens | null): void;
  onUnauthorized(cb: () => void): void;

  getCharter(): Promise<Charter>;
  acceptCharter(version: number): Promise<void>;

  // Membre, adhésion, paiements, carte (§15.2)
  getMe(): Promise<Me>;
  updateMe(patch: Partial<Pick<Member, 'phone' | 'city' | 'sectionId' | 'school' | 'field' | 'privacy'>>): Promise<Me>;
  listSections(): Promise<{ id: UUID; name: string; slug: string }[]>;
  getMembership(): Promise<MembershipOverview>;
  getProducts(): Promise<Product[]>;
  initiatePayment(products: ProductCode[], method: PaymentMethod): Promise<{ payments: Payment[]; redirectUrl: string | null }>;
  /** Simulation uniquement : retour du prestataire (dans la vraie app, c'est le serveur qui reçoit le webhook). */
  confirmProviderReturn?(paymentIds: UUID[]): Promise<void>;
  uploadProof(paymentId: UUID, file: { uri: string; name: string; mimeType: string; size: number }): Promise<Payment>;
  listPayments(): Promise<Payment[]>;
  listReceipts(): Promise<Receipt[]>;
  receiptPdfUrl(receiptId: UUID): Promise<string>;
  getCard(): Promise<MemberCard>;
  getQr(): Promise<QrToken>;
  getOfflineQr(): Promise<QrToken>;
  getMemberByMatricule(matricule: string): Promise<AuthorSummary & { school: string; field: string; badges: string[]; isContact: boolean }>;

  // Réseau social (§15.3)
  listChannels(): Promise<Channel[]>;
  followChannel(channelId: UUID, follow: boolean): Promise<void>;
  getChannelMessages(channelId: UUID, cursor?: string | null): Promise<Page<Message>>;
  sendChannelMessage(channelId: UUID, input: SendMessageInput): Promise<Message>;
  editMessage(messageId: UUID, body: string): Promise<Message>;
  deleteMessage(messageId: UUID): Promise<void>;
  toggleReaction(messageId: UUID, emoji: ReactionEmoji): Promise<Message>;
  pinMessage(messageId: UUID, pinned: boolean): Promise<Message>;
  votePoll(pollId: UUID, optionId: UUID): Promise<Message>;
  markChannelRead(channelId: UUID): Promise<void>;

  listConversations(): Promise<Conversation[]>;
  getConversationMessages(conversationId: UUID, cursor?: string | null): Promise<Page<Message>>;
  sendDirectMessage(conversationId: UUID, input: SendMessageInput): Promise<Message>;
  openDirectConversation(userId: UUID): Promise<Conversation>;
  createGroup(title: string, userIds: UUID[]): Promise<Conversation>;

  listContactRequests(): Promise<{ received: ContactRequest[]; sent: ContactRequest[] }>;
  sendContactRequest(matricule: string, source: ContactSource): Promise<ContactRequest>;
  answerContactRequest(requestId: UUID, accept: boolean): Promise<void>;
  listContacts(): Promise<AuthorSummary[]>;
  block(userId: UUID, blocked: boolean): Promise<void>;

  getFeed(filter: FeedFilter, cursor?: string | null): Promise<Page<Post>>;
  createPost(body: string, scope: Post['scope']): Promise<Post>;
  toggleLike(postId: UUID): Promise<Post>;
  getComments(postId: UUID): Promise<Comment[]>;
  addComment(postId: UUID, body: string, parentId: UUID | null): Promise<Comment>;

  listStories(): Promise<Story[]>;
  createStory(input: { kind: Story['kind']; text?: string; background?: string; mediaUri?: string; visibility: StoryVisibility }): Promise<Story>;
  viewStory(storyId: UUID): Promise<void>;
  storyViewers(storyId: UUID): Promise<AuthorSummary[]>;

  search(q: string, type: 'members' | 'channels' | 'messages' | 'documents'): Promise<{ id: UUID; title: string; subtitle: string }[]>;

  // Modération, IA, jeux (§15.4)
  report(target: ReportTarget, targetId: UUID, reason: ReportReason, comment?: string): Promise<void>;
  appeal(sanctionId: UUID, text: string): Promise<void>;

  askAI(conversationId: UUID | null, question: string, onToken: (chunk: string) => void): Promise<{ conversationId: UUID; message: AIMessage; remaining: number }>;
  summarizeChannel(channelId: UUID): Promise<string[]>;
  rateAI(messageId: UUID, rating: 'useful' | 'not_useful'): Promise<void>;
  translate(text: string, target: 'fr' | 'darija' | 'ar' | 'en'): Promise<string>;

  getQuizToday(): Promise<QuizSession>;
  answerQuiz(sessionId: UUID, questionId: UUID, choiceIndex: number | null, elapsedMs: number): Promise<QuizAnswerResult>;
  startAdji(opponent: 'random' | UUID): Promise<AdjiGame>;
  playAdji(gameId: UUID, pit: number): Promise<AdjiGame>;
  listMatches(): Promise<Match[]>;
  predict(matchId: UUID, home: number, away: number): Promise<Match>;
  leaderboard(scope: 'city' | 'national'): Promise<LeaderRow[]>;
  cityCup(): Promise<CityRank[]>;
  myPoints(): Promise<PointsSummary>;

  // Autres modules
  listNotifications(): Promise<Notification[]>;
  markNotificationsRead(): Promise<void>;
  listServiceRequests(): Promise<ServiceRequest[]>;
  createServiceRequest(service: ServiceRequest['service'], subject: string, body: string): Promise<ServiceRequest>;
  createSupportRequest(input: { pseudonym: string | null; body: string; urgent: boolean }): Promise<{ id: UUID }>;

  // Notifications push (§3) : jeton FCM du téléphone
  registerPushToken(token: string, platform: 'android' | 'ios'): Promise<void>;
  unregisterPushToken(token: string): Promise<void>;

  // Temps réel (§15.5)
  connectRealtime(onEvent: (e: RealtimeEvent) => void): () => void;
  subscribe(target: { channelId?: UUID; conversationId?: UUID }): void;
  unsubscribe(target: { channelId?: UUID; conversationId?: UUID }): void;
  sendTyping(targetId: UUID): void;
}

export class ApiException extends Error {
  constructor(public code: string, message: string, public fields?: Record<string, string[]>, public retryAfterSec?: number, public status?: number) {
    super(message);
  }
}
