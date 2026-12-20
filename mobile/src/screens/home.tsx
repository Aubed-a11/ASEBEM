/**
 * Accueil (maquette écran 2), notifications, charte, urgences.
 */
import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../api';
import { useSession } from '../state/session';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, space } from '../theme/tokens';
import { useLayout } from '../theme/layout';
import {
  Avatar, Banner, Button, Card, EmptyState, Header, Icon, IconButton, OfficialMark, Row, Screen, SectionHeader, Skeleton,
  StatusBadge, Text, type IconName,
} from '../components/ui';
import { STATUS_HELP, daysUntil, formatMAD, sumMoney } from '../domain/membership';
import { groupStoriesForBar } from '../domain/social';
import { EMERGENCY_NUMBERS, formatLocal, relativeTime } from '../domain/services';
import { showError, useRealtime } from '../lib/hooks';
import { onForegroundPush } from '../lib/push';
import type { AppScreen, AppStackParams } from '../navigation/types';

type Nav = NativeStackNavigationProp<AppStackParams>;

export function HomeScreen() {
  const nav = useNavigation<Nav>();
  const { p } = useTheme();
  const { medium, wide } = useLayout();
  const qc = useQueryClient();
  const me = useSession((s) => s.me)!;
  const membership = useSession((s) => s.membership);
  const refreshMe = useSession((s) => s.refreshMe);
  const can = useSession((s) => s.can);

  const stories = useQuery({ queryKey: ['stories'], queryFn: api.listStories.bind(api), enabled: can('read_members') });
  const channels = useQuery({ queryKey: ['channels'], queryFn: api.listChannels.bind(api), enabled: can('read_members') });
  const feed = useQuery({ queryKey: ['feed', 'official'], queryFn: () => api.getFeed('official'), enabled: can('read_members') });
  const notifs = useQuery({ queryKey: ['notifications'], queryFn: api.listNotifications.bind(api) });
  const convs = useQuery({ queryKey: ['conversations'], queryFn: api.listConversations.bind(api), enabled: can('read_members') });
  const requests = useQuery({ queryKey: ['contactRequests'], queryFn: api.listContactRequests.bind(api), enabled: can('read_members') });

  // Notification push reçue app ouverte : on rafraîchit l'accueil, sans bannière par-dessus
  React.useEffect(() => onForegroundPush(() => {
    void qc.invalidateQueries({ queryKey: ['notifications'] });
    void refreshMe();
  }), []);

  useRealtime((e) => {
    if (e.type === 'notification.new') {
      void qc.invalidateQueries({ queryKey: ['notifications'] });
      void refreshMe();
    }
    if (e.type === 'story.new') void qc.invalidateQueries({ queryKey: ['stories'] });
  });

  const refreshing = stories.isFetching || channels.isFetching;
  const onRefresh = () => {
    void refreshMe();
    void qc.invalidateQueries();
  };
  const unreadNotifs = notifs.data?.filter((n) => !n.read).length ?? 0;
  const unreadDm = (convs.data?.reduce((s, c) => s + c.unreadCount, 0) ?? 0) + (requests.data?.received.length ?? 0);
  const status = membership?.status ?? me.member.status;
  const groups = groupStoriesForBar(stories.data ?? []);
  const hot = (channels.data ?? []).filter((c) => c.unreadCount > 0).sort((a, b) => b.unreadCount - a.unreadCount).slice(0, 3);
  const days = membership?.validUntil ? daysUntil(new Date(membership.validUntil), new Date()) : null;

  const fullName = `${me.member.firstName} ${me.member.lastName}`;
  const hello = new Date().getHours() >= 18 ? 'Bonsoir' : 'Bonjour';

  const storiesBar = can('read_members') ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: medium ? 0 : -20, marginBottom: space.xl }} contentContainerStyle={{ paddingHorizontal: medium ? 0 : 20, gap: 14 }}>
      {can('post_story') && (
        <Pressable onPress={() => nav.navigate('StoryCreate')} accessibilityRole="button" accessibilityLabel="Publier une story" style={{ alignItems: 'center', width: 68 }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderStyle: 'dashed', borderColor: p.line2, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="plus" color={p.gold} />
          </View>
          <Text variant="caption" style={{ marginTop: 6 }}>Ma story</Text>
        </Pressable>
      )}
      {stories.isLoading && [0, 1, 2, 3].map((i) => <Skeleton key={i} height={64} style={{ width: 64, borderRadius: 32 }} />)}
      {groups.map((g, i) => (
        <Pressable
          key={g.authorId}
          onPress={() => nav.navigate('StoryViewer', { stories: groups.slice(i).flatMap((x) => x.stories), startIndex: 0 })}
          accessibilityRole="button"
          accessibilityLabel={`Story de ${g.stories[0].author.fullName}${g.allViewed ? ', vue' : ', non vue'}`}
          style={{ alignItems: 'center', width: 68 }}
        >
          <Avatar name={g.stories[0].author.fullName} size={56} ring={g.allViewed ? 'seen' : 'unseen'} />
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
            <Text variant="caption" numberOfLines={1} style={{ maxWidth: g.official ? 50 : 68 }}>{g.official ? 'Bureau' : g.stories[0].author.fullName.split(' ')[0]}</Text>
            {g.official && <OfficialMark />}
          </View>
        </Pressable>
      ))}
    </ScrollView>
  ) : null;

  // Carte membre dessinée comme une vraie carte : bandeau aux couleurs du drapeau, matricule en grand
  const memberCard = (
    <Pressable
      onPress={() => nav.navigate(status === 'up_to_date' ? 'Card' : 'Payment')}
      accessibilityRole="button"
      accessibilityLabel="Ma carte membre"
      style={({ pressed }) => ({
        borderRadius: radius.memberCard, overflow: 'hidden', backgroundColor: p.surface2, borderWidth: 1, borderColor: p.line2,
        opacity: pressed ? 0.92 : 1, minHeight: 210,
      })}
    >
      <View style={{ flexDirection: 'row', height: 8 }}>
        <View style={{ flex: 1, backgroundColor: p.green }} />
        <View style={{ flex: 1, backgroundColor: p.yellow }} />
        <View style={{ flex: 1, backgroundColor: p.red }} />
      </View>
      <Text style={{ position: 'absolute', right: -10, bottom: -34, fontFamily: fonts.displayHeavy, fontSize: 120, lineHeight: 120, opacity: 0.05 }} color={p.text}>ASEBEM</Text>
      <View style={{ padding: 22, flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: fonts.displayHeavy, fontSize: 16, letterSpacing: 2 }} color={p.gold}>ASEBEM</Text>
          <StatusBadge status={status} />
        </View>
        <Text variant="label" style={{ marginTop: 26 }}>Matricule</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 32, letterSpacing: 1.5, marginTop: 2 }}>
          {me.user.matricule ?? 'En attente'}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 18, gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodySemi }}>{fullName}</Text>
            <Text variant="caption" color={p.text2} style={{ marginTop: 2 }}>
              {status === 'up_to_date' && days !== null
                ? days <= 30 ? `Expire dans ${days} jour${days > 1 ? 's' : ''}` : `Valide jusqu’au ${formatLocal(membership!.validUntil!, { dateStyle: 'long' })}`
                : STATUS_HELP[status]}
            </Text>
          </View>
          {membership && membership.due.length > 0 && (
            <Button title={`Régler ${formatMAD(sumMoney(membership.due.map((d) => d.amount)))}`} onPress={() => nav.navigate('Payment')} small />
          )}
        </View>
      </View>
    </Pressable>
  );

  const actions: { label: string; hint: string; icon: IconName; color: string; go: () => void }[] = [
    { label: 'Ma carte', hint: 'QR à présenter', icon: 'credit-card', color: p.gold, go: () => nav.navigate('Card') },
    { label: 'Cotisation', hint: 'Payer, reçus', icon: 'dollar-sign', color: p.green, go: () => nav.navigate('Payment') },
    { label: 'Demandes', hint: 'Attestations, aides', icon: 'file-text', color: p.yellow, go: () => nav.navigate('ServiceRequests') },
    { label: 'Écoute', hint: 'Confidentiel', icon: 'heart', color: p.red, go: () => nav.navigate('ListeningCell') },
  ];
  const quickActions = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: space.lg }}>
      {actions.map((a) => (
        <Pressable key={a.label} onPress={a.go} accessibilityRole="button" accessibilityLabel={a.label}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
            flexGrow: 1, flexBasis: medium ? 0 : '46%', minWidth: 140, padding: 16, borderRadius: radius.card,
            backgroundColor: hovered ? p.surface2 : p.surface, borderWidth: 1, borderColor: p.line, opacity: pressed ? 0.85 : 1,
          })}>
          <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: a.color + '22', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={a.icon} size={19} color={a.color} />
          </View>
          <Text style={{ fontFamily: fonts.bodySemi, marginTop: 12 }}>{a.label}</Text>
          <Text variant="caption" style={{ marginTop: 2 }}>{a.hint}</Text>
        </Pressable>
      ))}
    </View>
  );

  const news = can('read_members') ? (
    <>
      <SectionHeader title="Actualités du Bureau" action="Tout le fil" onAction={() => nav.navigate('Tabs', { screen: 'Community' } as never)} />
      {feed.isLoading && <Skeleton height={120} />}
      {feed.data?.items.length === 0 && <EmptyState icon="volume-2" title="Pas encore d’annonce" body="Les annonces officielles du Bureau apparaîtront ici." />}
      {feed.data?.items.slice(0, wide ? 5 : 3).map((post) => (
        <Card key={post.id} style={{ marginBottom: space.md }} onPress={() => nav.navigate('PostDetail', { postId: post.id })}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <Avatar name={post.author.fullName} size={34} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ fontFamily: fonts.bodySemi }}>{post.author.fullName}</Text>
                {post.isOfficial && <OfficialMark />}
              </View>
              <Text variant="caption">{relativeTime(post.createdAt)}</Text>
            </View>
          </View>
          <Text numberOfLines={wide ? 6 : 4} style={{ lineHeight: 22 }}>{post.body}</Text>
        </Card>
      ))}
    </>
  ) : null;

  const side = (
    <>
      {hot.length > 0 && (
        <>
          <SectionHeader title="Ça bouge en ce moment" />
          <Card style={{ paddingVertical: 4 }}>
            {hot.map((c) => (
              <Row key={c.id} icon="hash" title={c.type === 'club' ? c.name : `#${c.name}`} subtitle={`${c.unreadCount} nouveau${c.unreadCount > 1 ? 'x' : ''} message${c.unreadCount > 1 ? 's' : ''} · ${c.onlineCount} en ligne`}
                onPress={() => nav.navigate('Channel', { channelId: c.id, title: c.type === 'club' ? c.name : `#${c.name}` })} />
            ))}
          </Card>
        </>
      )}
      <Card style={{ marginTop: space.xl, flexDirection: 'row', alignItems: 'center', gap: 14 }} onPress={() => nav.navigate('Tabs', { screen: 'AI' } as never)} accessibilityLabel="Poser une question à l’assistant">
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: p.green + '22', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="book-open" color={p.green} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.bodySemi }}>Une question sur l’association ?</Text>
          <Text variant="caption">Réponses tirées des textes officiels, avec leurs sources.</Text>
        </View>
        <Icon name="chevron-right" color={p.text3} />
      </Card>
      {!wide && (
        <Card style={{ marginTop: space.md, flexDirection: 'row', alignItems: 'center', gap: 14, borderColor: p.red + '55' }} onPress={() => nav.navigate('Emergency')} accessibilityLabel="Urgence">
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: p.red + '22', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="phone-call" color={p.red} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodySemi }}>Urgence</Text>
            <Text variant="caption">Numéros des secours et cellule d’écoute</Text>
          </View>
          <Icon name="chevron-right" color={p.text3} />
        </Card>
      )}
    </>
  );

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh} width="wide">
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginBottom: space.xl }}>
        <View style={{ flex: 1 }}>
          <Text variant="label" color={p.gold}>{formatLocal(new Date().toISOString(), { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
          <Text style={{ fontFamily: fonts.displayHeavy, fontSize: medium ? 40 : 32, lineHeight: medium ? 46 : 38, marginTop: 4 }}>
            {hello}, {me.member.firstName}
          </Text>
        </View>
        <IconButton icon="search" label="Rechercher" onPress={() => nav.navigate('Search')} />
        {!wide && <IconButton icon="message-circle" label="Messages privés" badge={unreadDm} onPress={() => nav.navigate('Conversations')} />}
        {!wide && <IconButton icon="bell" label="Notifications" badge={unreadNotifs} onPress={() => nav.navigate('Notifications')} />}
      </View>

      {me.sanction && (
        <Banner tone="danger" title="Sanction en cours" body={`${me.sanction.reason}${me.sanction.endsAt ? `, jusqu’au ${formatLocal(me.sanction.endsAt)}` : ''}`} />
      )}

      {storiesBar}

      {wide ? (
        <View style={{ flexDirection: 'row', gap: 32, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.45 }}>
            {memberCard}
            {quickActions}
            {news}
          </View>
          <View style={{ flex: 1 }}>{side}</View>
        </View>
      ) : (
        <>
          {memberCard}
          {quickActions}
          {side}
          {news}
        </>
      )}
    </Screen>
  );
}

// --- Notifications ---------------------------------------------------------------------

export function NotificationsScreen({ navigation }: AppScreen<'Notifications'>) {
  const { p } = useTheme();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notifications'], queryFn: api.listNotifications.bind(api) });
  const icon = { message: 'message-circle', mention: 'at-sign', announcement: 'volume-2', reminder: 'clock', contact: 'user-plus', moderation: 'shield', alert: 'alert-octagon' } as const;
  return (
    <Screen refreshing={q.isFetching} onRefresh={() => q.refetch()}>
      <Header title="Notifications" onBack={navigation.goBack} right={
        <Button title="Tout lu" variant="ghost" small onPress={async () => { await api.markNotificationsRead(); void qc.invalidateQueries({ queryKey: ['notifications'] }); }} />
      } />
      {q.data?.length === 0 && <EmptyState icon="bell" title="Rien de neuf" body="Vos notifications apparaîtront ici." />}
      {q.data?.map((n) => (
        <Row key={n.id} icon={icon[n.type]} title={n.title} subtitle={`${n.body} · ${relativeTime(n.createdAt)}`}
          right={!n.read ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: n.type === 'alert' ? p.red : p.gold }} /> : null} />
      ))}
      <Text variant="caption" style={{ marginTop: space.xl }}>Heures calmes de 23 h à 7 h : aucune notification push, sauf les alertes.</Text>
    </Screen>
  );
}

// --- Charte (R7) -------------------------------------------------------------------------

export function CharterScreen({ route, navigation }: AppScreen<'Charter'>) {
  const { p } = useTheme();
  const refreshMe = useSession((s) => s.refreshMe);
  const signOut = useSession((s) => s.signOut);
  const q = useQuery({ queryKey: ['charter'], queryFn: api.getCharter.bind(api) });
  const [scrolledToEnd, setScrolledToEnd] = useState(false);
  const [loading, setLoading] = useState(false);
  const accept = async () => {
    if (!q.data) return;
    setLoading(true);
    try {
      await api.acceptCharter(q.data.version); // enregistrée avec la date et la version (preuve)
      await refreshMe();
      if (!route.params.required) navigation.goBack();
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen scroll={false} padded={false}>
      <Header title="Charte de respect" onBack={route.params.required ? undefined : navigation.goBack} />
      <ScrollView
        contentContainerStyle={{ padding: 20 }}
        onScroll={({ nativeEvent: e }) => {
          if (e.layoutMeasurement.height + e.contentOffset.y >= e.contentSize.height - 40) setScrolledToEnd(true);
        }}
        scrollEventThrottle={100}
      >
        {route.params.required && <Banner tone="info" title="Acceptation obligatoire" body="Lisez la charte jusqu’au bout pour continuer. Elle s’applique à tous vos messages, publications et stories." />}
        {q.isLoading ? <Skeleton height={400} /> : <Text color={p.text2} style={{ lineHeight: 23 }}>{q.data?.text}</Text>}
      </ScrollView>
      {route.params.required && (
        <View style={{ padding: 20, borderTopWidth: 1, borderTopColor: p.line, backgroundColor: p.bgBar, gap: 8 }}>
          <Button title={scrolledToEnd ? `J’accepte la charte (v${q.data?.version ?? ''})` : 'Faites défiler jusqu’en bas'} disabled={!scrolledToEnd} onPress={accept} loading={loading} />
          <Button title="Me déconnecter" variant="ghost" onPress={() => void signOut()} />
        </View>
      )}
    </Screen>
  );
}

// --- Urgences (R4, D-02) — accessible même sans compte ou avec une carte expirée ----------

export function EmergencyScreen({ navigation }: { navigation: { goBack: () => void; navigate: (s: never) => void } }) {
  const { p } = useTheme();
  const loggedIn = useSession((s) => !!s.me);
  return (
    <Screen>
      <Header title="Urgence" onBack={navigation.goBack} />
      <Banner tone="danger" title="En danger immédiat ?" body="Appelez directement les secours. Ces numéros fonctionnent sans crédit depuis un mobile." />
      {EMERGENCY_NUMBERS.map((n) => (
        <Card key={n.number} style={{ marginBottom: space.md, flexDirection: 'row', alignItems: 'center' }} onPress={() => void Linking.openURL(`tel:${n.number}`)} accessibilityLabel={`Appeler ${n.label}, ${n.number}`}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodySemi }}>{n.label}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: p.red, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 8 }}>
            <Icon name="phone" size={16} color="#fff" />
            <Text color="#fff" style={{ fontFamily: fonts.bodyBold }}>{n.number}</Text>
          </View>
        </Card>
      ))}
      <SectionHeader title="Cellule d’écoute ASEBEM" />
      <Text color={p.text2} style={{ marginBottom: space.lg }}>
        Des personnes habilitées vous écoutent en toute confidentialité, que votre cotisation soit à jour ou non. Les urgences graves (santé, sécurité) sont prises en charge sans condition.
      </Text>
      {loggedIn ? (
        <Button title="Écrire à la cellule d’écoute" icon="heart" onPress={() => navigation.navigate('ListeningCell' as never)} />
      ) : (
        <Text variant="bodySmall" color={p.text3}>Connectez-vous pour écrire à la cellule d’écoute.</Text>
      )}
    </Screen>
  );
}
