/**
 * Messages privés (maquette 5), contacts, profil d'un membre, signalement.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, View } from 'react-native';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { api } from '../api';
import { useSession } from '../state/session';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, space } from '../theme/tokens';
import { Avatar, Banner, Button, Card, EmptyState, Field, Header, IconButton, OfficialMark, Pill, Row, Screen, Skeleton, Text } from '../components/ui';
import { ActionSheet, Composer, MessageBubble } from '../components/chat';
import { DM_PRIVACY_NOTICE } from '../domain/social';
import { REPORT_REASONS } from '../domain/moderation';
import { normalizeMatricule } from '../domain/auth';
import { parseContactQr } from '../domain/card';
import { relativeTime } from '../domain/services';
import { BADGES } from '../domain/gamification';
import { showError, useRealtime } from '../lib/hooks';
import type { AppScreen } from '../navigation/types';
import type { Message, ReportReason } from '../domain/types';

export function ConversationsScreen({ navigation }: AppScreen<'Conversations'>) {
  const { p } = useTheme();
  const convs = useQuery({ queryKey: ['conversations'], queryFn: api.listConversations.bind(api) });
  const reqs = useQuery({ queryKey: ['contactRequests'], queryFn: api.listContactRequests.bind(api) });
  useRealtime((e) => {
    if (e.type === 'message.new' && e.data.conversationId) void convs.refetch();
    if (e.type === 'contact.request') void reqs.refetch();
  });
  const pending = reqs.data?.received.length ?? 0;
  return (
    <Screen refreshing={convs.isFetching} onRefresh={() => { void convs.refetch(); void reqs.refetch(); }}>
      <Header title="Messages privés" onBack={navigation.goBack} right={<IconButton icon="user-plus" label="Ajouter un contact" onPress={() => navigation.navigate('AddContact')} />} />
      {pending > 0 && (
        <Card style={{ marginBottom: space.lg, flexDirection: 'row', alignItems: 'center', gap: 12 }} onPress={() => navigation.navigate('ContactRequests')}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: p.gold, alignItems: 'center', justifyContent: 'center' }}>
            <Text color={p.onGold} style={{ fontFamily: fonts.bodyBold }}>{pending}</Text>
          </View>
          <Text style={{ flex: 1, fontFamily: fonts.bodySemi }}>Demande{pending > 1 ? 's' : ''} de contact</Text>
        </Card>
      )}
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.lg }}>
        <Button title="Scanner un QR" icon="maximize" variant="secondary" small onPress={() => navigation.navigate('AddContact')} style={{ flex: 1 }} />
        <Button title="Par matricule" icon="hash" variant="secondary" small onPress={() => navigation.navigate('AddContact', { matricule: '' })} style={{ flex: 1 }} />
      </View>
      {convs.isLoading && [0, 1, 2].map((i) => <Skeleton key={i} />)}
      {convs.data?.length === 0 && <EmptyState icon="message-circle" title="Aucune discussion" body="Ajoutez un membre en contact pour lui écrire en privé." />}
      {convs.data?.map((c) => (
        <Row
          key={c.id}
          title={c.title}
          subtitle={c.lastMessage ? `${c.lastMessage.body.slice(0, 60)} · ${relativeTime(c.lastMessage.createdAt)}` : 'Nouvelle discussion'}
          onPress={() => navigation.navigate('Conversation', { conversationId: c.id, title: c.title })}
          right={c.unreadCount > 0 ? (
            <View style={{ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: p.gold, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
              <Text variant="caption" color={p.onGold} style={{ fontFamily: fonts.bodyBold }}>{c.unreadCount}</Text>
            </View>
          ) : undefined}
        />
      ))}
    </Screen>
  );
}

export function ConversationScreen({ route, navigation }: AppScreen<'Conversation'>) {
  const { conversationId, title } = route.params;
  const qc = useQueryClient();
  const me = useSession((s) => s.me)!;
  const can = useSession((s) => s.can);
  const [sheet, setSheet] = useState<Message | null>(null);
  const [showNotice, setShowNotice] = useState(true);
  const key = ['dm', conversationId];
  const q = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => api.getConversationMessages(conversationId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (l) => l.nextCursor,
  });
  const messages = useMemo(() => q.data?.pages.flatMap((pg) => pg.items) ?? [], [q.data]);
  const upsert = useCallback((m: Message) => {
    qc.setQueryData(key, (old: typeof q.data) => {
      if (!old) return old;
      const exists = old.pages.some((pg) => pg.items.some((x) => x.id === m.id));
      return { ...old, pages: old.pages.map((pg, i) => ({ ...pg, items: exists ? pg.items.map((x) => (x.id === m.id ? m : x)) : i === 0 ? [m, ...pg.items] : pg.items })) };
    });
  }, [qc, conversationId]);
  useRealtime((e) => {
    if ((e.type === 'message.new' || e.type === 'message.updated') && e.data.conversationId === conversationId) upsert(e.data);
  }, { conversationId });

  return (
    <Screen scroll={false} padded={false}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header title={title} onBack={navigation.goBack} />
        {showNotice && (
          <View style={{ paddingHorizontal: 12 }}>
            <Banner tone="info" icon="lock" title="Confidentialité des messages privés" body={DM_PRIVACY_NOTICE} action="J’ai compris" onAction={() => setShowNotice(false)} />
          </View>
        )}
        <FlatList
          inverted
          data={messages}
          keyExtractor={(m) => m.id}
          onEndReached={() => q.hasNextPage && q.fetchNextPage()}
          renderItem={({ item, index }) => (
            <MessageBubble msg={item} mine={item.author.id === me.user.id} showAuthor={messages[index + 1]?.author.id !== item.author.id}
              onLongPress={() => setSheet(item)} onReact={async (e) => { try { upsert(await api.toggleReaction(item.id, e)); } catch (err) { showError(err); } }} />
          )}
          ListEmptyComponent={q.isLoading ? <Skeleton /> : <EmptyState icon="message-circle" title="Dites bonjour" />}
        />
        <Composer
          disabledReason={can('write_dm') ? null : 'Renouvelez votre cotisation pour écrire en privé.'}
          onSend={async (body) => {
            try {
              upsert(await api.sendDirectMessage(conversationId, { body }));
            } catch (e) {
              showError(e, 'Message non envoyé');
              throw e;
            }
          }}
          onTyping={() => api.sendTyping(conversationId)}
        />
      </KeyboardAvoidingView>
      <ActionSheet
        visible={!!sheet}
        onClose={() => setSheet(null)}
        onReact={sheet ? async (e) => { try { upsert(await api.toggleReaction(sheet.id, e)); } catch (err) { showError(err); } } : undefined}
        actions={sheet && sheet.author.id !== me.user.id ? [
          { label: 'Signaler ce message', icon: 'flag', danger: true, onPress: () => navigation.navigate('Report', { target: 'message', targetId: sheet.id, preview: sheet.body }) },
          { label: 'Bloquer ce membre', icon: 'slash', danger: true, onPress: async () => { await api.block(sheet.author.id, true); navigation.goBack(); } },
        ] : []}
      />
    </Screen>
  );
}

export function ContactRequestsScreen({ navigation }: AppScreen<'ContactRequests'>) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['contactRequests'], queryFn: api.listContactRequests.bind(api) });
  const answer = async (id: string, accept: boolean) => {
    try {
      await api.answerContactRequest(id, accept);
      void qc.invalidateQueries({ queryKey: ['contactRequests'] });
    } catch (e) {
      showError(e);
    }
  };
  return (
    <Screen>
      <Header title="Demandes de contact" onBack={navigation.goBack} />
      {q.data?.received.length === 0 && <EmptyState icon="user-check" title="Aucune demande" />}
      {q.data?.received.map((r) => (
        <Card key={r.id} style={{ marginBottom: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={r.from.fullName} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.bodySemi }}>{r.from.fullName}</Text>
              <Text variant="caption">{r.from.city} · {r.from.matricule}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: space.md }}>
            <Button title="Accepter" small onPress={() => answer(r.id, true)} style={{ flex: 1 }} />
            <Button title="Ignorer" small variant="secondary" onPress={() => answer(r.id, false)} style={{ flex: 1 }} />
          </View>
        </Card>
      ))}
      <Text variant="caption" style={{ marginTop: space.lg }}>Une demande ignorée n’est pas signalée à son expéditeur.</Text>
    </Screen>
  );
}

export function AddContactScreen({ route, navigation }: AppScreen<'AddContact'>) {
  const { p } = useTheme();
  // Dans le navigateur, pas de scan : saisie du matricule
  const canScan = Platform.OS !== 'web';
  const [mode, setMode] = useState<'qr' | 'matricule'>(route.params?.matricule !== undefined || !canScan ? 'matricule' : 'qr');
  const [matricule, setMatricule] = useState(route.params?.matricule ?? '');
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [loading, setLoading] = useState(false);

  const send = async (raw: string, source: 'qr' | 'matricule') => {
    const m = normalizeMatricule(raw);
    if (!m) return showError(new Error('Matricule invalide.'));
    setLoading(true);
    try {
      await api.sendContactRequest(m, source);
      navigation.replace('MemberProfile', { matricule: m });
    } catch (e) {
      showError(e);
      setScanned(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <Header title="Ajouter un contact" onBack={navigation.goBack} />
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.lg }}>
        {canScan && <Pill label="Scanner son QR" active={mode === 'qr'} onPress={() => setMode('qr')} />}
        <Pill label="Saisir son matricule" active={mode === 'matricule'} onPress={() => setMode('matricule')} />
      </View>
      {mode === 'qr' ? (
        permission?.granted ? (
          <View style={{ height: 320, borderRadius: radius.cardLg, overflow: 'hidden', backgroundColor: p.surface }}>
            <CameraView
              style={{ flex: 1 }}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={scanned ? undefined : ({ data }) => {
                const m = parseContactQr(data);
                if (!m) return; // seul le QR de contact est accepté, jamais un QR de carte
                setScanned(true);
                void send(m, 'qr');
              }}
            />
          </View>
        ) : (
          <EmptyState icon="camera" title="Accès à la caméra" body="Pour scanner le QR de contact d’un membre (Profil > Carte > QR de contact)." action="Autoriser" onAction={requestPermission} />
        )
      ) : (
        <>
          <Field label="Matricule du membre" prefix="ASEBEM-" value={matricule.replace(/^ASEBEM-?/i, '')} onChangeText={(t) => setMatricule(t.toUpperCase())} placeholder="2026-0142" autoCapitalize="characters" />
          <Button title="Envoyer la demande" onPress={() => send(matricule, 'matricule')} loading={loading} />
        </>
      )}
      <Text variant="caption" style={{ marginTop: space.lg }}>20 demandes par jour au maximum. Vous pourrez écrire en privé dès que la demande sera acceptée.</Text>
    </Screen>
  );
}

export function MemberProfileScreen({ route, navigation }: AppScreen<'MemberProfile'>) {
  const { p } = useTheme();
  const q = useQuery({ queryKey: ['member', route.params.matricule], queryFn: () => api.getMemberByMatricule(route.params.matricule) });
  const reqs = useQuery({ queryKey: ['contactRequests'], queryFn: api.listContactRequests.bind(api) });
  const m = q.data;
  const pending = reqs.data?.sent.some((r) => r.to.matricule === route.params.matricule && r.status === 'pending');
  return (
    <Screen>
      <Header title="Profil" onBack={navigation.goBack} />
      {!m ? <Skeleton height={200} /> : (
        <>
          <View style={{ alignItems: 'center', marginBottom: space.xl }}>
            <Avatar name={m.fullName} size={88} />
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md }}>
              <Text variant="screenTitle">{m.fullName}</Text>
              {m.isOfficial && <OfficialMark />}
            </View>
            <Text color={p.text2}>{m.city} · {m.school}</Text>
            <Text variant="caption">{m.field} · {m.matricule}</Text>
          </View>
          {m.badges.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.xl, justifyContent: 'center' }}>
              {m.badges.map((b) => <Pill key={b} label={BADGES[b]?.name ?? b} />)}
            </View>
          )}
          {m.isContact ? (
            <Button title="Écrire" icon="message-circle" onPress={async () => {
              try {
                const c = await api.openDirectConversation(m.id);
                navigation.replace('Conversation', { conversationId: c.id, title: m.fullName });
              } catch (e) { showError(e); }
            }} />
          ) : pending ? (
            <Banner tone="info" title="Demande envoyée" body="Vous pourrez écrire dès qu’elle sera acceptée." />
          ) : (
            <Button title="Ajouter en contact" icon="user-plus" onPress={async () => { try { await api.sendContactRequest(m.matricule, 'profile'); void reqs.refetch(); } catch (e) { showError(e); } }} />
          )}
          <Row icon="flag" title="Signaler ce profil" danger onPress={() => navigation.navigate('Report', { target: 'profile', targetId: m.id })} />
          <Row icon="slash" title="Bloquer" danger onPress={async () => { await api.block(m.id, true); navigation.goBack(); }} />
        </>
      )}
    </Screen>
  );
}

export function ReportScreen({ route, navigation }: AppScreen<'Report'>) {
  const { p } = useTheme();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const submit = async () => {
    if (!reason) return showError(new Error('Choisissez un motif.'));
    setLoading(true);
    try {
      await api.report(route.params.target, route.params.targetId, reason, comment.trim() || undefined);
      setDone(true);
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };
  if (done) {
    return (
      <Screen>
        <Header title="Signalement" onBack={navigation.goBack} />
        <Banner tone="success" title="Merci, c’est transmis" body="L’équipe de modération va examiner ce contenu. La personne signalée ne saura jamais qui l’a signalée." />
        {reason === 'threat' && <Banner tone="danger" title="Menace" body="Le modérateur de garde et le président sont alertés immédiatement. En cas de danger, appelez le 19." />}
        <Button title="Fermer" onPress={navigation.goBack} />
      </Screen>
    );
  }
  return (
    <Screen>
      <Header title="Signaler" onBack={navigation.goBack} />
      {route.params.preview && (
        <Card style={{ marginBottom: space.lg }}>
          <Text variant="bodySmall" color={p.text2} numberOfLines={3}>{route.params.preview}</Text>
        </Card>
      )}
      <Text variant="label" style={{ marginBottom: space.sm }}>Motif</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.lg }}>
        {REPORT_REASONS.map((r) => <Pill key={r.code} label={r.label} active={reason === r.code} color={r.code === 'threat' ? p.red : undefined} onPress={() => setReason(r.code)} />)}
      </View>
      <Field label="Commentaire (facultatif)" value={comment} onChangeText={setComment} multiline />
      <Text variant="caption" style={{ marginBottom: space.lg }}>Votre identité n’est jamais révélée à la personne signalée. Consultez la charte depuis Profil, Paramètres.</Text>
      <Button title="Envoyer le signalement" variant="danger" onPress={submit} loading={loading} />
    </Screen>
  );
}
