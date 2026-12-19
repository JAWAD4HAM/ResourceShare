import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Modal, Pressable, StyleSheet, View, ScrollView, useWindowDimensions } from 'react-native';
import { ActivityIndicator, Button as PaperButton, Chip, Divider, Icon, List, Surface, Text, TextInput, useTheme } from 'react-native-paper';
import { Image } from 'expo-image';
import { mediaUri } from './api';
import photoCredits from '../../server/demo/credits.json';
import { useApp } from './app-state';
import { shape, states, stateTones, toneRoles, type ResourceTheme, type Tone } from './theme';

export const ui = StyleSheet.create({
  page: { width: '100%', maxWidth: 1320, alignSelf: 'center', padding: 16, paddingBottom: 40, gap: 32 },
  form: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  stack: { gap: 12 },
  section: { gap: 18 },
  iconTarget: { width: 48, height: 48, margin: 0 },
});

export const layout = { medium: 600, expanded: 1024 };

export function useContentWidth() {
  const { width } = useWindowDimensions();
  return Math.min(width, 1320);
}

export function BrandMark() {
  return <Image source={require('../assets/icon.png')} accessible={false}
    style={{ width: 42, height: 42, borderRadius: 11, marginRight: 12 }} />;
}

export function Button({ contentStyle, style, ...props }: React.ComponentProps<typeof PaperButton>) {
  return <PaperButton {...props} style={[{ borderRadius: shape.control }, style]}
    contentStyle={[{ minHeight: 48 }, contentStyle]} />;
}

export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  const { width } = useWindowDimensions();
  return <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={[
    ui.page, width >= layout.medium && { padding: width >= layout.expanded ? 36 : 24, paddingBottom: 48 },
    narrow && { maxWidth: 700 },
  ]}>{children}</ScrollView>;
}

export function Title({ children, description }: { children: ReactNode; description?: string }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  return <View style={{ gap: 8 }}>
    <Text variant={width >= layout.medium ? 'headlineLarge' : 'headlineMedium'} accessibilityRole="header" style={{ color: colors.onSurface }}>{children}</Text>
    {description && <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant, maxWidth: 760 }}>{description}</Text>}
  </View>;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <View style={ui.section}>
    <View style={ui.spread}>
      <Text variant="titleLarge" accessibilityRole="header" style={{ flexShrink: 1 }}>{title}</Text>
      {action}
    </View>
    {children}
  </View>;
}

export function Panel({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <Surface elevation={0} style={{ backgroundColor: colors.surface, padding: 20, borderRadius: shape.card,
    gap: 16, borderWidth: 1, borderColor: colors.outlineVariant }}>{children}</Surface>;
}

export function WorkspaceHeader({ title, context, icon, tone = 'primary', children }: {
  title: string; context?: string; icon: string; tone?: 'primary' | 'tertiary'; children?: ReactNode;
}) {
  const { colors } = useTheme();
  const accent = tone === 'primary' ? colors.primary : colors.tertiary;
  const accentContainer = tone === 'primary' ? colors.primaryContainer : colors.tertiaryContainer;
  const accentContent = tone === 'primary' ? colors.onPrimaryContainer : colors.onTertiaryContainer;
  const { width } = useWindowDimensions();
  return <View style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant,
    borderRadius: shape.feature, padding: width >= layout.medium ? 28 : 20, gap: 20 }}>
    <View style={[ui.row, { gap: 16, flexWrap: 'nowrap' }]}>
      <View style={{ width: 60, height: 60, borderRadius: shape.control, backgroundColor: accentContainer,
        justifyContent: 'center', alignItems: 'center' }} accessible={false}>
        <Icon source={icon} color={accentContent} size={30} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        {context && <Text variant="labelLarge" style={{ color: accent }}>{context}</Text>}
        <Text variant="headlineLarge" accessibilityRole="header" style={{ color: colors.onSurface }}>{title}</Text>
      </View>
    </View>
    {children && <View style={{ borderTopWidth: 1, borderColor: colors.outlineVariant, paddingTop: 20, gap: 12 }}>{children}</View>}
  </View>;
}

export function Metrics({ values }: { values: [string, string | number, string, Tone][] }) {
  const { colors } = useTheme<ResourceTheme>();
  const { width, fontScale } = useWindowDimensions();
  const single = width < 350 || fontScale >= 1.35;
  return <View style={[ui.row, { gap: 14, alignItems: 'stretch' }]}>
    {values.map(([label, value, icon, tone]) => {
      const [container, content] = toneRoles[tone];
      return <View key={label} style={{ flexGrow: 1, flexBasis: single ? '100%' : values.length === 6 ? '30%' : '22%', minWidth: 132,
        padding: 18, gap: 12, borderRadius: shape.card, backgroundColor: colors.surface,
        borderWidth: 1, borderColor: colors.outlineVariant }}>
        <View style={{ width: 42, height: 42, backgroundColor: colors[container], borderRadius: shape.control, alignItems: 'center', justifyContent: 'center' }}>
          <Icon source={icon} color={colors[content]} size={23} />
        </View>
        <View style={{ gap: 3 }}>
          <Text variant={width < layout.medium ? "headlineSmall" : "headlineMedium"} style={{ color: colors.onSurface }}>{value}</Text>
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>{label}</Text>
        </View>
      </View>;
    })}
  </View>;
}

export function ConnectionNotice() {
  const { online, checkConnection } = useApp();
  const { colors } = useTheme<ResourceTheme>();
  if (online) return null;
  return <View style={[ui.row, { flexWrap: 'nowrap', backgroundColor: colors.warningContainer, paddingHorizontal: 16 }]}>
    <Icon source="wifi-off" size={20} color={colors.onWarningContainer} />
    <Text variant="bodyMedium" style={{ flex: 1, color: colors.onWarningContainer }} accessibilityLiveRegion="polite">
      Hors ligne · Les données peuvent avoir changé.
    </Text>
    <Button textColor={colors.onWarningContainer} onPress={() => void checkConnection()}>Réessayer</Button>
  </View>;
}

export function State({ icon, title, detail, action }: { icon: string; title: string; detail?: string; action?: ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 16, gap: 12, backgroundColor: colors.surface,
    borderRadius: shape.card, borderWidth: 1, borderColor: colors.outlineVariant }}>
    <View style={{ backgroundColor: colors.primaryContainer, borderRadius: shape.control, width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>
      <Icon source={icon} size={26} color={colors.onPrimaryContainer} />
    </View>
    <Text variant="titleMedium" style={{ textAlign: 'center' }}>{title}</Text>
    {detail && <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant, textAlign: 'center', maxWidth: 420 }}>{detail}</Text>}
    {action}
  </View>;
}

export function Pending({ error, loading, empty, refresh, children }: {
  error?: string; loading?: boolean; empty?: string; refresh?: () => void; children?: ReactNode;
}) {
  if (loading && !children) return <ActivityIndicator accessibilityLabel="Chargement" style={{ padding: 24 }} />;
  if (error && !children) return <State icon="alert-circle-outline" title="Chargement impossible" detail={error}
    action={refresh && <Button mode="outlined" onPress={refresh}>Réessayer</Button>} />;
  if (!children) return <State icon="tray" title={empty || 'Aucun résultat pour le moment'} />;
  return <>{error ? <ErrorLine error={error} /> : null}{children}</>;
}

export function Field({ style, outlineStyle, ...props }: React.ComponentProps<typeof TextInput>) {
  const { colors } = useTheme();
  return <TextInput mode="outlined" autoCorrect={false} {...props}
    style={[{ backgroundColor: colors.surface }, style]} outlineStyle={[{ borderRadius: shape.control }, outlineStyle]}
    accessibilityLabel={props.accessibilityLabel || (typeof props.label === 'string' ? props.label : undefined)} />;
}

export function ErrorLine({ error }: { error?: string }) {
  const { colors } = useTheme();
  return error ? <Text variant="bodyMedium" accessibilityRole="alert" accessibilityLiveRegion="polite"
    style={{ color: colors.error, marginVertical: 4 }}>{error}</Text> : null;
}

export type Choice<T> = { value: T; label: string };
export function Select<T extends number | string>({ label, value, options, set }: {
  label: string; value: T | undefined; options: Choice<T>[]; set: (value: T) => void;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const chosen = options.find((option) => option.value === value);
  const close = () => setOpen(false);
  return <>
    <Button mode="outlined" icon="chevron-down" accessibilityLabel={label + (chosen ? ', ' + chosen.label : '')}
      onPress={() => setOpen(true)} disabled={!options.length}>
      {chosen ? label + ' · ' + chosen.label : label}
    </Button>
    <Modal transparent visible={open} onRequestClose={close}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, backgroundColor: colors.backdrop }}>
        <Pressable accessible={false} onPress={close} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 440, maxHeight: '85%', padding: 16, gap: 8,
          borderRadius: shape.feature, backgroundColor: colors.surface }}>
          <Text variant="titleLarge" accessibilityRole="header">{label}</Text>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
            {options.map((option) => <List.Item key={option.value} title={option.label} titleNumberOfLines={0}
              accessibilityRole="radio" accessibilityState={{ checked: option.value === value }}
              left={(props) => <List.Icon {...props} icon={option.value === value ? 'radiobox-marked' : 'radiobox-blank'} />}
              onPress={() => { set(option.value); close(); }} />)}
          </ScrollView>
          <Button onPress={close}>Annuler</Button>
        </View>
      </View>
    </Modal>
  </>;
}

export function Status({ value }: { value: string }) {
  const { colors } = useTheme<ResourceTheme>();
  const [container, content] = toneRoles[stateTones[value] ?? 'neutral'];
  return <Chip compact style={{ alignSelf: 'flex-start', backgroundColor: colors[container], borderRadius: 8 }}
    textStyle={{ color: colors[content] }}>{states[value] || value}</Chip>;
}

type PhotoCreditInfo = { title: string; author: string; license: string; licenseUrl: string; source: string };
const credits = photoCredits as Record<string, PhotoCreditInfo>;

export function PhotoCredit({ path }: { path?: string }) {
  const { colors } = useTheme();
  const credit = path ? credits[path] : undefined;
  if (!credit) return null;
  return <View style={ui.spread}>
    <Text variant="labelSmall" style={{ flexShrink: 1, color: colors.onSurfaceVariant }}>Photo d’illustration · {credit.author} · {credit.license}</Text>
    <Button icon="open-in-new" onPress={() => void Linking.openURL(credit.source)}>Source et licence</Button>
  </View>;
}

export function Photo({ path, ratio = 1.65, icon = 'image-outline', label }: {
  path?: string; ratio?: number; icon?: string; label?: string;
}) {
  const { colors } = useTheme();
  const [failedPath, setFailedPath] = useState<string>();
  const { online } = useApp();
  useEffect(() => { if (online) setFailedPath(undefined); }, [online]);
  return path && failedPath !== path ? <Image source={mediaUri(path)} cachePolicy="memory-disk" contentFit="cover"
    accessible={Boolean(label)} accessibilityLabel={label} onError={() => setFailedPath(path)}
    style={{ width: '100%', aspectRatio: ratio, backgroundColor: colors.surfaceVariant }} />
    : <View style={{ width: '100%', aspectRatio: ratio, backgroundColor: colors.surfaceVariant, alignItems: 'center', justifyContent: 'center' }}>
      <Icon source={icon} color={colors.onSurfaceVariant} size={35} />
    </View>;
}

export function Entry({ title, description, icon, press, right, selected }: {
  title: string; description?: string; icon?: string; press?: () => void; right?: ReactNode; selected?: boolean;
}) {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = Boolean(right) && (width < 460 || fontScale >= 1.35);
  return <><List.Item title={title} titleNumberOfLines={0} descriptionNumberOfLines={0}
    description={stacked ? () => <View style={{ gap: 6, paddingTop: 4 }}>
      {description && <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>{description}</Text>}
      {right}
    </View> : description}
    titleStyle={{ color: colors.onSurface }} descriptionStyle={{ color: colors.onSurfaceVariant }}
    style={{ minHeight: 64, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: selected ? colors.primaryContainer : colors.surface }}
    onPress={press} accessibilityRole={press ? 'button' : undefined} accessibilityState={selected === undefined ? undefined : { selected }}
    left={icon ? () => <View style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center',
      backgroundColor: colors.surfaceVariant, borderRadius: shape.control, alignSelf: 'center', marginRight: 8 }}>
      <Icon source={icon} size={22} color={colors.onSurfaceVariant} />
    </View> : undefined}
    right={right && !stacked ? () => <View style={{ justifyContent: 'center' }}>{right}</View> : press ? (props) => <List.Icon {...props} icon="chevron-right" /> : undefined} />
    <Divider /></>;
}

export function amount(value: string) {
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(value.trim())) return Number.NaN;
  return Math.round(Number(value.replace(',', '.')) * 100);
}
