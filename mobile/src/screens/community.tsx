/**
 * Communauté (maquettes 3 et 4) : canaux, canal ouvert, fil d'actu, publication, recherche.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../api';
import { useSession } from '../state/session';
import { useTheme } from '../theme/ThemeProvider';
import { cityAccent, fonts, radius, space } from '../theme/tokens';
import {
  Avatar, Banner, Button, Card, EmptyState, ErrorState, Field, Header, Icon, IconButton, OfficialMark, Pill, Row, Screen, Skeleton, Text,
} from '../components/ui';
import { ActionSheet, Composer, MessageBubble, type MessageAction } from '../components/chat';
import {
  WRITE_DENIAL_MESSAGE, canDeleteMessage, canEditMessage, channelWriteDenial, sortChannels, validatePoll, validatePost, type FeedFilter,
} from '../domain/social';
import { relativeTime } from '../domain/services';
import { showError, useInterval, useRealtime } from '../lib/hooks';
import type { AppScreen, AppStackParams } from '../navigation/types';
import type { Channel, Message, Post } from '../domain/types';

type Nav = NativeStackNavigationProp<AppStackParams>;
const channelTitle = (c: Channel) => (c.type === 'club' || c.type === 'bureau' ? c.name : `#${c.name}`);

export function CommunityScreen() {
  const nav = useNavigation<Nav>();
  const { p } = useTheme();
  const can = useSession((s) => s.can);
  const me = useSession((s) => s.me)!;
  const [tab, setTab] = useState<'channels' | 'feed'>('channels');

  if (!can('read_members')) {
    return (
      <Screen>
        <Text variant="screenTitle">Communauté</Text>
        <EmptyState icon="users" title="Réservé aux membres" body="Réglez votre adhésion ou votre cotisation pour rejoindre les canaux et le fil d’actu." action="Régler maintenant" onAction={() => nav.navigate('Payment')} />
      </Screen>
    );
  }
  return (
    <Screen scroll={false} padded={false}>
      <View style={{ paddingHorizontal: 20, paddingTop: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text variant="screenTitle" style={{ flex: 1 }}>Communauté</Text>
          <IconButton icon="search" label="Rechercher" onPress={() => nav.navigate('Search')} />
          {tab === 'feed' && can('post_feed') && <IconButton icon="edit-3" label="Publier" onPress={() => nav.navigate('NewPost')} />}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginVertical: space.md }}>
          <Pill label="Canaux" active={tab === 'channels'} onPress={() => setTab('channels')} />
          <Pill label="Fil d’actu" active={tab === 'feed'} onPress={() => setTab('feed')} />
        </View>
      </View>
      {tab === 'channels' ? <ChannelList sectionId={me.member.sectionId} /> : <Feed />}
    </Screen>
  );
}

function ChannelList({ sectionId }: { sectionId: string }) {
  const nav = useNavigation<Nav>();
  const { p } = useTheme();
  const q = useQuery({ queryKey: ['channels'], queryFn: api.listChannels.bind(api) });
  const sorted = useMemo(() => sortChannels(q.data ?? [], sectionId), [q.data, sectionId]);
  if (q.isLoading) return <View style={{ padding: 20 }}>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} />)}</View>;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const groups: { title: string; items: Channel[] }[] = [
    { title: 'Officiel', items: sorted.filter((c) => c.type === 'general' || c.type === 'announcements' || c.type === 'bureau') },
    { title: 'Villes', items: sorted.filter((c) => c.type === 'city') },
    { title: 'Clubs', items: sorted.filter((c) => c.type === 'club') },
  ];
  return (
    <FlatList
      data={groups}
      keyExtractor={(g) => g.title}
      refreshing={q.isFetching}
      onRefresh={() => q.refetch()}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
      renderItem={({ item: g }) => (
        <View>
          <Text variant="label" style={{ marginTop: space.lg, marginBottom: space.sm }}>{g.title}</Text>
          {g.items.map((c) => {
            const accent = c.type === 'city' ? cityAccent(p, c.slug) : c.type === 'announcements' ? p.red : p.gold;
            const mine = c.type === 'city' && c.sectionId === sectionId;
            return (
              <Card key={c.id} style={{ marginBottom: space.sm, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}
                onPress={() => nav.navigate('Channel', { channelId: c.id, title: channelTitle(c) })} accessibilityLabel={`${channelTitle(c)}, ${c.unreadCount} non lus`}>
                <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: accent + '22', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={c.type === 'announcements' ? 'volume-2' : c.type === 'club' ? 'star' : c.type === 'bureau' ? 'briefcase' : 'hash'} size={20} color={accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ fontFamily: fonts.bodySemi }}>{channelTitle(c)}</Text>
                    {c.pinned && <Icon name="bookmark" size={13} color={p.gold} />}
                    {mine && <Text variant="caption" color={p.green}>Ma ville</Text>}
                  </View>
                  <Text variant="caption" numberOfLines={1}>
                    {c.memberCount} membres · {c.onlineCount} en ligne{c.myRole === null ? ' · lecture seule' : ''}
                  </Text>
                </View>
                {c.unreadCount > 0 && (
                  <View style={{ minWidth: 24, height: 24, borderRadius: 12, backgroundColor: p.gold, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
                    <Text variant="caption" color={p.onGold} style={{ fontFamily: fonts.bodyBold }}>{c.unreadCount}</Text>
                  </View>
                )}
              </Card>
            );
          })}
        </View>
      )}
    />
  );
}

// --- Canal ouvert ----------------------------------------------------------------------

export function ChannelScreen({ route, navigation }: AppScreen<'Channel'>) {
  const { channelId, title } = route.params;
  const { p } = useTheme();
  const qc = useQueryClient();
  const me = useSession((s) => s.me)!;
  const membership = useSession((s) => s.membership);
  const channels = useQuery({ queryKey: ['channels'], queryFn: api.listChannels.bind(api) });
  const channel = channels.data?.find((c) => c.id === channelId);
  const [sheet, setSheet] = useState<Message | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [typing, setTyping] = useState<string | null>(null);
  const [summary, setSummary] = useState<string[] | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const [pollOpen, setPollOpen] = useState(false);
  const [lastSent, setLastSent] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  useInterval(() => setNow(Date.now()), channel?.slowModeSeconds ? 1000 : null);

  const key = ['messages', channelId];
  const q = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => api.getChannelMessages(channelId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const messages = useMemo(() => q.data?.pages.flatMap((pg) => pg.items) ?? [], [q.data]);
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);

  const upsert = useCallback((m: Message) => {
    qc.setQueryData(key, (old: typeof q.data) => {
      if (!old) return old;
      const exists = old.pages.some((pg) => pg.items.some((x) => x.id === m.id));
      const pages = old.pages.map((pg, i) => ({
        ...pg,
        items: exists ? pg.items.map((x) => (x.id === m.id ? m : x)) : i === 0 ? [m, ...pg.items] : pg.items,
      }));
      return { ...old, pages };
    });
  }, [qc, channelId]);

  useRealtime((e) => {
    if ((e.type === 'message.new' || e.type === 'message.updated' || e.type === 'reaction.updated' || e.type === 'poll.updated') && e.data.channelId === channelId) {
      upsert(e.data);
      setTyping(null);
    }
    if (e.type === 'typing' && e.data.targetId === channelId) {
      setTyping(e.data.user.fullName.split(' ')[0]);
      setTimeout(() => setTyping(null), 4000);
    }
  }, { channelId });

  React.useEffect(() => {
    void api.markChannelRead(channelId).then(() => qc.invalidateQueries({ queryKey: ['channels'] }));
  }, [channelId, messages.length]);

  const sanctionActive = !!me.sanction && me.sanction.level >= 2 && (!me.sanction.endsAt || new Date(me.sanction.endsAt) > new Date());
  const denial = channel
    ? channelWriteDenial(channel, { status: membership?.status ?? me.member.status, roles: me.user.roles, memberSectionId: me.member.sectionId, sanctionActive })
    : null;
  const isAdmin = channel?.myRole === 'admin' || channel?.myRole === 'moderator';
  const slowWait = channel?.slowModeSeconds && lastSent && !isAdmin ? Math.max(0, Math.ceil((lastSent + channel.slowModeSeconds * 1000 - now) / 1000)) : 0;

  const send = async (body: string) => {
    try {
      const m = await api.sendChannelMessage(channelId, { body, replyToId: replyTo?.id });
      upsert(m);
      setReplyTo(null);
      setLastSent(Date.now());
    } catch (e) {
      showError(e, 'Message non envoyé');
      throw e;
    }
  };
  const react = async (m: Message, emoji: Parameters<typeof api.toggleReaction>[1]) => {
    try {
      upsert(await api.toggleReaction(m.id, emoji));
    } catch (e) {
      showError(e);
    }
  };
  const actionsFor = (m: Message): MessageAction[] => {
    const list: MessageAction[] = [];
    if (!denial) list.push({ label: 'Répondre', icon: 'corner-up-left', onPress: () => setReplyTo(m) });
    if (canEditMessage(m, me.user.id, Date.now())) {
      list.push({
        label: 'Modifier', icon: 'edit-2',
        onPress: () => Alert.prompt?.('Modifier le message', 'Modifiable pendant 15 minutes.', async (text) => {
          if (!text?.trim()) return;
          try { upsert(await api.editMessage(m.id, text.trim())); } catch (e) { showError(e); }
        }, 'plain-text', m.body),
      });
    }
    list.push({ label: 'Traduire', icon: 'globe', onPress: async () => Alert.alert('Traduction', await api.translate(m.body, 'en')) });
    if (isAdmin) list.push({ label: m.isPinned ? 'Désépingler' : 'Épingler', icon: 'bookmark', onPress: async () => { try { upsert(await api.pinMessage(m.id, !m.isPinned)); } catch (e) { showError(e); } } });
    if (canDeleteMessage(m, me.user.id, channel?.myRole ?? null)) {
      list.push({ label: 'Supprimer', icon: 'trash-2', danger: true, onPress: () => Alert.alert('Supprimer ce message ?', '', [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Supprimer', style: 'destructive', onPress: async () => { try { await api.deleteMessage(m.id); void q.refetch(); } catch (e) { showError(e); } } },
      ]) });
    }
    if (m.author.id !== me.user.id) list.push({ label: 'Signaler', icon: 'flag', danger: true, onPress: () => navigation.navigate('Report', { target: 'message', targetId: m.id, preview: m.body }) });
    return list;
  };

  const doSummary = async () => {
    setSummarizing(true);
    try {
      setSummary(await api.summarizeChannel(channelId));
    } catch (e) {
      showError(e);
    } finally {
      setSummarizing(false);
    }
  };
  const pinned = messages.filter((m) => m.isPinned && !m.deletedAt);

  return (
    <Screen scroll={false} padded={false}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
        <Header
          title={title}
          onBack={navigation.goBack}
          right={<IconButton icon="list" label="Résumé des messages non lus" onPress={doSummary} />}
        />
        <View style={{ paddingHorizontal: 20, marginTop: -6, marginBottom: 6 }}>
          <Text variant="caption">
            {channel ? `${channel.memberCount} membres · ${channel.onlineCount} en ligne` : ''}{typing ? ` · ${typing} écrit…` : ''}
          </Text>
        </View>
        {pinned[0] && (
          <Pressable onPress={() => Alert.alert('Message épinglé', pinned[0].body)} accessibilityRole="button"
            style={{ marginHorizontal: 12, marginBottom: 6, padding: 12, borderRadius: radius.field, backgroundColor: p.surface, borderLeftWidth: 3, borderLeftColor: p.gold, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Icon name={pinned[0].kind === 'event' ? 'calendar' : 'bookmark'} size={16} color={p.gold} />
            <Text variant="bodySmall" numberOfLines={2} style={{ flex: 1 }}>{pinned[0].body}</Text>
          </Pressable>
        )}
        {(summary || summarizing) && (
          <View style={{ marginHorizontal: 12, marginBottom: 6, padding: 14, borderRadius: radius.field, backgroundColor: p.surface2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
              <Text variant="label" style={{ flex: 1 }}>Résumé des non lus</Text>
              <Pressable onPress={() => setSummary(null)} accessibilityLabel="Fermer le résumé" hitSlop={10}><Icon name="x" size={16} color={p.text3} /></Pressable>
            </View>
            {summarizing ? <Text variant="bodySmall" color={p.text2}>Préparation du résumé…</Text> : summary!.map((s, i) => <Text key={i} variant="bodySmall" color={p.text2} style={{ marginTop: 2 }}>{i + 1}. {s}</Text>)}
          </View>
        )}
        {q.isLoading ? (
          <View style={{ padding: 20 }}>{[0, 1, 2].map((i) => <Skeleton key={i} />)}</View>
        ) : q.error ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <FlatList
            inverted
            data={messages}
            keyExtractor={(m) => m.id}
            onEndReached={() => q.hasNextPage && q.fetchNextPage()}
            onEndReachedThreshold={0.4}
            contentContainerStyle={{ paddingVertical: 8 }}
            renderItem={({ item, index }) => {
              const older = messages[index + 1];
              const showAuthor = !older || older.author.id !== item.author.id || new Date(item.createdAt).getTime() - new Date(older.createdAt).getTime() > 5 * 60_000;
              return (
                <MessageBubble
                  msg={item}
                  mine={item.author.id === me.user.id}
                  showAuthor={showAuthor}
                  replyTo={item.replyToId ? byId.get(item.replyToId) : undefined}
                  onLongPress={() => setSheet(item)}
                  onReact={(e) => void react(item, e)}
                  onVote={denial ? undefined : async (opt) => { try { upsert(await api.votePoll(item.poll!.id, opt)); } catch (e) { showError(e); } }}
                />
              );
            }}
            ListEmptyComponent={<EmptyState icon="message-square" title="Aucun message" body="Lancez la discussion." />}
          />
        )}
        <Composer
          onSend={send}
          disabledReason={denial ? WRITE_DENIAL_MESSAGE[denial] : null}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          onTyping={() => api.sendTyping(channelId)}
          allowPoll={!denial}
          onCreatePoll={() => setPollOpen(true)}
          slowWait={slowWait || undefined}
        />
      </KeyboardAvoidingView>
      <ActionSheet visible={!!sheet} onClose={() => setSheet(null)} actions={sheet ? actionsFor(sheet) : []} onReact={sheet && !denial ? (e) => void react(sheet, e) : undefined} />
      {pollOpen && <PollCreator onClose={() => setPollOpen(false)} onCreate={async (question, options, isAnonymous) => {
        const m = await api.sendChannelMessage(channelId, { body: '', poll: { question, options, isAnonymous, closesAt: new Date(Date.now() + 3 * 86_400_000).toISOString() } });
        upsert(m);
      }} />}
    </Screen>
  );
}

function PollCreator({ onClose, onCreate }: { onClose: () => void; onCreate: (q: string, o: string[], anon: boolean) => Promise<void> }) {
  const { p } = useTheme();
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [anon, setAnon] = useState(false);
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    const err = validatePoll(question, options);
    if (err) return showError(new Error(err));
    setLoading(true);
    try {
      await onCreate(question.trim(), options.map((o) => o.trim()).filter(Boolean), anon);
      onClose();
    } catch (e) {
      showError(e);
    } finally {
      setLoading(false);
    }
  };
  return (
    <View style={{ position: 'absolute', inset: 0, backgroundColor: p.overlay, justifyContent: 'flex-end' } as never}>
      <View style={{ backgroundColor: p.bgBar, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 36 }}>
        <Text variant="sectionTitle" style={{ marginBottom: space.lg }}>Nouveau sondage</Text>
        <Field label="Question" value={question} onChangeText={setQuestion} />
        {options.map((o, i) => (
          <Field key={i} label={`Choix ${i + 1}`} value={o} onChangeText={(t) => setOptions((arr) => arr.map((x, j) => (j === i ? t : x)))} />
        ))}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.lg }}>
          {options.length < 6 && <Pill label="Ajouter un choix" onPress={() => setOptions((a) => [...a, ''])} />}
          <Pill label={anon ? 'Anonyme' : 'Votes visibles'} active={anon} onPress={() => setAnon((v) => !v)} />
        </View>
        <Button title="Publier le sondage" onPress={submit} loading={loading} />
        <Button title="Annuler" variant="ghost" onPress={onClose} style={{ marginTop: 6 }} />
      </View>
    </View>
  );
}

// --- Fil d'actu ---------------------------------------------------------------------------

function Feed() {
  const nav = useNavigation<Nav>();
  const { p } = useTheme();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<FeedFilter>('all');
  const q = useQuery({ queryKey: ['feed', filter], queryFn: () => api.getFeed(filter) });
  const like = async (post: Post) => {
    try {
      const updated = await api.toggleLike(post.id);
      qc.setQueryData(['feed', filter], (old: typeof q.data) => old && { ...old, items: old.items.map((x) => (x.id === post.id ? { ...x, ...updated } : x)) });
    } catch (e) {
      showError(e);
    }
  };
  const filters: { k: FeedFilter; label: string }[] = [
    { k: 'all', label: 'Tout' }, { k: 'city', label: 'Ma ville' }, { k: 'official', label: 'Officiel' }, { k: 'clubs', label: 'Clubs suivis' },
  ];
  return (
    <FlatList
      data={q.data?.items ?? []}
      keyExtractor={(x) => x.id}
      refreshing={q.isFetching}
      onRefresh={() => q.refetch()}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
      ListHeaderComponent={
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: space.md }}>
          {filters.map((f) => <Pill key={f.k} label={f.label} active={filter === f.k} onPress={() => setFilter(f.k)} />)}
        </View>
      }
      ListEmptyComponent={q.isLoading ? <Skeleton height={140} /> : <EmptyState icon="file-text" title="Rien ici pour l’instant" />}
      renderItem={({ item: post }) => (
        <Card style={{ marginBottom: space.md }} onPress={() => nav.navigate('PostDetail', { postId: post.id })}>
          <PostHeader post={post} />
          <Text style={{ marginTop: 8 }}>{post.body}</Text>
          <View style={{ flexDirection: 'row', gap: 20, marginTop: space.md }}>
            <Pressable onPress={() => void like(post)} accessibilityRole="button" accessibilityLabel={post.likedByMe ? 'Je n’aime plus' : 'J’aime'} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 }}>
              <Icon name="heart" size={18} color={post.likedByMe ? p.red : p.text3} />
              <Text variant="caption">{post.likes}</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name="message-circle" size={18} color={p.text3} />
              <Text variant="caption">{post.commentCount}</Text>
            </View>
            <Pressable onPress={() => nav.navigate('Report', { target: 'post', targetId: post.id, preview: post.body })} accessibilityRole="button" accessibilityLabel="Signaler" style={{ marginLeft: 'auto', minHeight: 36, justifyContent: 'center' }}>
              <Icon name="flag" size={16} color={p.text3} />
            </Pressable>
          </View>
        </Card>
      )}
    />
  );
}

function PostHeader({ post }: { post: Post }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Avatar name={post.author.fullName} size={36} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ fontFamily: fonts.bodySemi }}>{post.author.fullName}</Text>
          {post.isOfficial && <OfficialMark />}
        </View>
        <Text variant="caption">{post.author.city} · {relativeTime(post.createdAt)}{post.isPinned ? ' · épinglé' : ''}</Text>
      </View>
    </View>
  );
}

export function PostDetailScreen({ route, navigation }: AppScreen<'PostDetail'>) {
  const { p } = useTheme();
  const can = useSession((s) => s.can);
  const feed = useQuery({ queryKey: ['feed', 'all'], queryFn: () => api.getFeed('all') });
  const post = feed.data?.items.find((x) => x.id === route.params.postId);
  const comments = useQuery({ queryKey: ['comments', route.params.postId], queryFn: () => api.getComments(route.params.postId) });
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const add = async () => {
    if (!text.trim()) return;
    try {
      await api.addComment(route.params.postId, text.trim(), replyTo);
      setText('');
      setReplyTo(null);
      void comments.refetch();
    } catch (e) {
      showError(e);
    }
  };
  const top = comments.data?.filter((c) => !c.parentId) ?? [];
  return (
    <Screen>
      <Header title="Publication" onBack={navigation.goBack} />
      {post ? (
        <Card>
          <PostHeader post={post} />
          <Text style={{ marginTop: 10 }}>{post.body}</Text>
          {post.hashtags.length > 0 && <Text variant="bodySmall" color={p.gold} style={{ marginTop: 8 }}>{post.hashtags.map((h) => `#${h}`).join('  ')}</Text>}
        </Card>
      ) : <Skeleton height={140} />}
      <Text variant="label" style={{ marginTop: space.xl, marginBottom: space.sm }}>Commentaires</Text>
      {top.length === 0 && <Text variant="bodySmall" color={p.text3}>Aucun commentaire.</Text>}
      {top.map((c) => (
        <View key={c.id} style={{ marginBottom: space.md }}>
          <Text style={{ fontFamily: fonts.bodySemi }}>{c.author.fullName} <Text variant="caption">{relativeTime(c.createdAt)}</Text></Text>
          <Text variant="bodySmall" color={p.text2}>{c.body}</Text>
          {can('post_feed') && <Pressable onPress={() => setReplyTo(c.id)} hitSlop={8}><Text variant="caption" color={p.gold}>Répondre</Text></Pressable>}
          {comments.data?.filter((r) => r.parentId === c.id).map((r) => (
            <View key={r.id} style={{ marginLeft: 20, marginTop: 6, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: p.line }}>
              <Text variant="bodySmall" style={{ fontFamily: fonts.bodySemi }}>{r.author.fullName}</Text>
              <Text variant="bodySmall" color={p.text2}>{r.body}</Text>
            </View>
          ))}
        </View>
      ))}
      {can('post_feed') ? (
        <>
          <Field label={replyTo ? 'Votre réponse' : 'Votre commentaire'} value={text} onChangeText={setText} multiline style={{ marginTop: space.lg }} />
          <Button title="Publier" onPress={add} small />
        </>
      ) : (
        <Banner tone="info" title="Lecture seule" body="Les commentaires sont réservés aux membres à jour." />
      )}
    </Screen>
  );
}

export function NewPostScreen({ navigation }: AppScreen<'NewPost'>) {
  const qc = useQueryClient();
  const [body, setBody] = useState('');
  const [scope, setScope] = useState<Post['scope']>('all');
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    const err = validatePost(body, 0, 0);
    if (err) return showError(new Error(err));
    setLoading(true);
    try {
      await api.createPost(body.trim(), scope);
      void qc.invalidateQueries({ queryKey: ['feed'] });
      navigation.goBack();
    } catch (e) {
      showError(e, 'Publication refusée');
    } finally {
      setLoading(false);
    }
  };
  return (
    <Screen>
      <Header title="Nouvelle publication" onBack={navigation.goBack} />
      <Field label="Texte" value={body} onChangeText={setBody} multiline maxLength={5000} style={{ minHeight: 160 }} hint={`${body.length} / 5000 · les #hashtags sont cliquables`} />
      <Text variant="label" style={{ marginBottom: 6 }}>Visible par</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: space.xl }}>
        <Pill label="Tous les membres" active={scope === 'all'} onPress={() => setScope('all')} />
        <Pill label="Ma ville" active={scope === 'city'} onPress={() => setScope('city')} />
      </View>
      <Text variant="caption" style={{ marginBottom: space.lg }}>Votre nom et votre matricule sont liés à chaque publication. La charte de respect s’applique.</Text>
      <Button title="Publier" onPress={submit} loading={loading} />
    </Screen>
  );
}

// --- Recherche -----------------------------------------------------------------------------

export function SearchScreen({ navigation }: AppScreen<'Search'>) {
  const [q, setQ] = useState('');
  const [type, setType] = useState<'members' | 'channels' | 'messages' | 'documents'>('members');
  const res = useQuery({ queryKey: ['search', type, q], queryFn: () => api.search(q, type), enabled: q.trim().length >= 2 });
  const types = [
    { k: 'members', label: 'Membres' }, { k: 'channels', label: 'Canaux' }, { k: 'messages', label: 'Messages' }, { k: 'documents', label: 'Documents' },
  ] as const;
  return (
    <Screen>
      <Header title="Rechercher" onBack={navigation.goBack} />
      <Field label="Recherche" value={q} onChangeText={setQ} placeholder="Nom, établissement, canal…" autoFocus />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: space.lg }}>
        {types.map((t) => <Pill key={t.k} label={t.label} active={type === t.k} onPress={() => setType(t.k)} />)}
      </View>
      {res.data?.length === 0 && <EmptyState icon="search" title="Aucun résultat" />}
      {res.data?.map((r) => (
        <Row key={r.id + r.subtitle} icon={type === 'members' ? 'user' : type === 'channels' ? 'hash' : type === 'messages' ? 'message-square' : 'file-text'} title={r.title} subtitle={r.subtitle}
          onPress={type === 'members' ? () => navigation.navigate('MemberProfile', { matricule: r.id }) : type === 'channels' || type === 'messages' ? () => navigation.navigate('Channel', { channelId: r.id, title: r.title }) : undefined} />
      ))}
    </Screen>
  );
}
