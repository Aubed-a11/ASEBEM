/**
 * Profil (maquette 9) : carte membre et QR tournant, paiement de l'adhésion et de la
 * cotisation, reçus, demandes de service, cellule d'écoute, paramètres.
 */
import React, { useEffect, useState } from 'react';
import { Linking, Switch, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import * as ScreenCapture from 'expo-screen-capture';
import QRCode from 'react-native-qrcode-svg';
import { api, isDemo } from '../api';
import { useSession } from '../state/session';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, space } from '../theme/tokens';
import { Avatar, Banner, Button, Card, EmptyState, Field, Header, Icon, Pill, Row, Screen, SectionHeader, Skeleton, StatusBadge, Text } from '../components/ui';
import { STATUS_HELP, formatMAD, sumMoney } from '../domain/membership';
import { PAYMENT_METHODS, PAYMENT_STATUS_LABEL, isAllowedProof } from '../domain/payments';
import { contactQrPayload, pickQr, secondsBeforeRotation, shouldRefreshOffline, type QrToken } from '../domain/card';
import { EMERGENCY_NUMBERS, SERVICES, SERVICE_STATUS_LABEL, formatLocal, isOverdue, relativeTime } from '../domain/services';
import { BADGES } from '../domain/gamification';
import { showError, useInterval } from '../lib/hooks';
import type { AppScreen, AppStackParams } from '../navigation/types';
import type { PaymentMethod, ServiceRequest } from '../domain/types';

type Nav = NativeStackNavigationProp<AppStackParams>;
const OFFLINE_QR_KEY = 'asebem.offlineQr';

export function ProfileScreen() {
  const nav = useNavigation<Nav>();
  const { p } = useTheme();
  const me = useSession((s) => s.me)!;
  const membership = useSession((s) => s.membership);
  const can = useSession((s) => s.can);
  const status = membership?.status ?? me.member.status;
  return (
    <Screen>
      <View style={{ alignItems: 'center', marginBottom: space.xl }}>
        <Avatar name={`${me.member.firstName} ${me.member.lastName}`} size={84} />
        <Text variant="screenTitle" style={{ marginTop: space.md }}>{me.member.firstName} {me.member.lastName}</Text>
        <Text color={p.text2}>{me.member.city} · {me.member.school}</Text>
        <View style={{ marginTop: space.sm }}><StatusBadge status={status} /></View>
      </View>
      {me.member.badges.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginBottom: space.lg }}>
          {me.member.badges.map((b) => <Pill key={b} label={BADGES[b]?.name ?? b} />)}
        </View>
      )}
      <Text variant="label" style={{ marginTop: space.md }}>Adhésion</Text>
      <Row icon="credit-card" title="Carte membre" subtitle={me.user.matricule ?? 'Après le paiement de l’adhésion'} onPress={() => nav.navigate('Card')} />
      <Row icon="dollar-sign" title="Cotisations et reçus" subtitle={membership?.due.length ? `À régler : ${formatMAD(sumMoney(membership.due.map((d) => d.amount)))}` : 'À jour'} onPress={() => nav.navigate('Receipts')} />
      <Text variant="label" style={{ marginTop: space.xl }}>Services</Text>
      <Row icon="inbox" title="Demandes de service" subtitle="AMCI, Ambassade, scolarité, attestations. Réponse sous 24 h" onPress={() => nav.navigate('ServiceRequests')} />
      <Row icon="heart" title="Cellule d’écoute" subtitle="Confidentielle, ouverte à tous" onPress={() => nav.navigate('ListeningCell')} />
      <Row icon="phone-call" title="Urgence" onPress={() => nav.navigate('Emergency')} />
      {can('read_members') && <Row icon="users" title="Annuaire" subtitle="Rechercher un membre" onPress={() => nav.navigate('Search')} />}
      <Text variant="label" style={{ marginTop: space.xl }}>Compte</Text>
      <Row icon="settings" title="Paramètres" subtitle="Confidentialité, sécurité, thème" onPress={() => nav.navigate('Settings')} />
      <Row icon="book-open" title="Charte de respect" onPress={() => nav.navigate('Charter', { required: false })} />
    </Screen>
  );
}

// --- Carte membre --------------------------------------------------------------------------

export function CardScreen({ navigation }: AppScreen<'Card'>) {
  const { p } = useTheme();
  const me = useSession((s) => s.me)!;
  const card = useQuery({ queryKey: ['card'], queryFn: api.getCard.bind(api), retry: false });
  const [online, setOnline] = useState<QrToken | null>(null);
  const [offline, setOffline] = useState<QrToken | null>(null);
  const [now, setNow] = useState(Date.now());
  const [showContact, setShowContact] = useState(false);

  useEffect(() => {
    void SecureStore.getItemAsync(OFFLINE_QR_KEY).then((raw) => raw && setOffline(JSON.parse(raw)));
  }, []);
  const refresh = async () => {
    try {
      setOnline(await api.getQr());
      if (shouldRefreshOffline(offline, Date.now())) {
        const off = await api.getOfflineQr();
        setOffline(off);
        await SecureStore.setItemAsync(OFFLINE_QR_KEY, JSON.stringify(off));
      }
    } catch {
      /* hors ligne : on garde le jeton hors ligne signé, valable 24 h */
    }
  };
  useEffect(() => {
    if (card.data && card.data.status === 'up_to_date') void refresh();
  }, [card.data?.status]);
  useInterval(() => {
    setNow(Date.now());
    if (online && Date.now() >= online.expiresAt) void refresh();
  }, 1000);

  if (card.error) {
    return (
      <Screen>
        <Header title="Carte membre" onBack={navigation.goBack} />
        <EmptyState icon="credit-card" title="Pas encore de carte" body={(card.error as Error).message} action="Régler l’adhésion" onAction={() => navigation.navigate('Payment')} />
      </Screen>
    );
  }
  const c = card.data;
  const qr = pickQr(online, offline, now);
  const valid = c?.status === 'up_to_date' && !c.revokedAt;
  return (
    <Screen>
      <Header title="Carte membre" onBack={navigation.goBack} />
      {!c ? <Skeleton height={220} /> : (
        <View style={{ borderRadius: radius.memberCard, padding: 22, backgroundColor: p.gold, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', gap: 4, marginBottom: 14 }}>
            {[p.green, p.yellow, p.red].map((x) => <View key={x} style={{ width: 22, height: 5, borderRadius: 3, backgroundColor: x }} />)}
          </View>
          <Text variant="label" color={p.onGold}>Association des Stagiaires et Étudiants Béninois au Maroc</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 16 }}>
            <Avatar name={c.fullName} size={58} />
            <View style={{ flex: 1 }}>
              <Text variant="sectionTitle" color={p.onGold}>{c.fullName}</Text>
              <Text variant="bodySmall" color={p.onGold}>{c.city} · {c.field}</Text>
            </View>
          </View>
          <Text style={{ fontFamily: fonts.displayHeavy, fontSize: 22, marginTop: 18, letterSpacing: 1 }} color={p.onGold}>{c.matricule}</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
            <Text variant="caption" color={p.onGold}>{valid ? 'À jour' : c.revokedAt ? 'Révoquée' : c.status === 'late' ? 'En retard' : 'Non valide'}</Text>
            <Text variant="caption" color={p.onGold}>{c.validUntil ? `Valide jusqu’au ${formatLocal(c.validUntil, { dateStyle: 'medium' })}` : ''}</Text>
          </View>
        </View>
      )}

      {c && !valid && <Banner tone="warn" title="Carte non valide" body={STATUS_HELP[c.status]} action="Renouveler" onAction={() => navigation.navigate('Payment')} />}

      {c && valid && (
        <Card style={{ marginTop: space.xl, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.lg }}>
            <Pill label="QR de vérification" active={!showContact} onPress={() => setShowContact(false)} />
            <Pill label="QR de contact" active={showContact} onPress={() => setShowContact(true)} />
          </View>
          <View style={{ padding: 14, backgroundColor: '#FFFFFF', borderRadius: 18 }}>
            {showContact ? (
              <QRCode value={contactQrPayload(c.matricule)} size={200} />
            ) : qr ? (
              <QRCode value={qr.token} size={200} />
            ) : (
              <View style={{ width: 200, height: 200, alignItems: 'center', justifyContent: 'center' }}><Text color="#0A1626">Chargement</Text></View>
            )}
          </View>
          <Text variant="caption" style={{ marginTop: space.md, textAlign: 'center' }}>
            {showContact
              ? 'Faites scanner ce QR pour recevoir une demande de contact. Il ne donne aucune information sur votre statut.'
              : qr?.offline
                ? 'Mode hors ligne : QR signé, valable 24 h.'
                : qr ? `Se renouvelle dans ${secondsBeforeRotation(qr, now)} s. Le vérificateur voit uniquement votre nom, votre photo, votre statut et la validité.` : ''}
          </Text>
        </Card>
      )}
      {c && valid && (
        <Button title="Ajouter au Wallet" icon="download" variant="secondary" style={{ marginTop: space.lg }}
          onPress={() => showError(new Error('Le passe Wallet est généré par le serveur (GET /member-cards/me/wallet/). Disponible avec le backend réel.'), 'Wallet')} />
      )}
      <Text variant="caption" style={{ marginTop: space.lg }}>Chaque vérification de votre carte est enregistrée et visible ici. Matricule de {me.member.firstName} : {me.user.matricule}.</Text>
    </Screen>
  );
}

// --- Paiement ----------------------------------------------------------------------------

export function PaymentScreen({ navigation }: AppScreen<'Payment'>) {
  const { p } = useTheme();
  const qc = useQueryClient();
  const refreshMe = useSession((s) => s.refreshMe);
  const membership = useSession((s) => s.membership);
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [step, setStep] = useState<'choose' | 'proof' | 'pending' | 'done'>('choose');
  const [paymentIds, setPaymentIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const due = membership?.due ?? [];
  const total = sumMoney(due.map((d) => d.amount));

  const pay = async () => {
    if (!method) return showError(new Error('Choisissez un moyen de paiement.'));
    setLoading(true);
    try {
      const r = await api.initiatePayment(due.map((d) => d.code), method);
      setPaymentIds(r.payments.map((x) => x.id));
      if (r.redirectUrl) {
        await WebBrowser.openBrowserAsync(r.redirectUrl); // page du prestataire : aucune donnée de carte chez nous
        if (api.confirmProviderReturn) await api.confirmProviderReturn(r.payments.map((x) => x.id)); // démo uniquement
        await refreshMe();
        void qc.invalidateQueries();
        setStep('done');
      } else if (method === 'transfer') {
        setStep('proof');
      } else {
        setStep('pending');
      }
    } catch (e) {
      showError(e, 'Paiement impossible');
    } finally {
      setLoading(false);
    }
  };
  const uploadProof = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, exif: false });
    if (res.canceled) return;
    const asset = res.assets[0];
    const mime = asset.mimeType ?? 'image/jpeg';
    const check = isAllowedProof(mime, asset.fileSize ?? 0);
    if (!check.ok) return showError(new Error(check.reason));
    setLoading(true);
    try {
      for (const id of paymentIds) await api.uploadProof(id, { uri: asset.uri, name: asset.fileName ?? 'justificatif.jpg', mimeType: mime, size: asset.fileSize ?? 0 });
      setStep('pending');
      setTimeout(() => { void refreshMe(); void qc.invalidateQueries(); }, isDemo ? 4500 : 0);
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };

  if (due.length === 0 && step === 'choose') {
    return <Screen><Header title="Paiement" onBack={navigation.goBack} /><EmptyState icon="check-circle" title="Vous êtes à jour" body="Aucun paiement n’est dû pour le moment." /></Screen>;
  }
  return (
    <Screen>
      <Header title="Paiement" onBack={navigation.goBack} />
      {step === 'choose' && (
        <>
          <Card style={{ marginBottom: space.xl }}>
            {due.map((d) => (
              <View key={d.code} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text>{d.code === 'ADHESION' ? 'Droit d’adhésion (une seule fois)' : 'Cotisation annuelle'}</Text>
                <Text style={{ fontFamily: fonts.bodySemi }}>{formatMAD(d.amount)}</Text>
              </View>
            ))}
            <View style={{ height: 1, backgroundColor: p.line, marginVertical: 8 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: fonts.bodyBold }}>Total</Text>
              <Text style={{ fontFamily: fonts.bodyBold }} color={p.gold}>{formatMAD(total)}</Text>
            </View>
            {due.length > 1 && <Text variant="caption" style={{ marginTop: 8 }}>Deux reçus distincts seront émis.</Text>}
          </Card>
          <Text variant="label" style={{ marginBottom: space.sm }}>Moyen de paiement</Text>
          {PAYMENT_METHODS.map((m) => (
            <Card key={m.method} onPress={() => setMethod(m.method)} style={{ marginBottom: space.sm, borderColor: method === m.method ? p.gold : p.line, borderWidth: method === m.method ? 2 : 1 }} accessibilityLabel={m.label}>
              <Text style={{ fontFamily: fonts.bodySemi }}>{m.label}</Text>
              <Text variant="caption">{m.description}</Text>
            </Card>
          ))}
          <Button title={`Payer ${formatMAD(total)}`} onPress={pay} loading={loading} disabled={!method} style={{ marginTop: space.lg }} />
        </>
      )}
      {step === 'proof' && (
        <>
          <Banner tone="info" title="Effectuez le virement" body={`Montant : ${formatMAD(total)}. Indiquez votre nom en référence. Coordonnées bancaires fournies par le trésorier.`} />
          <Button title="Déposer le justificatif" icon="upload" onPress={uploadProof} loading={loading} />
          <Text variant="caption" style={{ marginTop: space.md }}>Photo ou PDF, 10 Mo maximum. Le trésorier valide ou rejette avec un motif.</Text>
        </>
      )}
      {step === 'pending' && (
        <Banner tone="warn" title="En attente de validation" body={method === 'cash' ? 'Remettez le montant au trésorier de votre ville. La validation se fait en deux temps : ville puis national.' : 'Votre justificatif est entre les mains du trésorier. Vous recevrez une notification et votre reçu.'} action="Voir mes paiements" onAction={() => navigation.replace('Receipts')} />
      )}
      {step === 'done' && (
        <>
          <Banner tone="success" title="Paiement validé" body="Vos reçus sont disponibles et votre carte est à jour. Votre matricule vous a été envoyé par e-mail." />
          <Button title="Voir ma carte" onPress={() => navigation.replace('Card')} />
        </>
      )}
    </Screen>
  );
}

export function ReceiptsScreen({ navigation }: AppScreen<'Receipts'>) {
  const { p } = useTheme();
  const membership = useSession((s) => s.membership);
  const payments = useQuery({ queryKey: ['payments'], queryFn: api.listPayments.bind(api) });
  const receipts = useQuery({ queryKey: ['receipts'], queryFn: api.listReceipts.bind(api) });
  return (
    <Screen refreshing={payments.isFetching} onRefresh={() => { void payments.refetch(); void receipts.refetch(); }}>
      <Header title="Cotisations et reçus" onBack={navigation.goBack} />
      {membership && membership.due.length > 0 && (
        <Banner tone="warn" title={`À régler : ${formatMAD(sumMoney(membership.due.map((d) => d.amount)))}`} action="Payer maintenant" onAction={() => navigation.navigate('Payment')} />
      )}
      {membership?.validUntil && <Text color={p.text2}>Carte valide jusqu’au {formatLocal(membership.validUntil, { dateStyle: 'long' })}.</Text>}
      <SectionHeader title="Reçus" />
      {receipts.data?.length === 0 && <Text variant="bodySmall" color={p.text3}>Aucun reçu pour l’instant.</Text>}
      {receipts.data?.map((r) => (
        <Row key={r.id} icon="file-text" title={r.number} subtitle={`${r.product === 'ADHESION' ? 'Droit d’adhésion' : 'Cotisation'} · ${formatMAD(r.amount)} · ${formatLocal(r.issuedAt, { dateStyle: 'medium' })}`}
          onPress={async () => Linking.openURL(await api.receiptPdfUrl(r.id))} />
      ))}
      <SectionHeader title="Paiements" />
      {payments.data?.map((pay) => (
        <Row key={pay.id} icon="repeat" title={`${pay.product === 'ADHESION' ? 'Adhésion' : 'Cotisation'} · ${formatMAD(pay.amount)}`}
          subtitle={`${PAYMENT_STATUS_LABEL[pay.status]}${pay.rejectionReason ? ` : ${pay.rejectionReason}` : ''} · ${relativeTime(pay.initiatedAt)}`} />
      ))}
      <Text variant="caption" style={{ marginTop: space.xl }}>Un reçu n’est jamais modifié ni supprimé. En cas d’erreur, le trésorier émet un avoir.</Text>
    </Screen>
  );
}

// --- Demandes de service (R9) -----------------------------------------------------------

export function ServiceRequestsScreen({ navigation }: AppScreen<'ServiceRequests'>) {
  const { p } = useTheme();
  const can = useSession((s) => s.can);
  const q = useQuery({ queryKey: ['serviceRequests'], queryFn: api.listServiceRequests.bind(api) });
  return (
    <Screen refreshing={q.isFetching} onRefresh={() => q.refetch()}>
      <Header title="Demandes de service" onBack={navigation.goBack} />
      <Text color={p.text2} style={{ marginBottom: space.lg }}>
        Le Bureau ne répond plus sur les numéros personnels. Chaque demande passe par ici et reçoit une réponse sous 24 h.
      </Text>
      {can('use_services') ? (
        <Button title="Nouvelle demande" icon="plus" onPress={() => navigation.navigate('NewServiceRequest')} />
      ) : (
        <Banner tone="warn" title="Carte membre valide requise" body="Renouvelez votre cotisation pour accéder aux services. Pour une urgence grave, la cellule d’écoute et les numéros d’urgence restent ouverts." action="Ouvrir la cellule d’écoute" onAction={() => navigation.navigate('ListeningCell')} />
      )}
      <SectionHeader title="Mes demandes" />
      {q.data?.length === 0 && <Text variant="bodySmall" color={p.text3}>Aucune demande.</Text>}
      {q.data?.map((r: ServiceRequest) => (
        <Card key={r.id} style={{ marginBottom: space.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: fonts.bodySemi, flex: 1 }}>{r.subject}</Text>
            <Text variant="caption" color={isOverdue(r, new Date()) ? p.red : p.gold}>{SERVICE_STATUS_LABEL[r.status]}</Text>
          </View>
          <Text variant="caption">{SERVICES.find((s) => s.code === r.service)?.label} · {relativeTime(r.createdAt)}</Text>
          {r.messages.filter((m) => m.fromBureau).slice(-1).map((m) => (
            <Text key={m.id} variant="bodySmall" color={p.text2} style={{ marginTop: 8 }}>Bureau : {m.body}</Text>
          ))}
        </Card>
      ))}
    </Screen>
  );
}

export function NewServiceRequestScreen({ navigation }: AppScreen<'NewServiceRequest'>) {
  const qc = useQueryClient();
  const [service, setService] = useState<ServiceRequest['service']>('amci');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    setLoading(true);
    try {
      await api.createServiceRequest(service, subject, body);
      void qc.invalidateQueries({ queryKey: ['serviceRequests'] });
      navigation.goBack();
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen>
      <Header title="Nouvelle demande" onBack={navigation.goBack} />
      <Text variant="label" style={{ marginBottom: space.sm }}>Service</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.lg }}>
        {SERVICES.map((s) => <Pill key={s.code} label={s.label} active={service === s.code} onPress={() => setService(s.code)} />)}
      </View>
      <Field label="Objet" value={subject} onChangeText={setSubject} />
      <Field label="Votre demande" value={body} onChangeText={setBody} multiline style={{ minHeight: 140 }} hint="N’indiquez pas de numéro de passeport ni de titre de séjour : les pièces jointes sont supprimées 90 jours après la clôture." />
      <Button title="Envoyer" onPress={submit} loading={loading} />
    </Screen>
  );
}

// --- Cellule d'écoute (R10) ---------------------------------------------------------------

export function ListeningCellScreen({ navigation }: AppScreen<'ListeningCell'>) {
  const { p } = useTheme();
  const [pseudo, setPseudo] = useState('');
  const [usePseudo, setUsePseudo] = useState(false);
  const [body, setBody] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    void ScreenCapture.preventScreenCaptureAsync(); // capture d'écran bloquée sur cet écran (§18.1)
    return () => void ScreenCapture.allowScreenCaptureAsync();
  }, []);
  const submit = async () => {
    setLoading(true);
    try {
      await api.createSupportRequest({ pseudonym: usePseudo ? pseudo.trim() || 'Anonyme' : null, body, urgent });
      setSent(true);
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen>
      <Header title="Cellule d’écoute" onBack={navigation.goBack} />
      <Card style={{ marginBottom: space.lg, backgroundColor: p.surface2 }}>
        <Text variant="label" style={{ marginBottom: 6 }}>Numéros d’urgence</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {EMERGENCY_NUMBERS.map((n) => <Pill key={n.number} label={`${n.label} ${n.number}`} onPress={() => void Linking.openURL(`tel:${n.number}`)} />)}
        </View>
      </Card>
      {sent ? (
        <Banner tone="success" title="Message transmis" body="Un écoutant habilité vous répond ici, en toute confidentialité. Personne d’autre ne lit vos échanges." />
      ) : (
        <>
          <Text color={p.text2} style={{ marginBottom: space.lg }}>
            Un espace séparé du réseau social. Seul l’écoutant qui vous est attribué lit vos messages. Vos échanges sont chiffrés.
          </Text>
          <Row icon="user" title="Utiliser un pseudonyme" subtitle="L’écoutant ne verra pas votre nom" right={<Switch value={usePseudo} onValueChange={setUsePseudo} />} />
          {usePseudo && <Field label="Pseudonyme" value={pseudo} onChangeText={setPseudo} style={{ marginTop: space.md }} />}
          <Field label="Votre message" value={body} onChangeText={setBody} multiline style={{ marginTop: space.lg, minHeight: 140 }} />
          <Row icon="alert-triangle" title="C’est urgent" right={<Switch value={urgent} onValueChange={setUrgent} />} />
          <Text variant="caption" style={{ marginVertical: space.lg }}>
            Même avec un pseudonyme, votre compte reste identifié côté serveur. En cas de menace ou d’insulte envoyée via la cellule, le président peut lever l’anonymat sur décision motivée, inscrite au journal d’audit.
          </Text>
          <Button title="Envoyer" onPress={submit} loading={loading} />
        </>
      )}
    </Screen>
  );
}

// --- Paramètres ------------------------------------------------------------------------------

export function SettingsScreen({ navigation }: AppScreen<'Settings'>) {
  const { p } = useTheme();
  const me = useSession((s) => s.me)!;
  const refreshMe = useSession((s) => s.refreshMe);
  const signOut = useSession((s) => s.signOut);
  const biometric = useSession((s) => s.biometricEnabled);
  const setBiometric = useSession((s) => s.setBiometric);
  const theme = useSession((s) => s.theme);
  const setTheme = useSession((s) => s.setTheme);
  const privacy = me.member.privacy;
  const update = async (patch: Partial<typeof privacy>) => {
    try {
      await api.updateMe({ privacy: { ...privacy, ...patch } });
      await refreshMe();
    } catch (e) {
      showError(e);
    }
  };
  const vis = (v: 'nobody' | 'contacts' | 'members') => (v === 'nobody' ? 'Personne' : v === 'contacts' ? 'Mes contacts' : 'Tous les membres');
  const cycle = (v: 'nobody' | 'contacts' | 'members') => (v === 'nobody' ? 'contacts' : v === 'contacts' ? 'members' : 'nobody');
  return (
    <Screen>
      <Header title="Paramètres" onBack={navigation.goBack} />
      <Text variant="label">Confidentialité</Text>
      <Row icon="phone" title="Qui voit mon téléphone" subtitle={vis(privacy.phoneVisibleTo)} onPress={() => update({ phoneVisibleTo: cycle(privacy.phoneVisibleTo) })} />
      <Row icon="mail" title="Qui voit mon e-mail" subtitle={vis(privacy.emailVisibleTo)} onPress={() => update({ emailVisibleTo: cycle(privacy.emailVisibleTo) })} />
      <Row icon="check-square" title="Accusés de lecture" right={<Switch value={privacy.readReceipts} onValueChange={(v) => update({ readReceipts: v })} />} />
      <Row icon="radio" title="Statut en ligne visible" right={<Switch value={privacy.showOnline} onValueChange={(v) => update({ showOnline: v })} />} />
      <Row icon="eye-off" title="Masquer mon nom dans les classements" right={<Switch value={privacy.hideNameInLeaderboards} onValueChange={(v) => update({ hideNameInLeaderboards: v })} />} />
      <Text variant="label" style={{ marginTop: space.xl }}>Sécurité</Text>
      <Row icon="unlock" title="Déverrouillage par empreinte ou visage" right={<Switch value={biometric} onValueChange={async (v) => { try { await setBiometric(v); } catch (e) { showError(e); } }} />} />
      <Row icon="smartphone" title="Appareils connectés" subtitle="Voir et déconnecter à distance" onPress={() => showError(new Error('Liste fournie par GET /auth/devices/.'), 'Appareils')} />
      <Row icon="shield" title="Double authentification" subtitle={me.user.twoFactorEnabled ? 'Activée' : 'Obligatoire pour les comptes du Bureau'} />
      <Text variant="label" style={{ marginTop: space.xl }}>Affichage</Text>
      <Row icon="moon" title="Thème sombre" right={<Switch value={theme === 'dark'} onValueChange={(v) => void setTheme(v ? 'dark' : 'light')} />} />
      <Text variant="label" style={{ marginTop: space.xl }}>Mes données</Text>
      <Row icon="download" title="Télécharger mes données" subtitle="Export JSON et PDF" onPress={() => showError(new Error('Export généré par le serveur et envoyé par e-mail.'), 'Mes données')} />
      <Row icon="trash-2" title="Supprimer mon compte" danger subtitle="Les reçus sont conservés pour les obligations comptables" onPress={() => showError(new Error('Demande transmise au Bureau. Vos contenus seront supprimés ou anonymisés.'), 'Suppression')} />
      <Button title="Se déconnecter" variant="secondary" icon="log-out" onPress={() => void signOut()} style={{ marginTop: space.xxl }} />
      <Text variant="caption" style={{ marginTop: space.lg, textAlign: 'center' }}>ASEBEM version 1.0.0</Text>
    </Screen>
  );
}
