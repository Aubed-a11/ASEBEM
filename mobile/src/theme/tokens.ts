/**
 * Jetons du design system « Nuit de Cotonou » (§17). Aucune couleur en dur dans les écrans.
 * Dans le monorepo final, ce fichier vient de packages/ui-tokens.
 */
export const dark = {
  bg: '#0A1626',
  bgBar: '#0D1B2E',
  surface: '#12233A',
  surface2: '#1A2F4B',
  line: '#1E3352',
  line2: '#243B5C',
  text: '#F4F1EA',
  text2: '#B4C2D4',
  text3: '#9FB0C6',
  gold: '#E3B04B',
  onGold: '#0A1626',
  green: '#2FBF71',
  yellow: '#F5D547',
  red: '#F0534F',
  overlay: 'rgba(5, 12, 22, 0.72)',
};

export const light: typeof dark = {
  bg: '#F3F5F8',
  bgBar: '#FFFFFF',
  surface: '#FFFFFF',
  surface2: '#E6EBF2',
  line: '#D9E0EA',
  line2: '#C8D2DF',
  text: '#102A43',
  text2: '#3E5570',
  text3: '#5B708A',
  gold: '#B8862A', // or assombri pour garder 4,5:1 sur fond clair
  onGold: '#FFFFFF',
  green: '#1E8E52',
  yellow: '#B89A12',
  red: '#C93A36',
  overlay: 'rgba(16, 42, 67, 0.55)',
};

export type Palette = typeof dark;

export const fonts = {
  display: 'BricolageGrotesque_700Bold',
  displayHeavy: 'BricolageGrotesque_800ExtraBold',
  displaySemi: 'BricolageGrotesque_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
};

export const type = {
  hero: { fontFamily: fonts.displayHeavy, fontSize: 44, lineHeight: 48 },
  screenTitle: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34 },
  sectionTitle: { fontFamily: fonts.display, fontSize: 19, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21 },
  bodySmall: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16 },
  label: { fontFamily: fonts.bodySemi, fontSize: 12, lineHeight: 16, letterSpacing: 0.96, textTransform: 'uppercase' as const },
  button: { fontFamily: fonts.bodySemi, fontSize: 15, lineHeight: 20 },
};

export const radius = { field: 14, button: 16, card: 20, cardLg: 24, memberCard: 28, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };
export const screenMargin = 20;
export const touch = { min: 44, button: 52 };

/** Couleur d'accent stable par ville (couleurs du drapeau en rotation). */
export function cityAccent(p: Palette, slug: string): string {
  const colors = [p.green, p.yellow, p.red, p.gold];
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return colors[h % colors.length];
}
