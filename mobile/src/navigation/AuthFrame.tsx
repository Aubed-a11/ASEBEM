/**
 * Cadre des écrans de connexion. Sur téléphone, le formulaire seul. Sur grand écran, un
 * panneau éditorial aux couleurs du Bénin à gauche et le formulaire à droite.
 */
import React from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { fonts } from '../theme/tokens';
import { useLayout } from '../theme/layout';
import { Text } from '../components/ui';

const PILLARS = [
  { title: 'Carte membre numérique', body: 'Votre adhésion, vos cotisations et vos reçus, toujours sur vous.' },
  { title: 'Cellule d’écoute', body: 'Une écoute confidentielle, que votre cotisation soit à jour ou non.' },
  { title: 'Communauté par ville', body: 'Rabat, Casablanca, Fès, Marrakech et toutes les autres villes.' },
];

function BrandPanel() {
  const { p } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: p.bgBar, borderRightWidth: 1, borderRightColor: p.line, overflow: 'hidden' }}>
      {/* Drapeau stylisé : bande verte verticale, jaune et rouge empilées, comme le drapeau du Bénin */}
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 14, flexDirection: 'row' }} accessibilityElementsHidden>
        <View style={{ flex: 1, backgroundColor: p.green }} />
      </View>
      <View style={{ position: 'absolute', top: 0, left: 14, right: 0, height: 7, backgroundColor: p.yellow }} accessibilityElementsHidden />
      <View style={{ position: 'absolute', top: 7, left: 14, right: 0, height: 7, backgroundColor: p.red }} accessibilityElementsHidden />

      {/* Mot-symbole en filigrane */}
      <Text
        style={{ position: 'absolute', right: -24, bottom: -46, fontFamily: fonts.displayHeavy, fontSize: 220, lineHeight: 220, letterSpacing: -4, opacity: 0.045 }}
        color={p.text}
      >
        ASEBEM
      </Text>

      <View style={{ flex: 1, paddingHorizontal: 72, paddingVertical: 64, justifyContent: 'space-between', maxWidth: 760 }}>
        <View>
          <Text style={{ fontFamily: fonts.displayHeavy, fontSize: 26, letterSpacing: 1 }} color={p.gold}>ASEBEM</Text>
          <Text variant="caption" style={{ marginTop: 2 }}>Association des Stagiaires et Étudiants Béninois au Maroc</Text>
        </View>

        <View style={{ marginVertical: 48 }}>
          <Text style={{ fontFamily: fonts.displayHeavy, fontSize: 58, lineHeight: 62, letterSpacing: -1 }}>
            Loin de Cotonou,{'\n'}jamais seul.
          </Text>
          <Text color={p.text2} style={{ fontSize: 18, lineHeight: 28, marginTop: 20, maxWidth: 520 }}>
            L’espace des membres de l’ASEBEM : adhésion, entraide, actualités du Bureau et vie de la communauté, partout au Maroc.
          </Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 28 }}>
          {PILLARS.map((x, i) => (
            <View key={x.title} style={{ flex: 1, borderTopWidth: 2, borderTopColor: [p.green, p.yellow, p.red][i], paddingTop: 14 }}>
              <Text style={{ fontFamily: fonts.bodySemi }}>{x.title}</Text>
              <Text variant="bodySmall" color={p.text3} style={{ marginTop: 6 }}>{x.body}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

export function AuthFrame({ children }: { children: React.ReactNode }) {
  const { p } = useTheme();
  const { wide } = useLayout();
  if (!wide) return <View style={{ flex: 1, backgroundColor: p.bg }}>{children}</View>;
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: p.bg }}>
      <BrandPanel />
      <View style={{ width: 520, backgroundColor: p.bg }}>
        <View style={{ flex: 1 }}>{children}</View>
        {Platform.OS === 'web' && (
          <Pressable onPress={() => window.open('/android.html', '_blank')} accessibilityRole="link" style={{ padding: 18, borderTopWidth: 1, borderTopColor: p.line, alignItems: 'center' }}>
            <Text variant="bodySmall" color={p.gold} style={{ fontFamily: fonts.bodySemi }}>Télécharger l’application Android</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
