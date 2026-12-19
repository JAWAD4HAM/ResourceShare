import { MD3DarkTheme, MD3LightTheme } from 'react-native-paper';

export const light = {
  ...MD3LightTheme, roundness: 4,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#087c70', onPrimary: '#ffffff', primaryContainer: '#dff4ef', onPrimaryContainer: '#003831',
    secondary: '#325c68', onSecondary: '#ffffff', secondaryContainer: '#e0eef0', onSecondaryContainer: '#163c45',
    tertiary: '#245981', onTertiary: '#ffffff', tertiaryContainer: '#d2e9ff', onTertiaryContainer: '#063651',
    successContainer: '#d8f3cf', onSuccessContainer: '#173d19',
    warningContainer: '#ffe6b5', onWarningContainer: '#563500',
    error: '#ad2326', onError: '#ffffff', errorContainer: '#ffdad6', onErrorContainer: '#410002',
    background: '#f4f7f9', surface: '#ffffff', onBackground: '#14243a', onSurface: '#14243a',
    surfaceVariant: '#edf2f4', onSurfaceVariant: '#475768', outline: '#728193', outlineVariant: '#d4dde4',
    inverseSurface: '#1d3045', inverseOnSurface: '#f4f7fb', inversePrimary: '#8ae4d2',
    elevation: { level0: 'transparent', level1: '#f0f6f6', level2: '#eaf3f2', level3: '#e3efed', level4: '#e0eeeb', level5: '#dcece8' },
  },
};
export const dark = {
  ...MD3DarkTheme, roundness: 4,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#74deca', onPrimary: '#00382f', primaryContainer: '#005048', onPrimaryContainer: '#a7f4e4',
    secondary: '#ccbdff', onSecondary: '#2d2055', secondaryContainer: '#483969', onSecondaryContainer: '#efe4ff',
    tertiary: '#a7d6ff', onTertiary: '#063650', tertiaryContainer: '#173f62', onTertiaryContainer: '#d1e8ff',
    successContainer: '#214a2c', onSuccessContainer: '#caf0c7',
    warningContainer: '#5e3c00', onWarningContainer: '#ffe4ac',
    error: '#ffb4ab', onError: '#690005', errorContainer: '#752826', onErrorContainer: '#ffdbd7',
    background: '#0c1623', surface: '#122032', onBackground: '#e1eaf5', onSurface: '#e1eaf5',
    surfaceVariant: '#233449', onSurfaceVariant: '#bfcddd', outline: '#8d9cad', outlineVariant: '#35475a',
    inverseSurface: '#dbe7f4', inverseOnSurface: '#14243a', inversePrimary: '#075e55',
    elevation: { level0: 'transparent', level1: '#182739', level2: '#1c2c40', level3: '#20314a', level4: '#24364e', level5: '#283a53' },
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

export const brand = { hero: '#103c40', onHero: '#ffffff', heroAccent: '#91ecd1', heroMuted: '#d5efea' };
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
};
