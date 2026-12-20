import { useEffect, useState } from 'react';
import { BackHandler, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Appbar, Drawer, Searchbar, Switch, Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAction, useApp, useLoad } from './app-state';
import { dateLabel, mad, states } from './theme';
import { BrandMark, Button, ConnectionNotice, Entry, ErrorLine, Field, Metrics, Page, Panel, Pending, Photo, Section, State, Status,
  Title, WorkspaceHeader, layout, ui } from './ui';
import type { Category, Resource } from './types';

const sections = {
  overview: 'Vue d’ensemble', accounts: 'Comptes', companies: 'Entreprises',
  categories: 'Catégories', resources: 'Annonces', reports: 'Signalements', audit: 'Journal de modération',
};
type Area = keyof typeof sections;
const icons: Record<Area, string> = {
  overview: 'view-dashboard-outline', accounts: 'account-group-outline', companies: 'domain',
  categories: 'shape-outline', resources: 'package-variant-closed', reports: 'flag-outline', audit: 'clipboard-text-clock-outline',
};
type Account = { id: number; name: string; email: string; company: string; suspended: number };
type Business = { id: number; name: string; sector: string; city: string; contact: string; description: string; logo: string | null; suspended: number };
type Report = { id: number; company: string; resource: string; resource_id: number; owner_id: number; reason: string; status: 'open' | 'closed'; created_at: string };
type Audit = { id: number; admin: string; target: string; target_id: number; action: string; reason: string; created_at: string };

const targets: Record<string, string> = { account: 'Compte', resource: 'Annonce', report: 'Signalement', category: 'Catégorie' };
const actions: Record<string, string> = { suspend: 'Suspension', reactivate: 'Réactivation', close: 'Clôture',
  create: 'Création', update: 'Modification', published: 'Rétablissement', suspended: 'Suspension', removed: 'Retrait' };

export function Administration() {
  const [area, setArea] = useState<Area>('overview');
  const [focus, setFocus] = useState<number>();
  const [menu, setMenu] = useState(false);
  const { logout, online, confirm } = useApp();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= layout.expanded;
  const action = useAction();
  useEffect(() => {
    if (wide) setMenu(false);
    if (Platform.OS !== 'android' || wide || focus === undefined) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { setFocus(undefined); return true; });
    return () => back.remove();
  }, [wide, focus]);
  function navigate(destination: Area, id?: number) {
    setArea(destination);
    setFocus(id);
    setMenu(false);
  }
  const navigation = (Object.keys(sections) as Area[]).map((destination) =>
    wide ? <Button key={destination} icon={icons[destination]} mode={area === destination ? 'contained-tonal' : 'text'}
      accessibilityLabel={sections[destination]} onPress={() => navigate(destination)}>{destination === 'audit' ? 'Journal' : sections[destination]}</Button> :
    <Drawer.Item key={destination} label={wide && destination === 'audit' ? 'Journal' : sections[destination]}
      accessibilityLabel={sections[destination]} icon={icons[destination]} active={area === destination}
      onPress={() => navigate(destination)} />);
  return <>
    <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.outlineVariant }}>
      <Appbar.Header statusBarHeight={0} style={{ backgroundColor: colors.surface, width: '100%', maxWidth: 1320, alignSelf: 'center',
        paddingHorizontal: wide ? 36 : 16, height: 68 }}>
      {!wide && (focus === undefined ? <Appbar.Action color={colors.onSurface} icon="menu" style={ui.iconTarget} accessibilityLabel="Ouvrir le menu d’administration"
        onPress={() => setMenu(true)} /> : <Appbar.BackAction color={colors.onSurface} style={ui.iconTarget} accessibilityLabel="Retour à la liste"
        onPress={() => setFocus(undefined)} />)}
      <BrandMark />
      <Appbar.Content title={<Text variant="titleLarge" numberOfLines={1} style={{ color: colors.onSurface }}>Administration</Text>} />
      <Appbar.Action color={colors.onSurface} icon="logout" style={ui.iconTarget} accessibilityLabel="Se déconnecter" disabled={!online || action.busy}
        onPress={() => confirm('Se déconnecter ?', 'Vous quitterez l’espace d’administration.',
          () => void action.run(logout), 'Me déconnecter')} />
      </Appbar.Header>
    </View>
    {wide && <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.outlineVariant }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Navigation d’administration"
        style={{ flexGrow: 0, width: '100%', maxWidth: 1320, alignSelf: 'center' }}
        contentContainerStyle={{ paddingHorizontal: 36, paddingVertical: 7, gap: 4 }}>
        {navigation}
      </ScrollView>
    </View>}
    <ConnectionNotice />
    <View style={{ flex: 1, minWidth: 0 }}>
      <Page key={area}>
        <AdminContent area={area} focus={focus} navigate={navigate} wide={wide} />
      </Page>
    </View>
    <Modal transparent visible={menu && !wide} onRequestClose={() => setMenu(false)}>
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.backdrop }}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => setMenu(false)} />
        <SafeAreaView accessibilityViewIsModal style={{ width: '88%', maxWidth: 320, backgroundColor: colors.surface,
          borderTopRightRadius: 24, borderBottomRightRadius: 24 }}>
          <View style={[ui.spread, { paddingStart: 20, paddingEnd: 8 }]}>
            <Text variant="titleMedium" accessibilityRole="header">Administration</Text>
            <Appbar.Action icon="close" style={ui.iconTarget} accessibilityLabel="Fermer le menu" onPress={() => setMenu(false)} />
          </View>
          <ScrollView accessibilityLabel="Navigation d’administration">{navigation}</ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  </>;
}

function AdminContent({ area, focus, navigate, wide }: {
  area: Area; focus?: number; navigate: (area: Area, id?: number) => void; wide: boolean;
}) {
  const { call, online } = useApp();
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const list = useLoad(() => call<unknown>('/admin/' + area), [area]);
  if (area === 'overview') {
    const stats = list.data as Record<string, number> | undefined;
    return <>
      <WorkspaceHeader title="Vue d’ensemble" icon="shield-check-outline" tone="tertiary">
        <View style={ui.row}>
          <Button mode="contained" icon="flag-outline" onPress={() => navigate('reports')}>Voir les signalements</Button>
          <Button mode="contained-tonal" icon={icons.audit} onPress={() => navigate('audit')}>Journal de modération</Button>
        </View>
      </WorkspaceHeader>
      <Section title="Indicateurs de la plateforme">
        <Pending loading={list.loading} error={list.error} refresh={list.reload}>
          {stats && <Metrics values={[
            ['Signalements ouverts', stats.reports, icons.reports, 'warning'],
            ['Annonces publiées', stats.listings, icons.resources, 'success'],
            ['Réservations', stats.rentals, 'calendar-check-outline', 'tertiary'],
            ['Comptes entreprise', stats.accounts, icons.accounts, 'primary'],
            ['Comptes suspendus', stats.suspended, 'account-cancel-outline', 'error'],
            ['Entreprises', stats.companies, icons.companies, 'secondary'],
          ]} />}
        </Pending>
      </Section>
    </>;
  }
  const records = list.data as { id: number }[] | undefined;
  const directory = area !== 'categories' && area !== 'audit';
  const focused = directory ? records?.filter((item) => item.id === focus) : records;
  const summaries = directory ? records?.map((item) => summary(area, item)).filter((item) =>
    (item.title + ' ' + item.description).toLocaleLowerCase('fr').includes(query.trim().toLocaleLowerCase('fr'))) : undefined;
  const showList = directory && (wide || focus === undefined);
  const showDetail = !directory || focus !== undefined;
  return <>
    <Title>{sections[area]}</Title>
    {area === 'categories' && <CategoryForm />}
    <Pending loading={list.loading} error={list.error} refresh={list.reload} empty="Aucun élément dans cette liste">
      {records && <View style={[ui.section, wide && directory && { flexDirection: 'row', alignItems: 'flex-start' }]}>
        {showList && <View style={[ui.stack, wide && { width: '42%', maxWidth: 380 }]}>
          <Searchbar value={query} onChangeText={setQuery} placeholder="Rechercher" accessibilityLabel={'Rechercher dans ' + sections[area]}
            clearAccessibilityLabel="Effacer la recherche" />
          {summaries?.length ? <View style={{ backgroundColor: colors.surface, borderRadius: 16, overflow: 'hidden' }}>
            {summaries.map((item) => <Entry key={item.id} title={item.title} description={item.description}
              selected={focus === item.id} right={item.status && <Status value={item.status} />}
              press={() => navigate(area, item.id)} />)}
          </View> : <State icon="magnify" title={query.trim() ? 'Aucun résultat' : 'Aucun élément'} />}
        </View>}
        {showDetail ? <View style={[ui.stack, wide && directory && { flex: 1, minWidth: 0 }]}>
          {!focused?.length && <State icon="tray" title={directory ? 'Élément introuvable' : 'Aucun élément'} />}
          {area === 'accounts' && (focused as Account[]).map((item) => <Panel key={item.id}>
            <View style={ui.spread}><Text variant="titleMedium">{item.name} · {item.company}</Text><Text>{item.suspended ? 'Suspendu' : 'Actif'}</Text></View>
            <Text selectable>{item.email}</Text>
            <Moderate destructive={!item.suspended} label={item.suspended ? 'Réactiver le compte' : 'Suspendre le compte'}
              path={'/admin/accounts/' + item.id} data={{ suspended: !item.suspended }} />
          </Panel>)}
          {area === 'companies' && (focused as Business[]).map((item) => <Panel key={item.id}>
            <Text variant="titleMedium">{item.name}</Text>
            <Text>{[item.sector, item.city, item.suspended ? 'Suspendue' : 'Active'].filter(Boolean).join(' · ')}</Text>
            {item.contact && <Text selectable>{item.contact}</Text>}
            {item.description && <Text>{item.description}</Text>}
            <Button onPress={() => navigate('accounts', item.id)}>Voir le compte</Button>
          </Panel>)}
          {area === 'resources' && (focused as Resource[]).map((item) => <Panel key={item.id}>
            {item.photos[0] && <View style={{ width: '100%', maxWidth: 340, overflow: 'hidden', borderRadius: 12 }}><Photo path={item.photos[0]} /></View>}
            <View style={ui.spread}><Text variant="titleMedium">{item.title}</Text><Status value={item.status} /></View>
            <Text>{item.company} · {item.category} · {item.city} · {mad(item.daily_price)} / jour</Text>
            <Text>{item.description}</Text>
            {item.status !== 'removed' && <>
              {item.status !== 'archived' && <Moderate destructive={item.status !== 'suspended'} label={item.status === 'suspended' ? 'Rétablir l’annonce' : 'Suspendre l’annonce'}
                path={'/admin/resources/' + item.id} data={{ status: item.status === 'suspended' ? 'published' : 'suspended' }} />}
              <Moderate destructive label="Retirer l’annonce" path={'/admin/resources/' + item.id} data={{ status: 'removed' }} />
            </>}
          </Panel>)}
          {area === 'reports' && (focused as Report[]).map((item) => <Panel key={item.id}>
            <View style={ui.spread}><Text variant="titleMedium">{item.resource}</Text><Text>{item.status === 'open' ? 'À traiter' : 'Traité'}</Text></View>
            <Text>{item.company} · {dateLabel(item.created_at)}</Text><Text>{item.reason}</Text>
            <View style={ui.row}>
              <Button onPress={() => navigate('resources', item.resource_id)}>Examiner l’annonce</Button>
              <Button onPress={() => navigate('accounts', item.owner_id)}>Voir le compte concerné</Button>
            </View>
            {item.status === 'open' && <Moderate label="Clôturer le signalement" path={'/admin/reports/' + item.id} data={{}} />}
          </Panel>)}
          {area === 'categories' && (focused as Category[]).map((item) => <CategoryForm item={item} key={item.id + item.name + item.active} />)}
          {area === 'audit' && (focused as Audit[]).map((item) => <Panel key={item.id}>
            <Text variant="titleMedium">{actions[item.action] || states[item.action]} · {targets[item.target]} n° {item.target_id}</Text>
            <Text>{item.admin} · {dateLabel(item.created_at)}</Text><Text>{item.reason}</Text>
          </Panel>)}
        </View> : wide && <View style={{ flex: 1 }}><State icon={icons[area]} title="Sélectionnez un élément"
          detail="Les détails et les actions disponibles apparaîtront ici." /></View>}
      </View>}
    </Pending>
    {!online && <Text variant="bodySmall">Les opérations de modération nécessitent une connexion.</Text>}
  </>;
}

function summary(area: Area, record: { id: number }): { id: number; title: string; description: string; status?: string } {
  if (area === 'accounts') {
    const { id, name, company, email, suspended } = record as Account;
    return { id, title: name, description: company + ' · ' + email, status: suspended ? 'suspended' : 'active' };
  }
  if (area === 'companies') {
    const { id, name, sector, city, suspended } = record as Business;
    return { id, title: name, description: [sector, city].filter(Boolean).join(' · '), status: suspended ? 'suspended' : 'active' };
  }
  if (area === 'resources') {
    const { id, title, company, city, status } = record as Resource;
    return { id, title, description: company + ' · ' + city, status };
  }
  const { id, resource, company, status } = record as Report;
  return { id, title: resource, description: company, status: status === 'open' ? 'to_review' : 'reviewed' };
}

function Moderate({ path, data, label, destructive }: { path: string; data: Record<string, unknown>; label: string; destructive?: boolean }) {
  const { call, online, refresh, feedback, confirm } = useApp();
  const { colors } = useTheme();
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState('');
  const action = useAction();
  if (!editing) return <Button mode="outlined" style={{ alignSelf: 'flex-start' }} textColor={destructive ? colors.error : undefined}
    disabled={!online} onPress={() => setEditing(true)}>{label}</Button>;
  return <View style={ui.stack}>
    <Field label="Motif de la décision" value={reason} onChangeText={setReason} maxLength={1000} multiline />
    <ErrorLine error={action.error} />
    <View style={ui.row}>
      <Button onPress={() => setEditing(false)}>Annuler</Button>
      <Button mode="contained" buttonColor={destructive ? colors.error : undefined} textColor={destructive ? colors.onError : undefined}
        disabled={!online || action.busy || reason.trim().length < 5} onPress={() =>
        confirm(label + ' ?', 'L’action et son motif seront inscrits au journal de modération.', () => void action.run(async () => {
          await call(path, { method: 'PATCH', data: { ...data, reason } });
          setEditing(false); setReason('');
          feedback('Décision enregistrée.');
          refresh();
        }), 'Confirmer')}>{label}</Button>
    </View>
  </View>;
}

function CategoryForm({ item }: { item?: Category }) {
  const { call, online, feedback, refresh } = useApp();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item?.name || '');
  const [active, setActive] = useState(item ? Boolean(item.active) : true);
  const [reason, setReason] = useState('');
  const action = useAction();
  if (!editing) return item ? <Panel><View style={ui.spread}><Text>{item.name} · {item.active ? 'Active' : 'Désactivée'}</Text>
    <Button disabled={!online} onPress={() => setEditing(true)}>Modifier</Button></View></Panel> :
    <Button mode="contained" disabled={!online} icon="plus" onPress={() => setEditing(true)}>Nouvelle catégorie</Button>;
  return <Panel>
    <Field label="Nom de la catégorie" maxLength={80} value={name} onChangeText={setName} />
    <View style={ui.spread}><Text>Catégorie active</Text><Switch value={active} onValueChange={setActive} accessibilityLabel="Catégorie active" /></View>
    <Field label="Motif de la décision" maxLength={1000} value={reason} onChangeText={setReason} />
    <ErrorLine error={action.error} />
    <View style={ui.row}>
      <Button onPress={() => setEditing(false)}>Annuler</Button>
      <Button mode="contained" disabled={!online || action.busy || name.trim().length < 2 || reason.trim().length < 5}
        onPress={() => void action.run(async () => {
          await call(item ? '/admin/categories/' + item.id : '/admin/categories', { method: item ? 'PUT' : 'POST', data: { name, active, reason } });
          setEditing(false); setReason('');
          if (!item) setName('');
          feedback('Catégorie enregistrée.');
          refresh();
        })}>Enregistrer la catégorie</Button>
    </View>
  </Panel>;
}
