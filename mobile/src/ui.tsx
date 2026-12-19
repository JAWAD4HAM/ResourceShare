import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View, ScrollView, useWindowDimensions } from 'react-native';
import { ActivityIndicator, Button as PaperButton, Chip, Divider, Icon, List, Surface, Text, TextInput, useTheme } from 'react-native-paper';
import { Image } from 'expo-image';
import { mediaUri } from './api';
import { useApp } from './app-state';
import { states, stateTones, toneRoles, type ResourceTheme, type Tone } from './theme';

export const ui = StyleSheet.create({
  page: { width: '100%', maxWidth: 1280, alignSelf: 'center', padding: 16, paddingBottom: 36, gap: 28 },
  form: { width: '100%', maxWidth: 640, alignSelf: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  stack: { gap: 12 },
  section: { gap: 16 },
  iconTarget: { width: 48, height: 48, margin: 0 },
});

export const layout = { medium: 600, expanded: 1024 };

export function useContentWidth() {
  const { width } = useWindowDimensions();
  return Math.min(width, 1280);
}

export function BrandMark() {
  return <Image source={require('../assets/icon.png')} accessible={false}
    style={{ width: 40, height: 40, borderRadius: 11, marginRight: 12 }} />;
}

export function Button({ contentStyle, ...props }: React.ComponentProps<typeof PaperButton>) {
  return <PaperButton {...props} contentStyle={[{ minHeight: 48 }, contentStyle]} />;
}

export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  const { width } = useWindowDimensions();
  return <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={[
    ui.page, width >= layout.medium && { padding: width >= layout.expanded ? 32 : 24, paddingBottom: 40 },
    narrow && { maxWidth: 700 },
  ]}>{children}</ScrollView>;
}

export function Title({ children, description }: { children: ReactNode; description?: string }) {
  const { colors } = useTheme();
  return <View style={{ gap: 6 }}>
    <Text variant="headlineMedium" accessibilityRole="header" style={{ fontWeight: '800', letterSpacing: -0.6 }}>{children}</Text>
    {description && <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>{description}</Text>}
  </View>;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return <View style={ui.section}>
    <View style={ui.spread}>
      <Text variant="titleLarge" accessibilityRole="header" style={{ fontWeight: '700', flexShrink: 1 }}>{title}</Text>
      {action}
    </View>
    {children}
  </View>;
}

export function Panel({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <Surface elevation={0} style={{ padding: 20, borderRadius: 18, gap: 14, borderWidth: 1, borderColor: colors.outlineVariant }}>{children}</Surface>;
}

export function WorkspaceHeader({ title, context, icon, tone = 'primary', children }: {
  title: string; context?: string; icon: string; tone?: 'primary' | 'tertiary'; children?: ReactNode;
}) {
  const { colors } = useTheme();
  const foreground = tone === 'primary' ? colors.onPrimaryContainer : colors.onTertiaryContainer;
  return <View style={{ backgroundColor: tone === 'primary' ? colors.primaryContainer : colors.tertiaryContainer,
    borderRadius: 24, padding: 20, gap: 16 }}>
    <View style={[ui.row, { gap: 16, flexWrap: 'nowrap' }]}>
      <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: colors.surface,
        justifyContent: 'center', alignItems: 'center' }} accessible={false}>
        <Icon source={icon} color={tone === 'primary' ? colors.primary : colors.tertiary} size={24} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        {context && <Text variant="labelLarge" style={{ color: foreground }}>{context}</Text>}
        <Text variant="headlineMedium" accessibilityRole="header" style={{ color: foreground, fontWeight: '700' }}>{title}</Text>
      </View>
    </View>
    {children}
  </View>;
}

export function Metrics({ values }: { values: [string, string | number, string, Tone][] }) {
  const { colors } = useTheme<ResourceTheme>();
  return <View style={[ui.row, { gap: 12, alignItems: 'stretch' }]}>
    {values.map(([label, value, icon, tone]) => {
      const [container, content] = toneRoles[tone];
      return <View key={label} style={{ flexGrow: 1, flexBasis: values.length === 6 ? '30%' : '22%', minWidth: 128,
        padding: 16, gap: 8, borderRadius: 16, backgroundColor: colors[container] }}>
        <Icon source={icon} color={colors[content]} size={22} />
        <Text variant="headlineSmall" style={{ color: colors[content], fontWeight: '700' }}>{value}</Text>
        <Text variant="bodyMedium" style={{ color: colors[content] }}>{label}</Text>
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
  return <View style={{ alignItems: 'center', paddingVertical: 32, gap: 12 }}>
    <View style={{ backgroundColor: colors.primaryContainer, borderRadius: 18, width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>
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

export function Field(props: React.ComponentProps<typeof TextInput>) {
  return <TextInput mode="outlined" autoCorrect={false} {...props}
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
          borderRadius: 24, backgroundColor: colors.surface }}>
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
  return <Chip compact style={{ alignSelf: 'flex-start', backgroundColor: colors[container] }}
    textStyle={{ color: colors[content] }}>{states[value] || value}</Chip>;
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
    style={{ minHeight: 48, backgroundColor: selected ? colors.secondaryContainer : undefined }}
    onPress={press} accessibilityRole={press ? 'button' : undefined} accessibilityState={selected === undefined ? undefined : { selected }}
    left={icon ? (props) => <List.Icon {...props} icon={icon} /> : undefined}
    right={right && !stacked ? () => <View style={{ justifyContent: 'center' }}>{right}</View> : press ? (props) => <List.Icon {...props} icon="chevron-right" /> : undefined} />
    <Divider /></>;
}

export function amount(value: string) {
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(value.trim())) return Number.NaN;
  return Math.round(Number(value.replace(',', '.')) * 100);
}
