/**
 * Barre latérale des grands écrans (ordinateur, tablette paysage). Elle remplace les onglets
 * du bas et reste visible sur tous les écrans de l'application.
 */
import React from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';
import { api } from '../api';
import { useSession } from '../state/session';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius } from '../theme/tokens';
import { sidebarWidth } from '../theme/layout';
import { Avatar, Icon, Text, type IconName } from '../components/ui';
import type { AppStackParams, TabParams } from './types';

type Target = { tab: keyof TabParams } | { screen: Exclude<keyof AppStackParams, 'Tabs'> };
type Item = { label: string; icon: IconName; target: Target; match: string[]; badge?: number };

export function FlagStripe({ height = 6, width = 30, gap = 6 }: { height?: number; width?: number; gap?: number }) {
  const { p } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[p.green, p.yellow, p.red].map((c) => <View key={c} style={{ width, height, borderRadius: height / 2, backgroundColor: c }} />)}
    </View>
  );
}

export function Sidebar({ navRef, current }: { navRef: NavigationContainerRefWithCurrent<AppStackParams>; current: string | undefined }) {
  const { p, mode } = useTheme();
  const me = useSession((s) => s.me)!;
  const can = useSession((s) => s.can);
  const setTheme = useSession((s) => s.setTheme);
  const signOut = useSession((s) => s.signOut);
  const notifs = useQuery({ queryKey: ['notifications'], queryFn: api.listNotifications.bind(api) });
  const convs = useQuery({ queryKey: ['conversations'], queryFn: api.listConversations.bind(api), enabled: can('read_members') });

  const unreadNotifs = notifs.data?.filter((n) => !n.read).length ?? 0;
  const unreadDm = convs.data?.reduce((s, c) => s + c.unreadCount, 0) ?? 0;

  const main: Item[] = [
    { label: 'Accueil', icon: 'home', target: { tab: 'Home' }, match: ['Home'] },
    { label: 'Communauté', icon: 'users', target: { tab: 'Community' }, match: ['Community', 'Channel', 'PostDetail', 'NewPost', 'Search'] },
    { label: 'Messages', icon: 'message-circle', target: { screen: 'Conversations' }, match: ['Conversations', 'Conversation', 'ContactRequests', 'AddContact', 'MemberProfile'], badge: unreadDm },
    { label: 'Assistant', icon: 'message-square', target: { tab: 'AI' }, match: ['AI'] },
    { label: 'Jeux', icon: 'award', target: { tab: 'Games' }, match: ['Games', 'Quiz', 'Adji', 'Predictions', 'Leaderboard'] },
    { label: 'Notifications', icon: 'bell', target: { screen: 'Notifications' }, match: ['Notifications'], badge: unreadNotifs },
  ];
  const member: Item[] = [
    { label: 'Ma carte', icon: 'credit-card', target: { screen: 'Card' }, match: ['Card'] },
    { label: 'Cotisation', icon: 'dollar-sign', target: { screen: 'Payment' }, match: ['Payment', 'Receipts'] },
    { label: 'Demandes de service', icon: 'file-text', target: { screen: 'ServiceRequests' }, match: ['ServiceRequests', 'NewServiceRequest'] },
    { label: 'Mon profil', icon: 'user', target: { tab: 'Profile' }, match: ['Profile', 'Settings'] },
  ];

  const go = (t: Target) => {
    if (!navRef.isReady()) return;
    if ('tab' in t) navRef.navigate('Tabs', { screen: t.tab } as never);
    else navRef.navigate(t.screen as never);
  };

  const renderItem = (it: Item) => {
    const active = !!current && it.match.includes(current);
    return (
      <Pressable
        key={it.label}
        onPress={() => go(it.target)}
        accessibilityRole="link"
        accessibilityState={{ selected: active }}
        style={({ hovered }: { pressed: boolean; hovered?: boolean }) => ({
          flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 46, paddingHorizontal: 14, borderRadius: 14,
          backgroundColor: active ? p.surface2 : hovered ? p.surface : 'transparent',
        })}
      >
        {active && <View style={{ position: 'absolute', left: 0, top: 11, bottom: 11, width: 3, borderRadius: 2, backgroundColor: p.gold }} />}
        <Icon name={it.icon} size={19} color={active ? p.gold : p.text3} />
        <Text style={{ flex: 1, fontFamily: active ? fonts.bodySemi : fonts.bodyMedium }} color={active ? p.text : p.text2}>{it.label}</Text>
        {!!it.badge && it.badge > 0 && (
          <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: it.icon === 'bell' ? p.red : p.gold, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="caption" color={it.icon === 'bell' ? '#fff' : p.onGold} style={{ fontFamily: fonts.bodyBold }}>{it.badge > 99 ? '99+' : String(it.badge)}</Text>
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <View style={{ width: sidebarWidth, backgroundColor: p.bgBar, borderRightWidth: 1, borderRightColor: p.line }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 28, minHeight: '100%' }}>
        <Pressable onPress={() => go({ tab: 'Home' })} accessibilityRole="link" accessibilityLabel="ASEBEM, accueil" style={{ paddingHorizontal: 14, marginBottom: 28 }}>
          <FlagStripe height={5} width={22} gap={5} />
          <Text style={{ fontFamily: fonts.displayHeavy, fontSize: 30, lineHeight: 34, marginTop: 14, letterSpacing: 0.5 }}>ASEBEM</Text>
          <Text variant="caption" style={{ marginTop: 2 }}>Étudiants béninois au Maroc</Text>
        </Pressable>

        <View style={{ gap: 2 }}>{main.map(renderItem)}</View>

        <Text variant="label" style={{ paddingHorizontal: 14, marginTop: 28, marginBottom: 8 }}>Espace membre</Text>
        <View style={{ gap: 2 }}>{member.map(renderItem)}</View>

        <View style={{ flex: 1, minHeight: 24 }} />

        <Pressable onPress={() => navRef.isReady() && navRef.navigate('Emergency' as never)} accessibilityRole="link"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, backgroundColor: p.red + '18', borderWidth: 1, borderColor: p.red + '40', marginBottom: 16 }}>
          <Icon name="phone-call" size={18} color={p.red} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodySemi }} color={p.text}>Urgence</Text>
            <Text variant="caption">Secours et cellule d'écoute</Text>
          </View>
        </Pressable>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 16, borderTopWidth: 1, borderTopColor: p.line }}>
          <Avatar name={`${me.member.firstName} ${me.member.lastName}`} size={40} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.bodySemi }}>{me.member.firstName} {me.member.lastName}</Text>
            <Text variant="caption" numberOfLines={1}>{me.user.matricule ?? 'Adhésion en cours'}</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <Pressable onPress={() => void setTheme(mode === 'dark' ? 'light' : 'dark')} accessibilityRole="button"
            accessibilityLabel={mode === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre'}
            style={{ flex: 1, minHeight: 38, borderRadius: 12, borderWidth: 1, borderColor: p.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
            <Icon name={mode === 'dark' ? 'sun' : 'moon'} size={15} color={p.text2} />
            <Text variant="caption" color={p.text2}>{mode === 'dark' ? 'Clair' : 'Sombre'}</Text>
          </Pressable>
          <Pressable onPress={() => void signOut()} accessibilityRole="button" accessibilityLabel="Se déconnecter"
            style={{ flex: 1, minHeight: 38, borderRadius: 12, borderWidth: 1, borderColor: p.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
            <Icon name="log-out" size={15} color={p.text2} />
            <Text variant="caption" color={p.text2}>Quitter</Text>
          </Pressable>
        </View>
        {Platform.OS === 'web' && (
          <Pressable onPress={() => window.open('/android.html', '_blank')} accessibilityRole="link" style={{ marginTop: 14, paddingVertical: 6 }}>
            <Text variant="caption" color={p.gold} style={{ textAlign: 'center', fontFamily: fonts.bodySemi }}>Télécharger l'application Android</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}
