/**
 * Composants de base du design system (§17.4). Icônes au trait (Feather), jamais d'émojis
 * dans l'interface (les réactions des messages sont du contenu, pas de l'interface).
 */
import React from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text as RNText, TextInput, View,
  type PressableProps, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { fonts, radius, screenMargin, space, touch, type } from '../theme/tokens';
import { contentWidth, useLayout } from '../theme/layout';
import type { MemberStatus } from '../domain/types';
import { STATUS_LABEL } from '../domain/membership';
import { isDemo } from '../api';

export type IconName = React.ComponentProps<typeof Feather>['name'];

export function Icon({ name, size = 22, color, style }: { name: IconName; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  const { p } = useTheme();
  return <Feather name={name} size={size} color={color ?? p.text} style={style} accessibilityElementsHidden importantForAccessibility="no" />;
}

type TextVariant = keyof typeof type;
export function Text({
  variant = 'body', color, style, children, numberOfLines, accessibilityRole,
}: {
  variant?: TextVariant; color?: string; style?: StyleProp<TextStyle>; children: React.ReactNode; numberOfLines?: number;
  accessibilityRole?: 'header' | 'text' | 'link';
}) {
  const { p } = useTheme();
  const defaultColor = variant === 'caption' || variant === 'label' ? p.text3 : p.text;
  return (
    <RNText
      style={[type[variant], { color: color ?? defaultColor }, style]}
      numberOfLines={numberOfLines}
      accessibilityRole={accessibilityRole ?? (variant === 'screenTitle' || variant === 'hero' ? 'header' : undefined)}
      maxFontSizeMultiplier={1.6}
    >
      {children}
    </RNText>
  );
}

export function Screen({
  children, scroll = true, padded = true, refreshing, onRefresh, style, edges = ['top'], width = 'reading',
}: {
  children: React.ReactNode; scroll?: boolean; padded?: boolean; refreshing?: boolean; onRefresh?: () => void;
  style?: StyleProp<ViewStyle>; edges?: ('top' | 'bottom')[];
  /** Largeur maximale du contenu sur grand écran : formulaire, lecture ou tableau de bord. */
  width?: keyof typeof contentWidth;
}) {
  const { p } = useTheme();
  const { medium } = useLayout();
  // Sur grand écran, le contenu forme une colonne centrée au lieu de s'étirer sur toute la largeur
  const column: ViewStyle = { width: '100%', maxWidth: contentWidth[width], alignSelf: 'center' };
  const pad = medium ? 32 : screenMargin;
  const content = scroll ? (
    <ScrollView
      contentContainerStyle={[column, padded && { padding: pad, paddingBottom: 56 }, style]}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={p.gold} /> : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, column, padded && { padding: pad }, style]}>{children}</View>
  );
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: p.bg }} edges={edges}>
      {isDemo && <DemoBanner />}
      {content}
    </SafeAreaView>
  );
}

function DemoBanner() {
  const { p } = useTheme();
  return (
    <View style={{ backgroundColor: p.surface2, paddingVertical: 2, alignItems: 'center' }} accessibilityRole="text">
      <Text variant="caption" color={p.text3}>Mode démo · données fictives · code e-mail 123456</Text>
    </View>
  );
}

export function Button({
  title, onPress, variant = 'primary', icon, loading, disabled, style, accessibilityLabel, small,
}: {
  title: string; onPress?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; icon?: IconName;
  loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string; small?: boolean;
}) {
  const { p } = useTheme();
  const bg = variant === 'primary' ? p.gold : variant === 'danger' ? p.red : 'transparent';
  const fg = variant === 'primary' ? p.onGold : variant === 'danger' ? '#fff' : variant === 'ghost' ? p.gold : p.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={({ pressed }) => [
        {
          minHeight: small ? touch.min : touch.button, borderRadius: radius.button, paddingHorizontal: small ? 14 : 20,
          backgroundColor: bg, borderWidth: variant === 'secondary' ? 1.5 : 0, borderColor: p.line2,
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text variant="button" color={fg}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, badge, color }: { icon: IconName; onPress: () => void; label: string; badge?: number; color?: string }) {
  const { p } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}
      style={{ width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} color={color ?? p.text} />
      {!!badge && badge > 0 && (
        <View style={{ position: 'absolute', top: 6, right: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: p.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
          <Text variant="caption" color="#fff" style={{ fontFamily: fonts.bodyBold, fontSize: 11 }}>{badge > 99 ? '99+' : String(badge)}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Field({
  label, error, prefix, hint, style, ...props
}: TextInputProps & { label: string; error?: string | null; prefix?: string; hint?: string; style?: StyleProp<ViewStyle> }) {
  const { p } = useTheme();
  return (
    <View style={[{ marginBottom: space.lg }, style]}>
      <Text variant="label" style={{ marginBottom: 6 }}>{label}</Text>
      <View
        style={{
          flexDirection: 'row', alignItems: 'center', minHeight: touch.button, borderRadius: radius.field,
          backgroundColor: p.surface, borderWidth: 1.5, borderColor: error ? p.red : p.line, paddingHorizontal: 14,
        }}
      >
        {prefix && <Text color={p.gold} style={{ fontFamily: fonts.bodySemi, marginRight: 2 }}>{prefix}</Text>}
        <TextInput
          placeholderTextColor={p.text3}
          accessibilityLabel={label}
          style={{ flex: 1, color: p.text, fontFamily: fonts.body, fontSize: 15, paddingVertical: 12 }}
          {...props}
        />
      </View>
      {error ? <Text variant="caption" color={p.red} style={{ marginTop: 4 }}>{error}</Text> : hint ? <Text variant="caption" style={{ marginTop: 4 }}>{hint}</Text> : null}
    </View>
  );
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  const { p } = useTheme();
  const s = [{ backgroundColor: p.surface, borderRadius: radius.card, padding: space.lg, borderWidth: 1, borderColor: p.line }, style];
  if (!onPress) return <View style={s}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [s, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export function Pill({ label, active, onPress, color }: { label: string; active?: boolean; onPress?: () => void; color?: string }) {
  const { p } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={{
        minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: 'center',
        backgroundColor: active ? color ?? p.gold : p.surface, borderWidth: 1, borderColor: active ? color ?? p.gold : p.line,
      }}
    >
      <Text variant="bodySmall" color={active ? p.onGold : p.text2} style={{ fontFamily: fonts.bodySemi }}>{label}</Text>
    </Pressable>
  );
}

export function Avatar({ name, size = 40, online, ring }: { name: string; size?: number; online?: boolean; ring?: 'unseen' | 'seen' | null }) {
  const { p } = useTheme();
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
  const inner = (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.bodySemi, fontSize: size * 0.36 }} color={p.text}>{initials}</Text>
      {online && <View style={{ position: 'absolute', bottom: 0, right: 0, width: size * 0.28, height: size * 0.28, borderRadius: size, backgroundColor: p.green, borderWidth: 2, borderColor: p.bg }} />}
    </View>
  );
  if (!ring) return inner;
  return <StoryRing seen={ring === 'seen'} size={size + 8}>{inner}</StoryRing>;
}

/** Anneau aux couleurs du drapeau pour une story non vue, gris pour une story vue (§8.4). */
export function StoryRing({ seen, size, children }: { seen: boolean; size: number; children: React.ReactNode }) {
  const { p } = useTheme();
  if (seen) {
    return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2.5, borderColor: p.line2, alignItems: 'center', justifyContent: 'center' }}>{children}</View>;
  }
  // Trois arcs (vert, jaune, rouge) : bordures colorées sur trois côtés + rotation
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2.5, borderLeftColor: p.green, borderTopColor: p.yellow, borderRightColor: p.red, borderBottomColor: p.green, transform: [{ rotate: '-45deg' }] }} />
      {children}
    </View>
  );
}

export function StatusBadge({ status }: { status: MemberStatus }) {
  const { p } = useTheme();
  const color = status === 'up_to_date' ? p.green : status === 'late' ? p.yellow : status === 'created' ? p.gold : p.red;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: color + '22' }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text variant="caption" color={color} style={{ fontFamily: fonts.bodySemi }}>{STATUS_LABEL[status]}</Text>
    </View>
  );
}

export function OfficialMark() {
  const { p } = useTheme();
  return (
    <View accessibilityLabel="Compte officiel" style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: p.gold, alignItems: 'center', justifyContent: 'center', marginLeft: 4 }}>
      <Feather name="check" size={11} color={p.onGold} />
    </View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { p } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xxl, marginBottom: space.md }}>
      <Text variant="sectionTitle" accessibilityRole="header">{title}</Text>
      {action && (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={10}>
          <Text variant="bodySmall" color={p.gold} style={{ fontFamily: fonts.bodySemi }}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function Banner({ tone = 'info', icon, title, body, action, onAction }: { tone?: 'info' | 'warn' | 'danger' | 'success'; icon?: IconName; title: string; body?: string; action?: string; onAction?: () => void }) {
  const { p } = useTheme();
  const color = tone === 'warn' ? p.yellow : tone === 'danger' ? p.red : tone === 'success' ? p.green : p.gold;
  return (
    <View style={{ flexDirection: 'row', gap: 12, padding: space.lg, borderRadius: radius.card, backgroundColor: color + '1A', borderWidth: 1, borderColor: color + '55', marginBottom: space.lg }} accessibilityRole="alert">
      <Icon name={icon ?? (tone === 'danger' ? 'alert-octagon' : tone === 'warn' ? 'alert-triangle' : tone === 'success' ? 'check-circle' : 'info')} color={color} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: fonts.bodySemi }}>{title}</Text>
        {body && <Text variant="bodySmall" color={p.text2} style={{ marginTop: 2 }}>{body}</Text>}
        {action && (
          <Pressable onPress={onAction} accessibilityRole="button" style={{ marginTop: 8, minHeight: 32, justifyContent: 'center' }}>
            <Text variant="bodySmall" color={color} style={{ fontFamily: fonts.bodySemi }}>{action}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function EmptyState({ icon, title, body, action, onAction }: { icon: IconName; title: string; body?: string; action?: string; onAction?: () => void }) {
  const { p } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24, gap: 10 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: p.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={28} color={p.text3} />
      </View>
      <Text variant="sectionTitle" style={{ textAlign: 'center' }}>{title}</Text>
      {body && <Text variant="bodySmall" color={p.text2} style={{ textAlign: 'center' }}>{body}</Text>}
      {action && <Button title={action} onPress={onAction} small style={{ marginTop: 8 }} />}
    </View>
  );
}

export function Skeleton({ height = 64, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const { p } = useTheme();
  return <View style={[{ height, borderRadius: radius.card, backgroundColor: p.surface, marginBottom: space.md }, style]} accessibilityLabel="Chargement" />;
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Une erreur est survenue.';
  const offline = /réseau|Connexion impossible/i.test(message);
  return <EmptyState icon={offline ? 'wifi-off' : 'alert-circle'} title={offline ? 'Pas de connexion' : 'Oups'} body={message} action={onRetry ? 'Réessayer' : undefined} onAction={onRetry} />;
}

export function Row({ icon, title, subtitle, onPress, right, danger }: { icon?: IconName; title: string; subtitle?: string; onPress?: () => void; right?: React.ReactNode; danger?: boolean }) {
  const { p } = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingVertical: 10, opacity: pressed ? 0.7 : 1, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.line })}>
      {icon && (
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: p.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={18} color={danger ? p.red : p.gold} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text color={danger ? p.red : p.text} style={{ fontFamily: fonts.bodyMedium }}>{title}</Text>
        {subtitle && <Text variant="caption" style={{ marginTop: 2 }}>{subtitle}</Text>}
      </View>
      {right ?? (onPress ? <Icon name="chevron-right" size={18} color={p.text3} /> : null)}
    </Pressable>
  );
}

export function Header({ title, onBack, right }: { title: string; onBack?: () => void; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 8 }}>
      {onBack ? <IconButton icon="arrow-left" onPress={onBack} label="Retour" /> : <View style={{ width: 12 }} />}
      <Text variant="sectionTitle" numberOfLines={1} style={{ flex: 1, marginLeft: 4 }} accessibilityRole="header">{title}</Text>
      {right}
    </View>
  );
}

export const pressableProps = (label: string): Partial<PressableProps> => ({ accessibilityRole: 'button', accessibilityLabel: label });
