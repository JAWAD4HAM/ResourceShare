import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, AppState as Lifecycle, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, View,
  useColorScheme, useWindowDimensions } from 'react-native';
import { ActivityIndicator, Appbar, Dialog, Icon, PaperProvider, Portal, Snackbar, Text, useTheme } from 'react-native-paper';
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import NetInfo from '@react-native-community/netinfo';
import { api, ApiError, mediaUri, readToken, writeToken, type Request } from './api';
import { AppContext, type Preference, useApp } from './app-state';
import { cachedResources, readCache, rememberSearch, syncCachedResources, writeCache } from './local';
import { dark, light, shape, typography } from './theme';
import { Activity, CompanyWorkspace, NeedDetails, Notifications, OfferDetails, ReservationDetails } from './activity';
import { Finance, Maintenance } from './operations';
import { Conversation, Messages } from './rental-tools';
import { Administration } from './admin';
import { Catalog, CompanyDetails, Favorites, Home, Recent, ResourceDetails } from './catalog';
import { EditProfile, MyResources, NeedForm, PasswordForm, Profile, Publication, ResourceForm, SignIn } from './forms';
import { BrandMark, Button, ConnectionNotice, ui } from './ui';
import type { Category, Filters, Resource, Route, Tab, User } from './types';

const destinations: { name: Tab; label: string; icon: string; focused: string }[] = [
  { name: 'home', label: 'Accueil', icon: 'home-outline', focused: 'home' },
  { name: 'catalog', label: 'Explorer', icon: 'compass-outline', focused: 'compass' },
  { name: 'publish', label: 'Publier', icon: 'plus-box-outline', focused: 'plus-box' },
  { name: 'activity', label: 'Activité', icon: 'clipboard-text-outline', focused: 'clipboard-text' },
  { name: 'profile', label: 'Profil', icon: 'account-circle-outline', focused: 'account-circle' },
];
const root: Route = { screen: 'tab', name: 'home' };
const subtitles = {
  auth: 'Connexion', resource: 'Annonce', company: 'Entreprise', reservation: 'Réservation', need: 'Besoin',
  offer: 'Offre', resourceForm: 'Ressource', needForm: 'Besoin', favorites: 'Favoris', recent: 'Historique',
  finances: 'Finances', maintenance: 'Maintenance', notifications: 'Notifications', messages: 'Messagerie', conversation: 'Conversation', myResources: 'Mes annonces', profileEdit: 'Mon compte', password: 'Mot de passe',
};

export default function App() {
  const system = useColorScheme();
  const [fontsLoaded, fontError] = useFonts({
    Manrope400: require('../assets/fonts/Manrope-400.ttf'),
    Manrope600: require('../assets/fonts/Manrope-600.ttf'),
    Manrope700: require('../assets/fonts/Manrope-700.ttf'),
    Manrope800: require('../assets/fonts/Manrope-800.ttf'),
  });
  const [preference, prefer] = useState<Preference>('light');
  const [reduceMotion, setReduceMotion] = useState(false);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [stack, setStack] = useState<Route[]>([root]);
  const [filters, setFilters] = useState<Filters>({});
  const [catalogKey, setCatalogKey] = useState(0);
  const [sync, setSync] = useState(0);
  const [message, feedback] = useState('');
  const [dialog, setDialog] = useState<{ title: string; description: string; accept: () => void; label: string }>();
  const tokenRef = useRef('');
  const refresh = () => setSync((n) => n + 1);

  const clearSession = useCallback(async () => {
    tokenRef.current = '';
    setToken('');
    setUser(null);
    await writeToken(null).catch(() => {});
  }, []);
  const open = (route: Route, replace = false) => setStack((previous) => [...(replace ? previous.slice(0, -1) : previous), route]);
  const back = () => setStack((previous) => previous.length > 1 ? previous.slice(0, -1) : previous);
  const go = (name: Tab) => setStack([{ screen: 'tab', name }]);
  const explore = (filters: Filters) => {
    setFilters(filters);
    setCatalogKey((n) => n + 1);
    void rememberSearch(filters.q || '').catch(() => {});
    go('catalog');
  };
  const call = useCallback(async <T,>(path: string, request?: Request): Promise<T> => {
    const tokenAtRequest = tokenRef.current;
    try {
      if (request?.method && !online) throw new ApiError('Cette action nécessite une connexion Internet.', 503);
      const protectedPath = !path.startsWith('/public/') && !['/auth/login', '/auth/register'].includes(path);
      return await api<T>(path, request, protectedPath ? tokenAtRequest : undefined);
    } catch (error) {
      if (error instanceof ApiError && error.status === 0) setOnline(false);
      if (error instanceof ApiError && error.status === 401 && tokenAtRequest && tokenRef.current === tokenAtRequest &&
        !['/auth/login', '/auth/register'].includes(path)) {
        await clearSession();
        setStack([root]);
      }
      throw error;
    }
  }, [online, clearSession]);

  const checkConnection = useCallback(async () => {
    try { await api('/public/health'); setOnline(true); }
    catch { setOnline(false); }
  }, []);
  useEffect(() => {
    const stop = NetInfo.addEventListener((state) => {
      if (state.isConnected === false) setOnline(false);
      else void checkConnection();
    });
    const app = Lifecycle.addEventListener('change', (state) => {
      if (state === 'active') void checkConnection();
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    void readCache<Preference>('appearance-v2').then((value) => { if (value) prefer(value); }).catch(() => {});
    void readToken().then(async (record) => {
      if (!record) return;
      tokenRef.current = record.token;
      setToken(record.token);
      setUser(record.user);
    }).catch(() => {}).finally(() => setLoading(false));
    return () => { stop(); app.remove(); motion.remove(); };
  }, [checkConnection]);
  useEffect(() => {
    if (online) return;
    const timer = setInterval(() => void checkConnection(), 15_000);
    return () => clearInterval(timer);
  }, [online, checkConnection]);
  useEffect(() => {
    let active = true;
    if (online) void api<Category[]>('/public/categories').then((data) => {
      if (active) setCategories(data);
      return writeCache('categories', data);
    }).catch(() => {});
    else void readCache<Category[]>('categories').then((data) => { if (active && data) setCategories(data); }).catch(() => {});
    return () => { active = false; };
  }, [online, sync]);
  useEffect(() => {
    if (!online) return;
    void syncCachedResources((ids) => api<Resource[]>('/public/resources/cache?ids=' + ids.join(',')), mediaUri).catch(() => {});
  }, [online]);
  useEffect(() => {
    if (!online || !token) return;
    let active = true;
    void call<User>('/auth/me').then((current) => {
      if (active) setUser(current);
      if (current.role === 'company') void call<Resource[]>('/resources/favorites').then((items) => Promise.all([
        writeCache('favorites:' + current.id, items), cachedResources(items, mediaUri),
      ])).catch(() => {});
    }, (error: ApiError) => {
      if (active && error.status) feedback(error.message);
    });
    return () => { active = false; };
  }, [online, token, call]);

  const route = stack[stack.length - 1];
  useEffect(() => {
    if (Platform.OS !== 'web' && route.screen !== 'tab') AccessibilityInfo.announceForAccessibility(subtitles[route.screen]);
  }, [route]);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const handler = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length <= 1) return false;
      back();
      return true;
    });
    return () => handler.remove();
  }, [stack.length]);

  const theme = (preference === 'system' ? system === 'dark' : preference === 'dark') ? dark : light;
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}>
    <PaperProvider theme={{ ...theme, fonts: fontsLoaded ? typography : theme.fonts, animation: { scale: reduceMotion ? 0 : 1 } }}>
      <AppContext.Provider value={{
        user, online, categories, preference, sync, refresh, call, open, back, go, explore, feedback, setUser, checkConnection,
        confirm: (title, description, accept, label = 'Confirmer') => setDialog({ title, description, accept, label }),
        requireCompany: (next) => {
          if (!user) open({ screen: 'auth', next });
          else if (user.role === 'company') open(next);
        },
        authenticate: async (value, account, next) => {
          await writeToken({ token: value, user: account });
          tokenRef.current = value;
          setToken(value);
          setUser(account);
          feedback('Vous êtes connecté.');
          setStack((previous) => {
            if (account.role === 'admin') return [root];
            if (next?.screen === 'tab') return [next];
            if (!next) return [root];
            const before = previous.slice(0, -1);
            const prior = before[before.length - 1];
            if (next.screen === 'resource' && prior?.screen === 'resource' && next.id === prior.id) return [...before.slice(0, -1), next];
            return [...before, next];
          });
        },
        logout: async () => {
          await call('/auth/logout', { method: 'POST' });
          await clearSession();
          setStack([root]);
          feedback('Session fermée.');
        },
        setPreference: (value) => {
          prefer(value);
          void writeCache('appearance-v2', value).catch(() => feedback('Préférence non enregistrée sur cet appareil.'));
        },
      }}>
        <StatusBar barStyle={theme.dark ? "light-content" : "dark-content"} />
        <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: theme.colors.surface }}>
          <SafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: theme.colors.background }}>
          {(loading || (!fontsLoaded && !fontError)) ? <ActivityIndicator style={{ margin: 'auto' }} accessibilityLabel="Chargement de ResourceShare" /> :
            <Shell stack={stack} filters={filters} catalogKey={catalogKey}
              feedbackBar={<Snackbar visible={Boolean(message)} duration={3800} onDismiss={() => feedback('')}
                wrapperStyle={{ width: '100%', maxWidth: 560, alignSelf: 'center' }}
                action={{ label: 'Fermer', onPress: () => feedback('') }}>{message}</Snackbar>} />}
          </SafeAreaView>
        </SafeAreaView>
        <Portal>
          <Dialog visible={Boolean(dialog)} onDismiss={() => setDialog(undefined)}>
            <Dialog.Title>{dialog?.title}</Dialog.Title>
            <Dialog.Content><Text variant="bodyMedium">{dialog?.description}</Text></Dialog.Content>
            <Dialog.Actions>
              <Button onPress={() => setDialog(undefined)}>Annuler</Button>
              <Button onPress={() => { setDialog(undefined); dialog?.accept(); }}>{dialog?.label}</Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      </AppContext.Provider>
    </PaperProvider>
  </SafeAreaProvider>;
}

function Shell({ stack, filters, catalogKey, feedbackBar }: {
  stack: Route[]; filters: Filters; catalogKey: number; feedbackBar: ReactNode;
}) {
  const route = stack[stack.length - 1];
  const backable = stack.length > 1;
  const { user, back, open } = useApp();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const gutter = width >= 1024 ? 36 : width >= 600 ? 24 : 16;
  const active = stack[0].screen === 'tab' ? stack[0].name : undefined;
  if (user?.role === 'admin') return <View style={{ flex: 1 }}><Administration />{feedbackBar}</View>;
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.outlineVariant }}>
      <Appbar.Header statusBarHeight={0} style={{ backgroundColor: colors.surface, width: '100%', maxWidth: 1320,
        alignSelf: 'center', paddingHorizontal: gutter, height: 68 }}>
      {backable && <Appbar.BackAction color={colors.onSurface} style={ui.iconTarget} onPress={back} accessibilityLabel="Retour" />}
      <BrandMark />
      <Appbar.Content title={<Text variant="titleLarge" numberOfLines={1} style={{ color: colors.onSurface, letterSpacing: -0.5 }}>
        {backable && route.screen !== 'tab' ? subtitles[route.screen] : 'ResourceShare'}
      </Text>} />
      {user ? <>
        <Appbar.Action color={colors.onSurface} style={ui.iconTarget} icon="heart-outline" accessibilityLabel="Favoris" onPress={() => open({ screen: 'favorites' })} />
        <Appbar.Action color={colors.onSurface} style={ui.iconTarget} icon="bell-outline" accessibilityLabel="Notifications" onPress={() => open({ screen: 'notifications' })} />
      </> : !backable && <Button mode="contained" icon="login" onPress={() => open({ screen: 'auth' })}>Connexion</Button>}
      </Appbar.Header>
    </View>
    <Navigation active={active} />
    <ConnectionNotice />
    <View style={{ flex: 1, minWidth: 0 }}>
      {stack.map((entry, index) => {
        const foreground = index === stack.length - 1;
        return <View key={index} style={{ flex: 1, display: foreground ? 'flex' : 'none' }}
          accessibilityElementsHidden={!foreground} importantForAccessibility={foreground ? 'auto' : 'no-hide-descendants'}>
          <Screen route={entry} filters={filters} catalogKey={catalogKey} />
        </View>;
      })}
      {feedbackBar}
    </View>
  </KeyboardAvoidingView>;
}

function Navigation({ active }: { active?: Tab }) {
  const { go, user } = useApp();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 640;
  const [focused, setFocused] = useState<Tab>();
  return <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.outlineVariant }}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist"
      style={{ width: '100%', maxWidth: 1320, alignSelf: 'center' }}
      accessibilityLabel="Navigation principale" contentContainerStyle={[styles.bar,
        { paddingHorizontal: compact ? 6 : width >= 1024 ? 36 : 24 }, compact && { gap: 4 }]}>
      {destinations.map((destination) => {
        const item = destination.name === 'home' && user
          ? { ...destination, label: compact ? 'Espace pro' : 'Espace entreprise', icon: 'view-dashboard-outline', focused: 'view-dashboard' }
          : destination;
        const selected = item.name === active;
        return <Pressable key={item.name} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected }}
          onPress={() => go(item.name)} onFocus={() => setFocused(item.name)} onBlur={() => setFocused(undefined)}
          style={({ pressed }) => [styles.destination, compact && { flexDirection: 'column', paddingHorizontal: 10, gap: 4, minWidth: 60 },
            { backgroundColor: selected ? colors.primaryContainer : pressed ? colors.surfaceVariant : colors.surface,
              borderColor: focused === item.name ? colors.primary : 'transparent',
              borderBottomColor: selected || focused === item.name ? colors.primary : 'transparent' }]}>
          <Icon source={selected ? item.focused : item.icon} size={21} color={selected ? colors.primary : colors.onSurfaceVariant} />
          <Text variant={compact ? 'labelMedium' : 'labelLarge'} style={{ color: selected ? colors.onPrimaryContainer : colors.onSurfaceVariant }}>{item.label}</Text>
        </Pressable>;
      })}
    </ScrollView>
  </View>;
}

function Screen({ route, filters, catalogKey }: { route: Route; filters: Filters; catalogKey: number }) {
  const { user } = useApp();
  switch (route.screen) {
    case 'tab':
      switch (route.name) {
        case 'home': return user?.role === 'company' ? <CompanyWorkspace /> : <Home />;
        case 'catalog': return <Catalog key={catalogKey} initial={filters} />;
        case 'publish': return <Publication />;
        case 'activity': return <Activity />;
        case 'profile': return <Profile />;
      }
    case 'auth': return <SignIn register={route.register} next={route.next} />;
    case 'resource': return <ResourceDetails key={route.id} id={route.id} initial={route.initial} />;
    case 'company': return <CompanyDetails key={route.id} id={route.id} />;
    case 'resourceForm': return <ResourceForm item={route.item} />;
    case 'needForm': return <NeedForm item={route.item} />;
    case 'myResources': return <MyResources />;
    case 'finances': return <Finance />;
    case 'maintenance': return <Maintenance key={route.id} id={route.id} />;
    case 'profileEdit': return <EditProfile />;
    case 'password': return <PasswordForm />;
    case 'recent': return <Recent />;
    case 'favorites': return <Favorites />;
    case 'reservation': return <ReservationDetails key={route.id} id={route.id} />;
    case 'need': return <NeedDetails key={route.id} id={route.id} />;
    case 'offer': return <OfferDetails key={route.id} id={route.id} />;
    case 'notifications': return <Notifications />;
    case 'messages': return <Messages />;
    case 'conversation': return <Conversation key={route.id} id={route.id} />;
  }
}

const styles = StyleSheet.create({
  bar: { alignItems: 'center', paddingHorizontal: 20, paddingVertical: 7, gap: 8 },
  destination: { flexDirection: 'row', minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 10,
    paddingHorizontal: 16, paddingVertical: 9, borderRadius: shape.control, borderWidth: 2 },
});
