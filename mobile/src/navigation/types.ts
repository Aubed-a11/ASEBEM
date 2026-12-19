import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { ReportTarget, Story, UUID } from '../domain/types';

export type AuthStackParams = {
  Login: undefined;
  TwoFactor: { challengeId: string; maskedEmail: string };
  Activate: { matricule?: string } | undefined;
  Register: undefined;
  ForgotPassword: { matricule?: string } | undefined;
  Emergency: undefined;
};

export type TabParams = {
  Home: undefined;
  Community: undefined;
  AI: { prompt?: string } | undefined;
  Games: undefined;
  Profile: undefined;
};

export type AppStackParams = {
  Tabs: undefined;
  Charter: { required: boolean };
  Channel: { channelId: UUID; title: string };
  Conversations: undefined;
  Conversation: { conversationId: UUID; title: string };
  ContactRequests: undefined;
  AddContact: { matricule?: string } | undefined;
  MemberProfile: { matricule: string };
  StoryViewer: { stories: Story[]; startIndex: number };
  StoryCreate: undefined;
  PostDetail: { postId: UUID };
  NewPost: undefined;
  Report: { target: ReportTarget; targetId: UUID; preview?: string };
  Card: undefined;
  Payment: undefined;
  Receipts: undefined;
  ServiceRequests: undefined;
  NewServiceRequest: undefined;
  ListeningCell: undefined;
  Emergency: undefined;
  Notifications: undefined;
  Settings: undefined;
  Quiz: undefined;
  Adji: undefined;
  Predictions: undefined;
  Leaderboard: undefined;
  Search: undefined;
};

export type AuthScreen<K extends keyof AuthStackParams> = NativeStackScreenProps<AuthStackParams, K>;
export type AppScreen<K extends keyof AppStackParams> = NativeStackScreenProps<AppStackParams, K>;
