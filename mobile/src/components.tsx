import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, tones, type Tone } from './theme';

export function Screen({
  children,
  scroll = true,
  refreshing,
  onRefresh,
  footer,
}: {
  children: ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  footer?: ReactNode;
}) {
  const refreshControl = onRefresh ? (
    <RefreshControl
      refreshing={Boolean(refreshing)}
      onRefresh={onRefresh}
      tintColor={colors.brand}
      colors={[colors.brand]}
      progressBackgroundColor={colors.surface}
    />
  ) : undefined;

  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />
      {scroll ? (
        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={s.flex}>{children}</View>
      )}
      {footer}
    </SafeAreaView>
  );
}

export function TopBar({
  title,
  subtitle,
  onBack,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <View style={s.topbar}>
      {onBack ? (
        <Pressable onPress={onBack} style={s.backBtn} hitSlop={12} accessibilityLabel="Go back">
          <Text style={s.backIcon}>←</Text>
        </Pressable>
      ) : null}
      <View style={s.flex}>
        <Text style={s.topTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={s.topSub} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Badge({ label, tone = 'slate' }: { label: string; tone?: Tone }) {
  const t = tones[tone];
  return (
    <View style={[s.badge, { backgroundColor: t.bg, borderColor: t.border }]}>
      <Text style={[s.badgeText, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

export function Button({
  label,
  onPress,
  loading,
  disabled,
  variant = 'primary',
  small,
  style,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = Boolean(disabled || loading);
  const palette: Record<string, { bg: string; border: string; fg: string }> = {
    primary: { bg: colors.brand, border: colors.brand, fg: '#ffffff' },
    secondary: { bg: colors.surface2, border: colors.borderStrong, fg: colors.text },
    ghost: { bg: 'transparent', border: 'transparent', fg: colors.text2 },
    danger: { bg: 'rgba(251,113,133,0.14)', border: 'rgba(251,113,133,0.4)', fg: '#ffb4c0' },
    soft: { bg: 'rgba(79,140,255,0.12)', border: 'rgba(79,140,255,0.3)', fg: '#b9d1ff' },
  };
  const p = palette[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        s.button,
        small && s.buttonSmall,
        { backgroundColor: p.bg, borderColor: p.border, opacity: isDisabled ? 0.55 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={p.fg} style={{ marginRight: 8 }} /> : null}
      <Text style={[s.buttonText, small && s.buttonTextSmall, { color: p.fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  inputStyle,
  ...props
}: TextInputProps & { label: string; hint?: string; inputStyle?: StyleProp<TextStyle> }) {
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor="#5f7196"
        autoCapitalize="none"
        {...props}
        style={[s.input, inputStyle]}
      />
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Loader({ label }: { label?: string }) {
  return (
    <View style={s.loader}>
      <ActivityIndicator size="large" color={colors.brand} />
      {label ? <Text style={s.loaderText}>{label}</Text> : null}
    </View>
  );
}

export function Empty({ title, text }: { title: string; text?: string }) {
  return (
    <View style={s.empty}>
      <Text style={s.emptyTitle}>{title}</Text>
      {text ? <Text style={s.emptyText}>{text}</Text> : null}
    </View>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <View style={s.errorBanner}>
      <Text style={s.errorText}>{message}</Text>
    </View>
  );
}

export function KV({ label, value, children }: { label: string; value?: string; children?: ReactNode }) {
  return (
    <View style={s.kv}>
      <Text style={s.kvLabel}>{label}</Text>
      {children ?? <Text style={s.kvValue}>{value ?? '-'}</Text>}
    </View>
  );
}

export function Divider() {
  return <View style={s.divider} />;
}

export function SectionTitle({ children }: { children: string }) {
  return <Text style={s.sectionTitle}>{children}</Text>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingBottom: 36 },
  topbar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  backIcon: { color: colors.text, fontSize: 18, lineHeight: 20 },
  topTitle: { color: colors.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  topSub: { color: colors.muted, fontSize: 12.5, marginTop: 2 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.2 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  buttonSmall: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10 },
  buttonText: { fontSize: 15, fontWeight: '700' },
  buttonTextSmall: { fontSize: 13 },
  field: { marginBottom: 14 },
  fieldLabel: { color: colors.text2, fontSize: 12.5, fontWeight: '700', marginBottom: 6, letterSpacing: 0.2 },
  input: {
    backgroundColor: colors.input,
    borderColor: colors.borderStrong,
    borderWidth: 1,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 11,
    color: colors.text,
    fontSize: 15,
  },
  hint: { color: colors.muted, fontSize: 12, marginTop: 5 },
  loader: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  loaderText: { color: colors.muted, fontSize: 13.5, marginTop: 12 },
  empty: { alignItems: 'center', paddingVertical: 30, paddingHorizontal: 16 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: '700', marginBottom: 4, textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 13, textAlign: 'center', lineHeight: 19 },
  errorBanner: {
    backgroundColor: 'rgba(251,113,133,0.1)',
    borderColor: 'rgba(251,113,133,0.35)',
    borderWidth: 1,
    borderRadius: 11,
    padding: 11,
    marginBottom: 12,
  },
  errorText: { color: '#ffc0cb', fontSize: 13.5 },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  kvLabel: { color: colors.muted, fontSize: 13 },
  kvValue: { color: colors.text, fontSize: 13.5, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 12 },
  sectionTitle: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginTop: 8,
    marginBottom: 8,
  },
});
