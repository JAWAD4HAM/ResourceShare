import { MD3DarkTheme, MD3LightTheme } from 'react-native-paper';

export const light = {
  ...MD3LightTheme, roundness: 4,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#075e55', onPrimary: '#ffffff', primaryContainer: '#c3f1e8', onPrimaryContainer: '#103a34',
    secondary: '#45615b', onSecondary: '#ffffff', secondaryContainer: '#daeee8', onSecondaryContainer: '#153e35',
    tertiary: '#1d3c61', onTertiary: '#ffffff', tertiaryContainer: '#dae8ff', onTertiaryContainer: '#112b47',
    background: '#f5f7fa', surface: '#ffffff', onBackground: '#14243a', onSurface: '#14243a',
    surfaceVariant: '#e9eff0', onSurfaceVariant: '#475768', outline: '#728193', outlineVariant: '#d4dde4',
    elevation: { level0: 'transparent', level1: '#f5f8f8', level2: '#eff5f3', level3: '#ebf3f1', level4: '#e8f1ef', level5: '#e5efed' },
  },
};
export const dark = {
  ...MD3DarkTheme, roundness: 4,
  colors: {
    ...MD3DarkTheme.colors,
    primary: '#8cddce', onPrimary: '#053830', primaryContainer: '#164b43', onPrimaryContainer: '#aff1e3',
    secondary: '#accaC1', onSecondary: '#17362f', secondaryContainer: '#284740', onSecondaryContainer: '#d0ece4',
    tertiary: '#b7d1f8', onTertiary: '#173253', tertiaryContainer: '#233c58', onTertiaryContainer: '#d9e9ff',
    background: '#0c1623', surface: '#122032', onBackground: '#e1eaf5', onSurface: '#e1eaf5',
    surfaceVariant: '#233449', onSurfaceVariant: '#bfcddd', outline: '#8d9cad', outlineVariant: '#35475a',
    elevation: { level0: 'transparent', level1: '#182739', level2: '#1c2c40', level3: '#20314a', level4: '#24364e', level5: '#283a53' },
  },
};

export const brand = { hero: '#142d48', onHero: '#ffffff', heroAccent: '#8ae4d2', heroMuted: '#d6e2ed' };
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
};
export const categoryIcons: Record<string, string> = {
  'Informatique': 'laptop', 'Outillage': 'tools', 'Espaces professionnels': 'office-building-outline',
  'Véhicules': 'van-utility', 'BTP': 'excavator', 'Agriculture': 'tractor', 'Machines industrielles': 'cog-outline',
};
