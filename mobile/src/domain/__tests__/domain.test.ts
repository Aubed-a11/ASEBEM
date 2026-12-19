/**
 * Tests de la logique métier. Lancement : npm test  (node --test via tsx)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeMatricule, formatMatricule, maskEmail, checkPassword, lockoutMinutes, mustAcceptCharter,
} from '../auth';
import {
  computePeriod, computeStatus, can, amountsDue, sumMoney, formatMAD, reminderDates, addMonths,
} from '../membership';
import { canTransition, formatReceiptNumber, ReceiptSequence, WebhookDeduplicator, splitByProduct, statusAfterInitiation } from '../payments';
import { pickQr, parseContactQr, contactQrPayload } from '../card';
import {
  channelWriteDenial, validateMessage, canEditMessage, contactRequestDenial, canSendDirect, canSeeStory,
  validatePoll, extractHashtags, filterAndSortFeed,
} from '../social';
import { filterContent, SlidingWindowLimiter, shouldHide, maxSanctionLevel, linkLimitDenial } from '../moderation';
import * as Adji from '../adji';
import { quizPoints, adjiPoints, predictionPoints, cityCup, leaderboardName, activityPoints } from '../gamification';
import { aiDailyQuota, looksLikeDistress, scrubPersonalData, isQuietHour } from '../services';
import type { Channel, Membership, Message, Story, Post } from '../types';

const d = (s: string) => new Date(s);

// --- Auth ---
test('matricule : saisie tolérante', () => {
  assert.equal(normalizeMatricule('asebem 2026 0142'), 'ASEBEM-2026-0142');
  assert.equal(normalizeMatricule('2026-0142'), 'ASEBEM-2026-0142');
  assert.equal(normalizeMatricule(' ASEBEM-2026-0142 '), 'ASEBEM-2026-0142');
  assert.equal(normalizeMatricule('ASEBEM-2026-0000'), null);
  assert.equal(normalizeMatricule('ABC'), null);
  assert.equal(formatMatricule(2026, 7), 'ASEBEM-2026-0007');
});

test('e-mail masqué', () => assert.equal(maskEmail('aicha@gmail.com'), 'ai***@gmail.com'));

test('mot de passe : 10 caractères, pas courant, pas le matricule', () => {
  assert.equal(checkPassword('court').ok, false);
  assert.equal(checkPassword('azertyuiop').ok, false);
  assert.equal(checkPassword('Monxx20260142', { matricule: 'ASEBEM-2026-0142' }).ok, false);
  assert.equal(checkPassword('Soleil-de-Cotonou').ok, true);
});

test('blocage progressif 15 min puis doublement', () => {
  assert.equal(lockoutMinutes(4), 0);
  assert.equal(lockoutMinutes(5), 15);
  assert.equal(lockoutMinutes(7), 0);
  assert.equal(lockoutMinutes(10), 30);
  assert.equal(lockoutMinutes(15), 60);
});

test('charte : nouvelle version à accepter', () => {
  assert.equal(mustAcceptCharter(null, 1), true);
  assert.equal(mustAcceptCharter(1, 2), true);
  assert.equal(mustAcceptCharter(2, 2), false);
});

// --- Adhésion / états ---
const paid = (start: string, end: string): Membership => ({
  id: 'm', memberId: 'x', periodStart: start, periodEnd: end, status: 'paid',
});

test('période fixe 1er octobre → 30 septembre', () => {
  const p = computePeriod(d('2027-02-10T10:00:00Z'), 'fixed');
  assert.equal(p.start.toISOString().slice(0, 10), '2026-10-01');
  assert.equal(p.end.toISOString().slice(0, 10), '2027-09-30');
  const q = computePeriod(d('2027-10-05T10:00:00Z'), 'fixed');
  assert.equal(q.start.toISOString().slice(0, 10), '2027-10-01');
});

test('période glissante 12 mois', () => {
  const p = computePeriod(d('2027-02-10T00:00:00Z'), 'rolling');
  assert.equal(p.end.toISOString().slice(0, 10), '2028-02-09');
});

test('états : créé, à jour, en retard, inactif (D-01)', () => {
  const adh = { memberId: 'x', paidAt: '2026-10-01T00:00:00Z', waived: false };
  const ms = [paid('2026-10-01T00:00:00Z', '2027-09-30T23:59:59Z')];
  assert.equal(computeStatus({ adhesion: null, memberships: [], now: d('2027-01-01') }), 'created');
  assert.equal(computeStatus({ adhesion: adh, memberships: ms, now: d('2027-05-01') }), 'up_to_date');
  assert.equal(computeStatus({ adhesion: adh, memberships: ms, now: d('2027-12-01') }), 'late');
  assert.equal(computeStatus({ adhesion: adh, memberships: ms, now: d('2028-05-01') }), 'inactive');
  assert.equal(computeStatus({ adhesion: adh, memberships: ms, suspended: true, now: d('2027-05-01') }), 'suspended');
});

test('droits : en retard écrit dans #général et en MP seulement ; urgences pour tous (D-01, D-02)', () => {
  assert.equal(can('late', 'write_general'), true);
  assert.equal(can('late', 'write_dm'), true);
  assert.equal(can('late', 'write_reserved_channels'), false);
  assert.equal(can('late', 'use_services'), false);
  assert.equal(can('inactive', 'write_general'), false);
  for (const s of ['created', 'late', 'inactive', 'suspended', 'up_to_date'] as const) {
    assert.equal(can(s, 'emergency'), true);
    assert.equal(can(s, 'listening_cell'), true);
  }
  assert.equal(can('struck_off', 'emergency'), false);
});

test('montants dus : 300 DH la première année, 100 ensuite', () => {
  const due = amountsDue({ adhesion: null, status: 'created' });
  assert.deepEqual(due.map((x) => x.code), ['ADHESION', 'COTISATION']);
  assert.equal(sumMoney(due.map((x) => x.amount)), '300.00');
  const due2 = amountsDue({ adhesion: { memberId: 'x', paidAt: '2026-01-01', waived: false }, status: 'late' });
  assert.equal(sumMoney(due2.map((x) => x.amount)), '100.00');
  assert.equal(amountsDue({ adhesion: { memberId: 'x', paidAt: null, waived: true }, status: 'up_to_date' }).length, 0);
  assert.equal(formatMAD('1200.00'), '1\u202f200 DH');
});

test('rappels 30/7/1/0 jours puis 1/3/5 mois', () => {
  const r = reminderDates(d('2027-09-30T00:00:00Z')).map((x) => x.toISOString().slice(0, 10));
  assert.deepEqual(r, ['2027-08-31', '2027-09-23', '2027-09-29', '2027-09-30', '2027-10-30', '2027-12-30', '2028-02-29']);
  assert.equal(addMonths(d('2027-01-31T00:00:00Z'), 1).toISOString().slice(0, 10), '2027-02-28');
});

// --- Paiements ---
test('paiement : transitions et reçus', () => {
  assert.equal(canTransition('initiated', 'paid'), true);
  assert.equal(canTransition('rejected', 'paid'), false);
  assert.equal(canTransition('paid', 'rejected'), false);
  assert.equal(statusAfterInitiation('transfer'), 'pending');
  assert.equal(formatReceiptNumber(2027, 123), 'REC-2027-000123');
  const seq = new ReceiptSequence();
  assert.equal(seq.next(2027), 'REC-2027-000001');
  assert.equal(seq.next(2027), 'REC-2027-000002');
  assert.equal(seq.next(2028), 'REC-2028-000001');
  const dedup = new WebhookDeduplicator();
  assert.equal(dedup.shouldProcess('cmi', 'R1'), true);
  assert.equal(dedup.shouldProcess('cmi', 'R1'), false);
  assert.deepEqual(splitByProduct(['COTISATION', 'ADHESION']), ['ADHESION', 'COTISATION']);
});

// --- Carte ---
test('carte : QR en ligne puis repli hors ligne', () => {
  const now = 1_000_000;
  const online = { token: 'on', issuedAt: now - 70_000, expiresAt: now - 10_000, offline: false };
  const offline = { token: 'off', issuedAt: now - 3600_000, expiresAt: now + 3600_000, offline: true };
  assert.equal(pickQr(online, offline, now)?.token, 'off');
  assert.equal(parseContactQr(contactQrPayload('ASEBEM-2026-0142')), 'ASEBEM-2026-0142');
  assert.equal(parseContactQr('https://evil'), null);
});

// --- Réseau social ---
const ch = (over: Partial<Channel>): Channel => ({
  id: 'c', type: 'general', name: 'général', slug: 'general', description: '', isReadOnly: false, slowModeSeconds: 0,
  memberCount: 0, onlineCount: 0, unreadCount: 0, pinned: false, myRole: 'member', followed: true, sectionId: null, ...over,
});

test('écriture par canal', () => {
  const ctx = { status: 'up_to_date' as const, roles: [{ role: 'member' as const }], memberSectionId: 'rabat' };
  assert.equal(channelWriteDenial(ch({}), ctx), null);
  assert.equal(channelWriteDenial(ch({ type: 'announcements' }), ctx), 'announcements_bureau_only');
  assert.equal(channelWriteDenial(ch({ type: 'announcements' }), { ...ctx, roles: [{ role: 'communication' }] }), null);
  assert.equal(channelWriteDenial(ch({ type: 'city', sectionId: 'casa' }), ctx), 'other_city');
  assert.equal(channelWriteDenial(ch({ type: 'city', sectionId: 'rabat' }), ctx), null);
  assert.equal(channelWriteDenial(ch({ type: 'city', sectionId: 'rabat' }), { ...ctx, status: 'late' }), 'status_late_general_only');
  assert.equal(channelWriteDenial(ch({}), { ...ctx, status: 'late' }), null);
  assert.equal(channelWriteDenial(ch({}), { ...ctx, status: 'inactive' }), 'status_no_write');
  assert.equal(channelWriteDenial(ch({ isReadOnly: true }), ctx), 'read_only_channel');
  assert.equal(channelWriteDenial(ch({}), { ...ctx, sanctionActive: true }), 'sanctioned');
});

test('validation des messages', () => {
  assert.equal(validateMessage({ body: '  ', photos: 0 }, { isChannelAdmin: false }), 'Le message est vide.');
  assert.ok(validateMessage({ body: 'x'.repeat(4001), photos: 0 }, { isChannelAdmin: false }));
  assert.ok(validateMessage({ body: 'hello @canal', photos: 0 }, { isChannelAdmin: false }));
  assert.equal(validateMessage({ body: 'hello @canal', photos: 0 }, { isChannelAdmin: true }), null);
  assert.ok(validateMessage({ body: 'a', photos: 11 }, { isChannelAdmin: false }));
});

test('modification pendant 15 minutes', () => {
  const msg = { author: { id: 'u' }, createdAt: '2027-01-01T10:00:00Z', deletedAt: null } as unknown as Message;
  assert.equal(canEditMessage(msg, 'u', d('2027-01-01T10:14:00Z').getTime()), true);
  assert.equal(canEditMessage(msg, 'u', d('2027-01-01T10:16:00Z').getTime()), false);
  assert.equal(canEditMessage(msg, 'v', d('2027-01-01T10:01:00Z').getTime()), false);
});

test('contacts et MP sur invitation (R8)', () => {
  const g = { contacts: new Set(['a']), blockedByMe: new Set(['b']), blockedMe: new Set<string>(), pendingOutgoing: new Set(['c']), sentToday: 0 };
  assert.equal(contactRequestDenial('me', 'me', g, 'up_to_date'), 'self');
  assert.equal(contactRequestDenial('a', 'me', g, 'up_to_date'), 'already_contact');
  assert.equal(contactRequestDenial('b', 'me', g, 'up_to_date'), 'blocked');
  assert.equal(contactRequestDenial('c', 'me', g, 'up_to_date'), 'pending');
  assert.equal(contactRequestDenial('z', 'me', { ...g, sentToday: 20 }, 'up_to_date'), 'daily_limit');
  assert.equal(contactRequestDenial('z', 'me', g, 'up_to_date'), null);
  assert.equal(canSendDirect('a', g, 'up_to_date'), true);
  assert.equal(canSendDirect('a', g, 'late'), true);
  assert.equal(canSendDirect('a', g, 'inactive'), false);
  assert.equal(canSendDirect('z', g, 'up_to_date'), false);
});

test('visibilité des stories', () => {
  const now = d('2027-01-01T12:00:00Z').getTime();
  const story = {
    id: 's', author: { id: 'auth' }, visibility: 'contacts', isOfficial: false,
    createdAt: '2027-01-01T10:00:00Z', expiresAt: '2027-01-02T10:00:00Z',
  } as unknown as Story;
  const g = { contacts: new Set<string>(), blockedByMe: new Set<string>(), blockedMe: new Set<string>(), pendingOutgoing: new Set<string>(), sentToday: 0 };
  assert.equal(canSeeStory(story, { id: 'v', sectionId: 'r' }, 'r', g, now), false);
  assert.equal(canSeeStory(story, { id: 'v', sectionId: 'r' }, 'r', { ...g, contacts: new Set(['auth']) }, now), true);
  assert.equal(canSeeStory({ ...story, visibility: 'city' }, { id: 'v', sectionId: 'r' }, 'r', g, now), true);
  assert.equal(canSeeStory({ ...story, visibility: 'all' }, { id: 'v', sectionId: 'r' }, 'r', { ...g, blockedMe: new Set(['auth']) }, now), false);
  assert.equal(canSeeStory({ ...story, visibility: 'all' }, { id: 'v', sectionId: 'r' }, 'r', g, d('2027-01-02T11:00:00Z').getTime()), false);
});

test('sondages, hashtags, fil', () => {
  assert.ok(validatePoll('Q ?', ['a']));
  assert.equal(validatePoll('Q ?', ['a', 'b']), null);
  assert.ok(validatePoll('Q ?', ['a', 'A']));
  assert.deepEqual(extractHashtags('Rdv #Triduum2027 et #Triduum2027 #ok'), ['Triduum2027', 'ok']);
  const posts = [
    { id: '1', isOfficial: false, isPinned: false, createdAt: '2027-01-03T00:00:00Z', sectionId: 'r' },
    { id: '2', isOfficial: true, isPinned: true, createdAt: '2027-01-01T00:00:00Z', sectionId: null },
    { id: '3', isOfficial: false, isPinned: false, createdAt: '2027-01-02T00:00:00Z', sectionId: 'c' },
  ] as unknown as Post[];
  assert.deepEqual(filterAndSortFeed(posts, 'all', { sectionId: 'r', clubs: [] }).map((p) => p.id), ['2', '1', '3']);
  assert.deepEqual(filterAndSortFeed(posts, 'city', { sectionId: 'r', clubs: [] }).map((p) => p.id), ['1']);
});

// --- Modération ---
test('filtre automatique avec normalisation', () => {
  const banned = [
    { term: 'imbécile', language: 'fr' as const, action: 'block' as const },
    { term: 'arnaque', language: 'fr' as const, action: 'review' as const },
  ];
  assert.equal(filterContent('Espèce d’IMBÉCILE', banned).action, 'block');
  assert.equal(filterContent('espèce d’1mbécile !', banned).action, 'block');
  assert.equal(filterContent('c’est une arnaque', banned).action, 'review');
  assert.equal(filterContent('bonjour à tous', banned).action, 'allow');
});

test('anti-spam : 30 messages/min, liens des comptes récents', () => {
  const lim = new SlidingWindowLimiter(30, 60_000);
  for (let i = 0; i < 30; i++) assert.equal(lim.tryHit(i).ok, true);
  assert.equal(lim.tryHit(31).ok, false);
  assert.equal(lim.tryHit(60_001).ok, true);
  assert.ok(linkLimitDenial('https://a.ma https://b.ma', d('2027-01-01'), d('2027-01-03')));
  assert.equal(linkLimitDenial('https://a.ma https://b.ma', d('2027-01-01'), d('2027-01-10')), null);
});

test('masquage à 3 signalements ; niveaux de sanction par rôle', () => {
  assert.equal(shouldHide(2), false);
  assert.equal(shouldHide(3), true);
  assert.equal(maxSanctionLevel([{ role: 'moderator_city', sectionId: 'r' }]), 2);
  assert.equal(maxSanctionLevel([{ role: 'moderator_national' }]), 3);
  assert.equal(maxSanctionLevel([{ role: 'member' }]), 0);
});

// --- Adji ---
test('adji : conservation des graines et fin de partie', () => {
  let s = Adji.initialState(0);
  let guard = 0;
  while (!s.finished && guard++ < 400) {
    const moves = Adji.legalMoves(s);
    assert.ok(moves.length > 0);
    s = Adji.applyMove(s, Adji.greedyMove(s));
    assert.equal(Adji.checksum(s), 48);
  }
  assert.equal(s.finished, true);
});

test('adji : coup illégal refusé et prise de 2 ou 3', () => {
  const s = Adji.initialState(0);
  assert.throws(() => Adji.applyMove(s, 7));
  const custom: Adji.AdjiState = { ...Adji.initialState(0), board: [0, 0, 0, 0, 0, 2, 1, 2, 4, 4, 4, 4] };
  const after = Adji.applyMove(custom, 5); // sème en 6 et 7 → 2 et 3 → prise de 5
  assert.equal(after.scores[0], 5);
});

test('adji : grand chelem interdit', () => {
  const s: Adji.AdjiState = { ...Adji.initialState(0), board: [4, 4, 4, 4, 0, 1, 1, 0, 0, 0, 0, 0] };
  const after = Adji.applyMove(s, 5); // prendrait toutes les graines adverses
  assert.equal(after.scores[0], 0);
});

// --- Jeux ---
test('points des jeux et Coupe des villes', () => {
  assert.equal(quizPoints(7), 35);
  assert.equal(quizPoints(10), 100);
  assert.equal(adjiPoints('win', 0), 20);
  assert.equal(adjiPoints('win', 3), 0);
  assert.equal(predictionPoints({ home: 2, away: 1 }, { home: 2, away: 1 }), 30);
  assert.equal(predictionPoints({ home: 3, away: 0 }, { home: 2, away: 1 }), 10);
  assert.equal(predictionPoints({ home: 0, away: 1 }, { home: 2, away: 1 }), 0);
  const cup = cityCup([
    { sectionId: 'r', city: 'Rabat', rawPoints: 10000, upToDateMembers: 400 },
    { sectionId: 'o', city: 'Oujda', rawPoints: 3000, upToDateMembers: 60 },
  ]);
  assert.equal(cup[0].city, 'Oujda');
  assert.equal(leaderboardName('Aïcha K.', 'Rabat', true), 'Membre de Rabat');
  assert.equal(activityPoints('profile_complete', [{ reason: 'profile_complete', points: 20, at: '2027-01-01' }], undefined, d('2027-02-01')), 0);
});

// --- IA et notifications ---
test('IA : quota, détresse, données personnelles', () => {
  assert.equal(aiDailyQuota([{ role: 'member' }]), 30);
  assert.equal(aiDailyQuota([{ role: 'treasurer' }]), 100);
  assert.equal(looksLikeDistress('je n\'en peux plus, je veux mourir'), true);
  assert.equal(looksLikeDistress('comment payer ma cotisation'), false);
  assert.equal(scrubPersonalData('Je suis ASEBEM-2026-0142, a@b.ma, +212 6 12 34 56 78'), 'Je suis [matricule], [e-mail], [téléphone]');
});

test('heures calmes 23 h – 7 h, heure du Maroc', () => {
  assert.equal(isQuietHour(d('2027-01-15T23:30:00Z')), true); // 00:30 au Maroc (UTC+1)
  assert.equal(isQuietHour(d('2027-01-15T12:00:00Z')), false);
});
