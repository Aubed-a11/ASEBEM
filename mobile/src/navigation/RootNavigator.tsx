/**
 * Navigation : barre du bas à 5 entrées (Accueil, Communauté, Assistant au centre, Jeux,
 * Profil). Aucune animation de transition (exigence de design).
 */
import React, { useState } from 'react';
import { View } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, createNavigationContainerRef, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSession } from '../state/session';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { Icon } from '../components/ui';
import { useLayout } from '../theme/layout';
import { Sidebar } from './Sidebar';
import { AuthFrame } from './AuthFrame';
import type { AppStackParams, AuthStackParams, TabParams } from './types';
import { ActivateScreen, ForgotPasswordScreen, LoginScreen, RegisterScreen, TwoFactorScreen } from '../screens/auth';
import { CharterScreen, EmergencyScreen, HomeScreen, NotificationsScreen } from '../screens/home';
import { ChannelScreen, CommunityScreen, NewPostScreen, PostDetailScreen, SearchScreen } from '../screens/community';
import { AddContactScreen, ContactRequestsScreen, ConversationScreen, ConversationsScreen, MemberProfileScreen, ReportScreen } from '../screens/messages';
import { StoryCreateScreen, StoryViewerScreen } from '../screens/stories';
import { AssistantScreen } from '../screens/assistant';
import { AdjiScreen, GamesScreen, LeaderboardScreen, PredictionsScreen, QuizScreen } from '../screens/games';
import {
  CardScreen, ListeningCellScreen, NewServiceRequestScreen, PaymentScreen, ProfileScreen, ReceiptsScreen, ServiceRequestsScreen, SettingsScreen,
} from '../screens/profile';

const AuthStack = createNativeStackNavigator<AuthStackParams>();
const AppStack = createNativeStackNavigator<AppStackParams>();
const Tab = createBottomTabNavigator<TabParams>();
const noAnim = { headerShown: false, animation: 'none' as const };
const navRef = createNavigationContainerRef<AppStackParams>();

/** Liens profonds : asebem://canal/rabat, https://app.asebem.ma/... (§6). */
const linking: LinkingOptions<AppStackParams> = {
  prefixes: ['asebem://', 'https://app.asebem.ma', 'https://app.asebem-nationale.ma'],
  config: {
    screens: {
      Tabs: { screens: { Home: 'accueil', Community: 'communaute', AI: 'assistant', Games: 'jeux', Profile: 'profil' } } as never,
      AddContact: 'contact/:matricule',
      Card: 'carte',
      Payment: 'paiement',
      Notifications: 'notifications',
    },
  },
};

function Tabs() {
  const { p } = useTheme();
  const { wide } = useLayout();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        animation: 'none',
        // Sur grand écran, la barre latérale remplace les onglets du bas
        tabBarStyle: wide ? { display: 'none' } : { backgroundColor: p.bgBar, borderTopColor: p.line, height: 64, paddingBottom: 8, paddingTop: 6 },
        tabBarActiveTintColor: p.gold,
        tabBarInactiveTintColor: p.text3,
        tabBarLabelStyle: { fontFamily: fonts.bodyMedium, fontSize: 11 },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Accueil', tabBarIcon: ({ color }) => <Icon name="home" color={color} /> }} />
      <Tab.Screen name="Community" component={CommunityScreen} options={{ title: 'Communauté', tabBarIcon: ({ color }) => <Icon name="users" color={color} /> }} />
      <Tab.Screen
        name="AI"
        component={AssistantScreen}
        options={{
          title: 'Assistant',
          tabBarAccessibilityLabel: 'Assistant ASEBEM',
          tabBarIcon: ({ focused }) => (
            <View style={{ width: 48, height: 48, borderRadius: 24, marginTop: -14, backgroundColor: focused ? p.gold : p.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: p.bgBar }}>
              <Icon name="message-square" color={focused ? p.onGold : p.gold} />
            </View>
          ),
        }}
      />
      <Tab.Screen name="Games" component={GamesScreen} options={{ title: 'Jeux', tabBarIcon: ({ color }) => <Icon name="award" color={color} /> }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profil', tabBarIcon: ({ color }) => <Icon name="user" color={color} /> }} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { p, mode } = useTheme();
  const me = useSession((s) => s.me);
  const locked = useSession((s) => s.locked);
  const needsCharter = useSession((s) => s.needsCharter());
  const { wide } = useLayout();
  const [current, setCurrent] = useState<string | undefined>();
  const base = mode === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: p.bg, card: p.bgBar, text: p.text, border: p.line, primary: p.gold } };

  return (
    <NavigationContainer
      ref={navRef}
      theme={navTheme}
      linking={me ? linking : undefined}
      documentTitle={{ formatter: (o, r) => (o?.title && o.title !== r?.name ? `${o.title} · ASEBEM` : 'ASEBEM') }}
      onReady={() => setCurrent(navRef.getCurrentRoute()?.name)}
      onStateChange={() => setCurrent(navRef.getCurrentRoute()?.name)}
    >
      {!me || locked ? (
        <AuthStack.Navigator screenOptions={noAnim} layout={({ children }) => <AuthFrame>{children}</AuthFrame>}>
          <AuthStack.Screen name="Login" component={LoginScreen} />
          <AuthStack.Screen name="TwoFactor" component={TwoFactorScreen} />
          <AuthStack.Screen name="Activate" component={ActivateScreen} />
          <AuthStack.Screen name="Register" component={RegisterScreen} />
          <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          <AuthStack.Screen name="Emergency" component={EmergencyScreen as never} />
        </AuthStack.Navigator>
      ) : needsCharter ? (
        <AppStack.Navigator screenOptions={noAnim}>
          <AppStack.Screen name="Charter" component={CharterScreen} initialParams={{ required: true }} />
        </AppStack.Navigator>
      ) : (
        <View style={{ flex: 1, flexDirection: 'row', backgroundColor: p.bg }}>
        {wide && <Sidebar navRef={navRef} current={current} />}
        <View style={{ flex: 1 }}>
        <AppStack.Navigator screenOptions={noAnim}>
          <AppStack.Screen name="Tabs" component={Tabs} />
          <AppStack.Screen name="Charter" component={CharterScreen} />
          <AppStack.Screen name="Channel" component={ChannelScreen} />
          <AppStack.Screen name="Conversations" component={ConversationsScreen} />
          <AppStack.Screen name="Conversation" component={ConversationScreen} />
          <AppStack.Screen name="ContactRequests" component={ContactRequestsScreen} />
          <AppStack.Screen name="AddContact" component={AddContactScreen} />
          <AppStack.Screen name="MemberProfile" component={MemberProfileScreen} />
          <AppStack.Screen name="StoryViewer" component={StoryViewerScreen} options={{ presentation: 'fullScreenModal' }} />
          <AppStack.Screen name="StoryCreate" component={StoryCreateScreen} />
          <AppStack.Screen name="PostDetail" component={PostDetailScreen} />
          <AppStack.Screen name="NewPost" component={NewPostScreen} />
          <AppStack.Screen name="Report" component={ReportScreen} />
          <AppStack.Screen name="Card" component={CardScreen} />
          <AppStack.Screen name="Payment" component={PaymentScreen} />
          <AppStack.Screen name="Receipts" component={ReceiptsScreen} />
          <AppStack.Screen name="ServiceRequests" component={ServiceRequestsScreen} />
          <AppStack.Screen name="NewServiceRequest" component={NewServiceRequestScreen} />
          <AppStack.Screen name="ListeningCell" component={ListeningCellScreen} />
          <AppStack.Screen name="Emergency" component={EmergencyScreen as never} />
          <AppStack.Screen name="Notifications" component={NotificationsScreen} />
          <AppStack.Screen name="Settings" component={SettingsScreen} />
          <AppStack.Screen name="Quiz" component={QuizScreen} />
          <AppStack.Screen name="Adji" component={AdjiScreen} />
          <AppStack.Screen name="Predictions" component={PredictionsScreen} />
          <AppStack.Screen name="Leaderboard" component={LeaderboardScreen} />
          <AppStack.Screen name="Search" component={SearchScreen} />
        </AppStack.Navigator>
        </View>
        </View>
      )}
    </NavigationContainer>
  );
}
