import { configureFonts, MD3DarkTheme, MD3LightTheme } from 'react-native-paper';

export const shape = { control: 12, card: 18, feature: 24, hero: 28 };

const regular = { fontFamily: 'Manrope400', fontWeight: 'normal' as const };
const semibold = { fontFamily: 'Manrope600', fontWeight: 'normal' as const };
const bold = { fontFamily: 'Manrope700', fontWeight: 'normal' as const };
const display = { fontFamily: 'Manrope800', fontWeight: 'normal' as const };

export const typography = configureFonts({ config: {
  default: { ...regular, fontSize: 14, lineHeight: 22, letterSpacing: 0 },
  displayLarge: { ...display, fontSize: 54, lineHeight: 62, letterSpacing: -2 },
  displayMedium: { ...display, fontSize: 46, lineHeight: 53, letterSpacing: -1.6 },
  displaySmall: { ...display, fontSize: 37, lineHeight: 44, letterSpacing: -1.1 },
  headlineLarge: { ...bold, fontSize: 33, lineHeight: 40, letterSpacing: -0.8 },
  headlineMedium: { ...bold, fontSize: 29, lineHeight: 36, letterSpacing: -0.65 },
  headlineSmall: { ...bold, fontSize: 25, lineHeight: 32, letterSpacing: -0.5 },
  titleLarge: { ...bold, fontSize: 22, lineHeight: 29, letterSpacing: -0.35 },
  titleMedium: { ...bold, fontSize: 17, lineHeight: 24, letterSpacing: -0.1 },
  titleSmall: { ...semibold, fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  bodyLarge: { ...regular, fontSize: 16, lineHeight: 25, letterSpacing: 0 },
  bodyMedium: { ...regular, fontSize: 14, lineHeight: 22, letterSpacing: 0 },
  bodySmall: { ...regular, fontSize: 12, lineHeight: 18, letterSpacing: 0 },
  labelLarge: { ...semibold, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  labelMedium: { ...semibold, fontSize: 12, lineHeight: 18, letterSpacing: 0 },
  labelSmall: { ...semibold, fontSize: 11, lineHeight: 16, letterSpacing: 0.1 },
} });

export const light = {
  ...MD3LightTheme, roundness: 3,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#17694f', onPrimary: '#ffffff', primaryContainer: '#dfefe3', onPrimaryContainer: '#184831',
    secondary: '#46695e', onSecondary: '#ffffff', secondaryContainer: '#e8eee8', onSecondaryContainer: '#2c4f42',
    tertiary: '#355f82', onTertiary: '#ffffff', tertiaryContainer: '#e2edf5', onTertiaryContainer: '#254563',
    successContainer: '#e4f1d8', onSuccessContainer: '#285632',
    warningContainer: '#f9e8c5', onWarningContainer: '#735118',
    error: '#ad3136', onError: '#ffffff', errorContainer: '#fbe0df', onErrorContainer: '#7d2329',
    background: '#f5f6f2', surface: '#ffffff', onBackground: '#172a23', onSurface: '#172a23',
    surfaceVariant: '#edf0eb', onSurfaceVariant: '#53645b', outline: '#77877d', outlineVariant: '#dbe3db',
    inverseSurface: '#172f28', inverseOnSurface: '#f4f8f3', inversePrimary: '#a5e3b0',
    elevation: { level0: 'transparent', level1: '#f9faf7', level2: '#f2f5ef', level3: '#edf2ea', level4: '#e7eee4', level5: '#e0eade' },
  },
};
export const dark = {
  ...MD3DarkTheme, roundness: 3,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#a8dcb3', onPrimary: '#153c28', primaryContainer: '#254f38', onPrimaryContainer: '#d1eed6',
    secondary: '#b0c9b9', onSecondary: '#243f32', secondaryContainer: '#2b4438', onSecondaryContainer: '#d6e6d9',
    tertiary: '#b3d4ee', onTertiary: '#1b3c56', tertiaryContainer: '#263f54', onTertiaryContainer: '#d8e9f6',
    successContainer: '#284b32', onSuccessContainer: '#d1ebcd',
    warningContainer: '#594323', onWarningContainer: '#f6dfaa',
    error: '#ffb5b7', onError: '#650a16', errorContainer: '#683039', onErrorContainer: '#ffdbdc',
    background: '#101b17', surface: '#182720', onBackground: '#e5eee6', onSurface: '#e5eee6',
    surfaceVariant: '#283b32', onSurfaceVariant: '#b8c8bc', outline: '#84998a', outlineVariant: '#394b40',
    inverseSurface: '#dce9dc', inverseOnSurface: '#172f28', inversePrimary: '#17694f',
    elevation: { level0: 'transparent', level1: '#1d3025', level2: '#22372b', level3: '#283d30', level4: '#2c4135', level5: '#31483a' },
  },
};

export type ResourceTheme = typeof light;

export const toneRoles = {
  primary: ['primaryContainer', 'onPrimaryContainer'],
  secondary: ['secondaryContainer', 'onSecondaryContainer'],
  tertiary: ['tertiaryContainer', 'onTertiaryContainer'],
  success: ['successContainer', 'onSuccessContainer'],
  warning: ['warningContainer', 'onWarningContainer'],
  error: ['errorContainer', 'onErrorContainer'],
  neutral: ['surfaceVariant', 'onSurfaceVariant'],
} as const;
export type Tone = keyof typeof toneRoles;

export const stateTones: Partial<Record<string, Tone>> = {
  pending: 'warning', to_review: 'warning',
  confirmed: 'tertiary', in_progress: 'tertiary', returned: 'tertiary', open: 'tertiary',
  published: 'success', active: 'success', completed: 'success', accepted: 'success', matched: 'success', reviewed: 'success',
  suspended: 'error', removed: 'error', refused: 'error', cancelled: 'error',
};

export const brand = {
  header: '#132d25', onHeader: '#f2f7f0', headerMuted: '#c0d1c4',
  hero: '#183a2d', onHero: '#ffffff', heroAccent: '#d2ee85', heroMuted: '#dce8d7',
};
export const mad = (cents: number | string) => Number(cents) / 100 === 0 ? '0 MAD' :
  new Intl.NumberFormat('fr-MA', { maximumFractionDigits: 2 }).format(Number(cents) / 100) + ' MAD';
export const dateLabel = (date: string) => new Intl.DateTimeFormat('fr-MA', {
  dateStyle: 'medium', timeZone: 'UTC',
}).format(new Date(date.slice(0, 10) + 'T00:00:00Z'));
export const today = (delta = 0) => {
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Casablanca' }).format(new Date());
  return new Date(Date.parse(date) + delta * 86400000).toISOString().slice(0, 10);
};
export const states: Record<string, string> = {
  published: 'Publiée', archived: 'Archivée', suspended: 'Suspendue', removed: 'Retirée',
  pending: 'En attente', confirmed: 'Confirmée', in_progress: 'En cours', returned: 'Restituée',
  completed: 'Clôturée', refused: 'Refusée', cancelled: 'Annulée', open: 'Ouvert', closed: 'Fermé',
  matched: 'Offre retenue', accepted: 'Acceptée', new: 'Neuf', excellent: 'Très bon état', good: 'Bon état', fair: 'État correct',
  active: 'Actif', to_review: 'À traiter', reviewed: 'Traité',
};
export const categoryIcons: Record<string, string> = {
  'Informatique': 'laptop', 'Outillage': 'tools', 'Espaces professionnels': 'office-building-outline',
  'Véhicules': 'van-utility', 'BTP': 'excavator', 'Agriculture': 'tractor', 'Machines industrielles': 'cog-outline',
  'Énergie et air comprimé': 'lightning-bolt-outline', 'Bureautique': 'printer-outline',
  'Audiovisuel': 'camera-outline', 'Événementiel': 'party-popper', 'Logistique et manutention': 'forklift',
  'Nettoyage professionnel': 'broom', 'Restauration': 'silverware-fork-knife', 'Santé': 'medical-bag',
  'Levage et accès en hauteur': 'crane', 'Mesure et topographie': 'ruler-square',
  'Climatisation et ventilation': 'air-conditioner', 'Jardinage et espaces verts': 'leaf',
  'Sécurité et signalisation': 'traffic-cone', 'Télécommunications': 'radio-handheld',
  'Remorques et transport spécialisé': 'truck-trailer', 'Sports et fitness': 'dumbbell',
  'Laboratoire et contrôle': 'microscope', 'Sanitaires et hygiène': 'toilet',
};
