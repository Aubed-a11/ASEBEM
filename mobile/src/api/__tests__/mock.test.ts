/**
 * Parcours métier de bout en bout sur le backend simulé.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MockApi } from '../mock';
import { DEMO_CODE, DEMO_PASSWORD } from '../mockData';

const login = async (api: MockApi, m: string) => {
  const r = await api.login(m, DEMO_PASSWORD);
  assert.equal(r.kind, 'ok');
  return api;
};

test('connexion : message d’erreur identique et blocage après 5 échecs', async () => {
  const api = new MockApi();
  await assert.rejects(api.login('ASEBEM-2099-9999', 'x'), /Matricule ou mot de passe incorrect/);
  for (let i = 0; i < 5; i++) await assert.rejects(api.login('ASEBEM-2026-0142', 'mauvais'), /incorrect/);
  await assert.rejects(api.login('ASEBEM-2026-0142', DEMO_PASSWORD), /Réessayez dans 15 min/);
});

test('bureau : double authentification obligatoire', async () => {
  const api = new MockApi();
  const r = await api.login('asebem 2023 0001', DEMO_PASSWORD);
  assert.equal(r.kind, 'two_factor');
  if (r.kind === 'two_factor') {
    await assert.rejects(api.verifyTwoFactor(r.challengeId, '000000'));
    const t = await api.verifyTwoFactor(r.challengeId, DEMO_CODE);
    assert.ok(t.access);
  }
});

test('activation d’un membre existant', async () => {
  const api = new MockApi();
  const { maskedEmail } = await api.activateRequest('ASEBEM-2024-0031');
  assert.equal(maskedEmail, 'ko***@gmail.com');
  await assert.rejects(api.activateConfirm('ASEBEM-2024-0031', DEMO_CODE, 'court'));
  await api.activateConfirm('ASEBEM-2024-0031', DEMO_CODE, 'Fes-la-belle-2027');
  const me = await api.getMe();
  assert.equal(me.user.charterVersionAccepted, null); // charte à accepter
});

test('membre en retard : #général oui, canal de ville non, MP oui (D-01)', async () => {
  const api = await login(new MockApi(), 'ASEBEM-2025-0087');
  const ms = await api.getMembership();
  assert.equal(ms.status, 'late');
  assert.deepEqual(ms.due.map((d) => d.code), ['COTISATION']);
  const channels = await api.listChannels();
  const general = channels.find((c) => c.type === 'general')!;
  const casa = channels.find((c) => c.slug === 'casablanca')!;
  await api.sendChannelMessage(general.id, { body: 'Bonjour à tous' });
  await assert.rejects(api.sendChannelMessage(casa.id, { body: 'Salut Casa' }), /Renouvelez pour écrire ici/);
  const convs = await api.listContacts();
  const conv = await api.openDirectConversation(convs[0].id);
  await api.sendDirectMessage(conv.id, { body: 'Salut !' });
});

test('à jour : écrit dans sa ville, pas dans une autre ; #annonces réservé', async () => {
  const api = await login(new MockApi(), 'ASEBEM-2026-0142');
  const ch = await api.listChannels();
  await api.sendChannelMessage(ch.find((c) => c.slug === 'rabat')!.id, { body: 'Salut Rabat' });
  await assert.rejects(api.sendChannelMessage(ch.find((c) => c.slug === 'fes')!.id, { body: 'Salut Fès' }), /lecture/);
  await assert.rejects(api.sendChannelMessage(ch.find((c) => c.type === 'announcements')!.id, { body: 'x' }), /Bureau national/);
});

test('filtre automatique et anti-spam', async () => {
  const api = await login(new MockApi(), 'ASEBEM-2026-0142');
  const general = (await api.listChannels()).find((c) => c.type === 'general')!;
  await assert.rejects(api.sendChannelMessage(general.id, { body: 'espèce d’imbécile' }), /charte/);
  for (let i = 0; i < 29; i++) await api.sendChannelMessage(general.id, { body: `message ${i}` });
  await assert.rejects(api.sendChannelMessage(general.id, { body: 'un de trop' }), /trop de messages/);
});

test('inscription → paiement 300 DH → matricule, carte et deux reçus', async () => {
  const api = new MockApi();
  const { registrationId } = await api.register({
    firstName: 'Bénédicte', lastName: 'Houngbo', email: 'bene.h@gmail.com', phone: '+212600000001', sectionId: 'sec-oujda',
    school: 'ENSA Oujda', field: 'Génie industriel', arrivalDate: '2026-09-10',
  });
  await api.registerConfirm(registrationId, DEMO_CODE, 'Oujda-Soleil-2026');
  let me = await api.getMe();
  assert.equal(me.user.matricule, null);
  assert.equal(me.member.status, 'created');
  await assert.rejects(api.getCard(), /droit d’adhésion/);
  const ms = await api.getMembership();
  assert.deepEqual(ms.due.map((d) => d.code), ['ADHESION', 'COTISATION']);
  const { payments } = await api.initiatePayment(['COTISATION', 'ADHESION'], 'card');
  assert.equal(payments.length, 2);
  assert.equal(payments[0].product, 'ADHESION');
  await api.confirmProviderReturn(payments.map((p) => p.id));
  await api.confirmProviderReturn(payments.map((p) => p.id)); // idempotent
  me = await api.getMe();
  assert.match(me.user.matricule!, /^ASEBEM-\d{4}-\d{4}$/);
  assert.equal(me.member.status, 'up_to_date');
  const receipts = await api.listReceipts();
  assert.equal(receipts.length, 2);
  assert.notEqual(receipts[0].number, receipts[1].number);
  const card = await api.getCard();
  assert.equal(card.status, 'up_to_date');
  // Reconnexion par matricule
  await api.logout();
  const r = await api.login(me.user.matricule!, 'Oujda-Soleil-2026');
  assert.equal(r.kind, 'ok');
});

test('demande de service réservée aux cartes valides (R4) ; cellule d’écoute ouverte (D-02)', async () => {
  const api = await login(new MockApi(), 'ASEBEM-2025-0087');
  await assert.rejects(api.createServiceRequest('amci', 'Attestation', 'Bonjour, j’ai besoin d’une attestation.'), /carte membre valide/);
  const s = await api.createSupportRequest({ pseudonym: 'Étoile', body: 'J’ai besoin de parler à quelqu’un.', urgent: false });
  assert.ok(s.id);
});

test('contacts : demande, limite, MP interdit sans contact', async () => {
  const api = await login(new MockApi(), 'ASEBEM-2026-0142');
  await assert.rejects(api.sendContactRequest('ASEBEM-2026-0201', 'matricule'), /déjà en contact/);
  await api.sendContactRequest('ASEBEM-2026-0177', 'qr');
  await assert.rejects(api.sendContactRequest('ASEBEM-2026-0177', 'qr'), /déjà envoyée/);
  const profile = await api.getMemberByMatricule('ASEBEM-2026-0177');
  await assert.rejects(api.openDirectConversation(profile.id), /contact/);
});

test('stories : les stories expirées ne sont jamais servies', async () => {
  const api = await login(new MockApi(), 'ASEBEM-2026-0142');
  const stories = await api.listStories();
  assert.ok(stories.every((s) => new Date(s.expiresAt) > new Date()));
  assert.ok(!stories.some((s) => s.text === 'Ancienne story'));
});

test('IA : sources, refus d’inventer, détresse, quota', async () => {
  const api = await login(new MockApi(), 'ASEBEM-2026-0142');
  let streamed = '';
  const r = await api.askAI(null, 'Comment renouveler mon titre de séjour ?', (t) => (streamed += t));
  assert.ok(r.message.sources.length > 0);
  assert.ok(r.message.checklist && r.message.checklist.length > 0);
  assert.equal(streamed, r.message.content);
  const unknown = await api.askAI(r.conversationId, 'Quel temps fera-t-il demain ?', () => {});
  assert.match(unknown.message.content, /ne trouve pas/);
  const distress = await api.askAI(r.conversationId, 'je n’en peux plus', () => {});
  assert.match(distress.message.content, /Cellule d’écoute/);
  assert.equal(distress.remaining, 27);
});

test('quiz : une partie par jour, réponses jamais envoyées avant', async () => {
  const api = await login(new MockApi(), 'ASEBEM-2026-0142');
  const s = await api.getQuizToday();
  assert.equal(s.questions.length, 10);
  assert.ok(!('correct' in (s.questions[0] as object)));
  let last;
  for (const q of s.questions) last = await api.answerQuiz(s.sessionId, q.id, 0, 3000);
  assert.equal(last!.done, true);
  await assert.rejects(api.answerQuiz(s.sessionId, s.questions[0].id, 0, 1000));
  assert.equal((await api.getQuizToday()).alreadyPlayed, true);
});

test('adji : coup illégal refusé côté serveur', async () => {
  const api = await login(new MockApi(), 'ASEBEM-2026-0142');
  const g = await api.startAdji('random');
  await assert.rejects(api.playAdji(g.id, 8), /Coup impossible/);
  const after = await api.playAdji(g.id, 2);
  assert.equal(after.state.toMove, 0);
});
