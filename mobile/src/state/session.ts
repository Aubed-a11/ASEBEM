/**
 * Session : jetons dans le coffre sécurisé (Keychain / Keystore ; localStorage sur le web), profil, état du membre.
 * La biométrie ne fait que débloquer le jeton stocké (§7) : aucun secret n'est dérivé d'elle.
 */
import { storage } from '../lib/storage';
import { biometrics } from '../lib/biometrics';
import { create } from 'zustand';
import { api, type Me, type MembershipOverview, type Tokens } from '../api';
import { capabilitiesFor, type Capability } from '../domain/membership';
import { mustAcceptCharter } from '../domain/auth';
import { registerPushToken, unregisterPushToken } from '../lib/push';

const TOKENS_KEY = 'asebem.tokens';
const BIOMETRIC_KEY = 'asebem.biometric';
const THEME_KEY = 'asebem.theme';

interface SessionState {
  ready: boolean;
  tokens: Tokens | null;
  me: Me | null;
  membership: MembershipOverview | null;
  charterVersion: number | null;
  biometricEnabled: boolean;
  locked: boolean; // session stockée en attente de déverrouillage biométrique
  theme: 'dark' | 'light';

  bootstrap(): Promise<void>;
  signIn(tokens: Tokens): Promise<void>;
  refreshMe(): Promise<void>;
  unlockWithBiometrics(): Promise<boolean>;
  setBiometric(enabled: boolean): Promise<void>;
  setTheme(t: 'dark' | 'light'): Promise<void>;
  signOut(): Promise<void>;
  can(cap: Capability): boolean;
  needsCharter(): boolean;
}

export const useSession = create<SessionState>((set, get) => ({
  ready: false,
  tokens: null,
  me: null,
  membership: null,
  charterVersion: null,
  biometricEnabled: false,
  locked: false,
  theme: 'dark',

  async bootstrap() {
    const [raw, bio, theme] = await Promise.all([
      storage.get(TOKENS_KEY),
      storage.get(BIOMETRIC_KEY),
      storage.get(THEME_KEY),
    ]);
    const biometricEnabled = bio === '1';
    set({ biometricEnabled, theme: theme === 'light' ? 'light' : 'dark' });
    api.onUnauthorized(() => void get().signOut());
    if (!raw) return set({ ready: true });
    const tokens = JSON.parse(raw) as Tokens;
    if (biometricEnabled) return set({ ready: true, tokens, locked: true });
    api.setTokens(tokens);
    set({ tokens });
    try {
      await get().refreshMe();
      void registerPushToken();
    } catch {
      await get().signOut();
    }
    set({ ready: true });
  },

  async signIn(tokens) {
    await storage.set(TOKENS_KEY, JSON.stringify(tokens));
    api.setTokens(tokens);
    set({ tokens, locked: false });
    await get().refreshMe();
    void registerPushToken();
  },

  async refreshMe() {
    const [me, membership, charter] = await Promise.all([api.getMe(), api.getMembership(), api.getCharter()]);
    set({ me, membership, charterVersion: charter.version });
  },

  async unlockWithBiometrics() {
    if (!(await biometrics.authenticate('Déverrouiller ASEBEM'))) return false;
    const { tokens } = get();
    if (!tokens) return false;
    api.setTokens(tokens);
    try {
      await get().refreshMe();
      set({ locked: false });
      void registerPushToken();
      return true;
    } catch {
      await get().signOut();
      return false;
    }
  },

  async setBiometric(enabled) {
    if (enabled) {
      if (!(await biometrics.available())) throw new Error('Aucune empreinte ou reconnaissance faciale configurée sur ce téléphone.');
    }
    await storage.set(BIOMETRIC_KEY, enabled ? '1' : '0');
    set({ biometricEnabled: enabled });
  },

  async setTheme(t) {
    await storage.set(THEME_KEY, t);
    set({ theme: t });
  },

  async signOut() {
    await unregisterPushToken(); // avant la révocation du jeton d'accès
    const { tokens } = get();
    if (tokens) await api.logout(tokens.refresh).catch(() => undefined);
    await storage.remove(TOKENS_KEY);
    api.setTokens(null);
    set({ tokens: null, me: null, membership: null, locked: false });
  },

  can(cap) {
    const status = get().membership?.status ?? get().me?.member.status;
    return status ? capabilitiesFor(status).has(cap) : false;
  },

  needsCharter() {
    const { me, charterVersion } = get();
    return !!me && charterVersion !== null && mustAcceptCharter(me.user.charterVersionAccepted, charterVersion);
  },
}));
