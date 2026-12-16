import { useState } from 'react';
import { View } from 'react-native';
import { Switch, Text } from 'react-native-paper';
import { useAction, useApp, useLoad } from './app-state';
import { Metrics } from './activity';
import { dateLabel, mad, states } from './theme';
import { Button, ErrorLine, Field, Page, Panel, Pending, Photo, Select, Status, Title, ui } from './ui';
import type { Category, Resource } from './types';

const sections = {
  overview: 'Vue d’ensemble', accounts: 'Comptes', companies: 'Entreprises',
  categories: 'Catégories', resources: 'Annonces', reports: 'Signalements', audit: 'Journal de modération',
};
type Area = keyof typeof sections;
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
  const { logout, online, confirm } = useApp();
  const action = useAction();
  return <Page>
    <View style={ui.spread}>
      <Title>Administration</Title>
      <Button icon="logout" disabled={!online || action.busy} onPress={() => confirm('Se déconnecter ?', 'Vous quitterez l’espace d’administration.',
        () => void action.run(logout), 'Me déconnecter')}>Se déconnecter</Button>
    </View>
    <Select label="Espace" value={area} options={Object.entries(sections).map(([value, label]) => ({ value: value as Area, label }))}
      set={(value) => { setArea(value); setFocus(undefined); }} />
    <AdminContent key={area} area={area} focus={focus} navigate={(destination, id) => { setArea(destination); setFocus(id); }} />
  </Page>;
}

function AdminContent({ area, focus, navigate }: { area: Area; focus?: number; navigate: (area: Area, id: number) => void }) {
  const { call, online } = useApp();
  const list = useLoad(() => call<unknown>('/admin/' + area), [area]);
  if (area === 'overview') {
    const stats = list.data as Record<string, number> | undefined;
    return <Pending loading={list.loading} error={list.error} refresh={list.reload}>
      {stats && <Metrics values={[
        ['Comptes entreprise', stats.accounts], ['Comptes suspendus', stats.suspended], ['Entreprises', stats.companies],
        ['Annonces publiées', stats.listings], ['Réservations', stats.rentals], ['Signalements ouverts', stats.reports],
      ]} />}
    </Pending>;
  }
  const records = list.data as { id: number }[] | undefined;
  const focused = focus ? records?.filter((item) => item.id === focus) : records;
  return <View style={ui.section}>
    <Text variant="titleLarge" accessibilityRole="header">{sections[area]}</Text>
    {area === 'categories' && <CategoryForm />}
    <Pending loading={list.loading} error={list.error} refresh={list.reload} empty="Aucun élément dans cette liste">
      {focused?.length ? <View style={ui.stack}>
        {area === 'accounts' && (focused as Account[]).map((item) => <Panel key={item.id}>
          <View style={ui.spread}><Text variant="titleMedium">{item.name} · {item.company}</Text><Text>{item.suspended ? 'Suspendu' : 'Actif'}</Text></View>
          <Text selectable>{item.email}</Text>
          <Moderate label={item.suspended ? 'Réactiver le compte' : 'Suspendre le compte'}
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
            {item.status !== 'archived' && <Moderate label={item.status === 'suspended' ? 'Rétablir l’annonce' : 'Suspendre l’annonce'}
              path={'/admin/resources/' + item.id} data={{ status: item.status === 'suspended' ? 'published' : 'suspended' }} />}
            <Moderate label="Retirer l’annonce" path={'/admin/resources/' + item.id} data={{ status: 'removed' }} />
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
      </View> : undefined}
    </Pending>
    {!online && <Text variant="bodySmall">Les opérations de modération nécessitent une connexion.</Text>}
  </View>;
}

function Moderate({ path, data, label }: { path: string; data: Record<string, unknown>; label: string }) {
  const { call, online, refresh, feedback, confirm } = useApp();
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState('');
  const action = useAction();
  if (!editing) return <Button mode="outlined" disabled={!online} onPress={() => setEditing(true)}>{label}</Button>;
  return <View style={ui.stack}>
    <Field label="Motif de la décision" value={reason} onChangeText={setReason} maxLength={1000} multiline />
    <ErrorLine error={action.error} />
    <View style={ui.row}>
      <Button onPress={() => setEditing(false)}>Annuler</Button>
      <Button mode="contained" disabled={!online || action.busy || reason.trim().length < 5} onPress={() =>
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
