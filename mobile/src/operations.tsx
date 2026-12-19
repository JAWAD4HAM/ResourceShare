import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { Image } from 'expo-image';
import { choosePhoto } from './api';
import { useAction, useApp, useLoad } from './app-state';
import { dateLabel, mad, states, today } from './theme';
import { amount, Button, ErrorLine, Field, Metrics, Page, Panel, Pending, Section, Select, Title, ui } from './ui';
import type { Condition, Rental } from './types';

const moneyLimit = 100000000;
type Deposit = { amount: number; status: 'proposed' | 'accepted' | 'held' | 'return_pending' | 'returned' | 'cancelled' };
const depositLabels: Record<Deposit['status'], string> = {
  proposed: 'Proposée', accepted: 'Acceptée par le locataire', held: 'Reçue par le propriétaire',
  return_pending: 'Restitution déclarée', returned: 'Restitution confirmée', cancelled: 'Annulée',
};

function DepositPanel({ item }: { item: Rental }) {
  const { call, user, online, refresh, confirm } = useApp();
  const deposit = useLoad(() => call<Deposit | null>('/reservations/' + item.id + '/deposit'), [item.id]);
  const [value, setValue] = useState('');
  const action = useAction();
  const owner = user?.id === item.owner_id;
  const status = deposit.data?.status;
  const cents = amount(value);
  const early = ['pending', 'confirmed'].includes(item.status);
  const canPropose = owner && early && (!status || ['proposed','cancelled'].includes(status));
  const run = (event: string, label: string, data?: number) => confirm(label + ' ?', 'Cette action enregistre le suivi de la caution entre les deux entreprises.', () => void action.run(async () => {
    await call('/reservations/' + item.id + '/deposit', { method: 'POST', data: { action: event, ...(data !== undefined && { amount: data }) } });
    setValue(''); refresh();
  }), label);
  return <Panel>
    <Text variant="titleMedium" accessibilityRole="header">Caution</Text>
    <Text variant="bodySmall">Suivi déclaratif d’une garantie réglée directement entre les entreprises.</Text>
    <Pending error={deposit.error} loading={deposit.loading} refresh={deposit.reload}>
      {deposit.data !== undefined && <>
        {deposit.data ? <Text variant="titleMedium">{mad(deposit.data.amount)} · {depositLabels[deposit.data.status]}</Text> : <Text>Aucune caution proposée.</Text>}
        {canPropose && <>
          <Field label="Montant de la caution (MAD)" value={value} onChangeText={setValue} keyboardType="decimal-pad" />
          <Button mode="contained-tonal" disabled={!online || action.busy || !cents || cents < 0 || cents > moneyLimit}
            onPress={() => run('propose', 'Proposer la caution', cents)}>Proposer la caution</Button>
        </>}
        <View style={ui.row}>
          {!owner && early && status === 'proposed' && <Button mode="contained" disabled={!online || action.busy} onPress={() => run('accept','Accepter la caution')}>Accepter la caution</Button>}
          {owner && ['confirmed','in_progress'].includes(item.status) && status === 'accepted' && <Button mode="contained" disabled={!online || action.busy}
            onPress={() => run('receive','Enregistrer la réception')}>Enregistrer la réception</Button>}
          {owner && ['returned','completed','cancelled'].includes(item.status) && status === 'held' && <Button mode="contained" disabled={!online || action.busy}
            onPress={() => run('refund','Déclarer la restitution')}>Déclarer la restitution</Button>}
          {!owner && status === 'return_pending' && <Button mode="contained" disabled={!online || action.busy}
            onPress={() => run('acknowledge','Confirmer la restitution')}>Confirmer la restitution</Button>}
          {status && ['proposed','accepted'].includes(status) && <Button mode="outlined" disabled={!online || action.busy}
            onPress={() => run('cancel','Annuler la caution')}>Annuler la caution</Button>}
        </View>
      </>}
    </Pending>
    <ErrorLine error={action.error} />
  </Panel>;
}

type Stage = 'before' | 'after';
type Inspection = { id: number; stage: Stage; author: string; author_id: number; equipment_condition: Condition; notes: string; created_at: string };
type InspectionPhoto = { id: string; inspection_id: number | null; stage: Stage; author_id: number };
type InspectionData = { reports: Inspection[]; photos: InspectionPhoto[] };
const stageLabels = { before: 'Avant remise', after: 'Après location' };

function InspectionImage({ reservationId, photo, removable, remove }: { reservationId: number; photo: InspectionPhoto; removable?: boolean; remove?: () => void }) {
  const { call, online } = useApp();
  const [image, setImage] = useState('');
  const action = useAction();
  return <View style={{ width: 144, gap: 5 }}>
    {image ? <Image source={{ uri: 'data:image/jpeg;base64,' + image }} contentFit="cover" style={{ width: '100%', aspectRatio: 1, borderRadius: 12 }}
      accessibilityLabel="Photo de l’état des lieux" /> :
      <Button mode="outlined" icon="image-outline" disabled={!online || action.busy} loading={action.busy} onPress={() => void action.run(async () => {
        const data = await call<{ base64: string }>('/reservations/' + reservationId + '/inspections/photos/' + photo.id);
        setImage(data.base64);
      })}>Voir photo</Button>}
    {removable && <Button icon="delete-outline" disabled={!online} onPress={remove}>Supprimer</Button>}
    <ErrorLine error={action.error} />
  </View>;
}

function Inspections({ item }: { item: Rental }) {
  const { call, user, online, refresh, confirm } = useApp();
  const list = useLoad(() => call<InspectionData>('/reservations/' + item.id + '/inspections'), [item.id]);
  const [condition, setCondition] = useState<Condition>('good');
  const [notes, setNotes] = useState('');
  const action = useAction();
  const owner = user?.id === item.owner_id;
  const stage: Stage | undefined = item.status === 'confirmed' && !(owner ? item.owner_collected : item.renter_collected) ? 'before'
    : item.status === 'in_progress' && !(owner ? item.owner_returned : item.renter_returned) ? 'after' : undefined;
  const already = list.data?.reports.some((report) => report.author_id === user?.id && report.stage === stage);
  const drafts = list.data?.photos.filter((photo) => !photo.inspection_id && photo.stage === stage && photo.author_id === user?.id) || [];
  return <Panel>
    <Text variant="titleMedium" accessibilityRole="header">États des lieux</Text>
    <Text variant="bodySmall">Chaque entreprise peut conserver ses propres observations et photos avant la confirmation de remise ou de restitution.</Text>
    <Pending error={list.error} loading={list.loading} refresh={list.reload}>
      {list.data && <>
        {list.data.reports.map((report) => <View key={report.id} style={ui.stack}>
          <Text variant="titleSmall">{stageLabels[report.stage]} · {report.author}</Text>
          <Text>{states[report.equipment_condition]} · {dateLabel(report.created_at)}</Text>
          {report.notes ? <Text>{report.notes}</Text> : null}
          <View style={ui.row}>{list.data?.photos.filter((photo) => photo.inspection_id === report.id).map((photo) =>
            <InspectionImage key={photo.id} reservationId={item.id} photo={photo} />)}</View>
        </View>)}
        {!list.data.reports.length && <Text>Aucun état des lieux enregistré.</Text>}
        {stage && !already && <View style={ui.stack}>
          <Text variant="titleSmall">{stageLabels[stage]} · Votre état des lieux</Text>
          <Select label="État du matériel" value={condition} set={setCondition} options={(['new','excellent','good','fair'] as Condition[]).map((value) => ({ value, label: states[value] }))} />
          <Field label="Observations" value={notes} onChangeText={setNotes} multiline maxLength={2000} />
          <View style={ui.row}>{drafts.map((photo) => <InspectionImage key={photo.id} reservationId={item.id} photo={photo} removable
            remove={() => void action.run(async () => { await call('/reservations/' + item.id + '/inspections/photos/' + photo.id, { method: 'DELETE' }); list.reload(); })} />)}</View>
          <Button mode="outlined" icon="image-plus" disabled={!online || action.busy || drafts.length >= 4} loading={action.busy} onPress={() => void action.run(async () => {
            const file = await choosePhoto();
            if (!file) return;
            await call('/inspection-uploads/' + item.id + '/' + stage, { method: 'POST', body: file });
            list.reload();
          })}>Ajouter une photo ({drafts.length}/4)</Button>
          <Button mode="contained" disabled={!online || action.busy || !drafts.length} onPress={() => confirm('Enregistrer l’état des lieux ?', 'Les observations et les photos seront conservées et visibles par votre partenaire.', () => void action.run(async () => {
            await call('/reservations/' + item.id + '/inspections', { method: 'POST', data: { stage, equipment_condition: condition, notes } });
            setNotes(''); refresh();
          }), 'Enregistrer')}>Enregistrer l’état des lieux</Button>
        </View>}
      </>}
    </Pending>
    <ErrorLine error={action.error} />
  </Panel>;
}

type Incident = { id: number; title: string; description: string; reporter: string; reporter_id: number; status: 'open' | 'resolved'; resolution: string | null; created_at: string };
function Incidents({ item }: { item: Rental }) {
  const { call, user, online, refresh } = useApp();
  const list = useLoad(() => call<Incident[]>('/reservations/' + item.id + '/incidents'), [item.id]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selected, setSelected] = useState<number>();
  const [resolution, setResolution] = useState('');
  const [show, setShow] = useState(false);
  const action = useAction();
  const allowed = ['confirmed','in_progress','returned','completed'].includes(item.status);
  return <Panel>
    <Text variant="titleMedium" accessibilityRole="header">Incidents de location</Text>
    <Pending error={list.error} loading={list.loading} refresh={list.reload}>
      {list.data && <View style={ui.stack}>
        {!list.data.length && <Text>Aucun incident déclaré.</Text>}
        {list.data.map((incident) => <View key={incident.id} style={ui.stack}>
          <Text variant="titleSmall">{incident.title} · {incident.status === 'open' ? 'Ouvert' : 'Résolu'}</Text>
          <Text variant="bodySmall">{incident.reporter} · {dateLabel(incident.created_at)}</Text>
          <Text>{incident.description}</Text>
          {incident.resolution && <Text>Résolution · {incident.resolution}</Text>}
          {incident.status === 'open' && incident.reporter_id === user?.id &&
            (selected === incident.id ? <>
              <Field label="Détail de la résolution" value={resolution} onChangeText={setResolution} multiline maxLength={2000} />
              <Button mode="contained" disabled={!online || action.busy || resolution.trim().length < 3} onPress={() => void action.run(async () => {
                await call('/reservations/' + item.id + '/incidents/' + incident.id, { method: 'PATCH', data: { resolution } });
                setSelected(undefined); setResolution(''); refresh();
              })}>Confirmer la résolution</Button>
            </> : <Button mode="outlined" disabled={!online} onPress={() => { setSelected(incident.id); setResolution(''); }}>Clôturer l’incident</Button>)}
        </View>)}
      </View>}
    </Pending>
    {allowed && (show ? <>
      <Field label="Titre de l’incident" value={title} onChangeText={setTitle} maxLength={120} />
      <Field label="Description de l’incident" value={description} onChangeText={setDescription} multiline maxLength={2000} />
      <Button mode="contained" disabled={!online || action.busy || title.trim().length < 3 || description.trim().length < 3} onPress={() => void action.run(async () => {
        await call('/reservations/' + item.id + '/incidents', { method: 'POST', data: { title, description } });
        setTitle(''); setDescription(''); setShow(false); refresh();
      })}>Enregistrer l’incident</Button>
      <Button onPress={() => setShow(false)}>Annuler</Button>
    </> : <Button mode="outlined" icon="alert-circle-outline" disabled={!online} onPress={() => setShow(true)}>Déclarer un incident</Button>)}
    <ErrorLine error={action.error} />
  </Panel>;
}

export function RentalOperations({ item }: { item: Rental }) {
  return <View style={ui.stack}>
    <DepositPanel item={item} />
    <Inspections item={item} />
    <Incidents item={item} />
  </View>;
}

type Intervention = { id: number; title: string; description: string; planned_date: string; status: 'planned' | 'in_progress' | 'completed' | 'cancelled'; cost: number | null; completed_at: string | null };
type MaintenanceData = { resource: { id: number; title: string }; items: Intervention[] };
const maintenanceLabels = { planned: 'Planifiée', in_progress: 'En cours', completed: 'Terminée', cancelled: 'Annulée' };

export function Maintenance({ id }: { id: number }) {
  const { online, call, refresh, confirm } = useApp();
  const list = useLoad(() => call<MaintenanceData>('/resources/' + id + '/maintenance'), [id]);
  const action = useAction();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(today());
  const [selected, setSelected] = useState<number>();
  const [cost, setCost] = useState('');
  const cents = amount(cost);
  const change = (entry: number, status: Intervention['status'], actualCost?: number) => void action.run(async () => {
    await call('/resources/' + id + '/maintenance/' + entry, { method: 'PATCH', data: { status, ...(actualCost !== undefined && { cost: actualCost }) } });
    setSelected(undefined); setCost(''); refresh();
  });
  const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(Date.parse(date)).toISOString().slice(0, 10) === date;
  return <Page narrow>
    <Title description={list.data?.resource.title}>Maintenance et entretien</Title>
    <Panel>
      <Text variant="titleMedium">Planifier une intervention</Text>
      <Field label="Titre de l’intervention" value={title} onChangeText={setTitle} maxLength={120} />
      <Field label="Date prévue (AAAA-MM-JJ)" value={date} onChangeText={setDate} maxLength={10} />
      <Field label="Description" value={description} onChangeText={setDescription} multiline maxLength={2000} />
      <Button mode="contained" disabled={!online || action.busy || !list.data || !dateValid || title.trim().length < 3}
        onPress={() => void action.run(async () => {
          await call('/resources/' + id + '/maintenance', { method: 'POST', data: { title, description, planned_date: date } });
          setTitle(''); setDescription(''); setDate(today()); refresh();
        })}>Planifier l’intervention</Button>
      <Text variant="bodySmall">Les interventions sont enregistrées dans l’historique du matériel. Les interventions ne modifient pas automatiquement la disponibilité de l’annonce.</Text>
    </Panel>
    <Section title="Historique des interventions">
      <Pending error={list.error} loading={list.loading} refresh={list.reload} empty="Aucune intervention">
        {list.data?.items.length ? <View style={ui.stack}>{list.data.items.map((entry) => <Panel key={entry.id}>
          <Text variant="titleMedium">{entry.title} · {maintenanceLabels[entry.status]}</Text>
          <Text>{dateLabel(entry.planned_date)}{entry.cost !== null ? ' · Coût réel : ' + mad(entry.cost) : ''}</Text>
          {entry.description && <Text>{entry.description}</Text>}
          <View style={ui.row}>
            {entry.status === 'planned' && <Button mode="contained-tonal" disabled={!online || action.busy} onPress={() => change(entry.id, 'in_progress')}>Démarrer</Button>}
            {entry.status === 'in_progress' && <Button mode="contained-tonal" disabled={!online || action.busy} onPress={() => { setSelected(entry.id); setCost(''); }}>Terminer</Button>}
            {['planned','in_progress'].includes(entry.status) && <Button mode="outlined" disabled={!online || action.busy}
              onPress={() => confirm('Annuler l’intervention ?', 'Elle restera dans l’historique.', () => change(entry.id, 'cancelled'), 'Annuler')}>Annuler</Button>}
          </View>
          {selected === entry.id && <>
            <Field label="Coût réel (MAD)" value={cost} onChangeText={setCost} keyboardType="decimal-pad" />
            <Button mode="contained" disabled={!online || action.busy || !Number.isFinite(cents) || cents < 0 || cents > moneyLimit}
              onPress={() => change(entry.id, 'completed', cents)}>Enregistrer le coût et terminer</Button>
          </>}
        </Panel>)}</View> : undefined}
      </Pending>
    </Section>
    <ErrorLine error={action.error} />
  </Page>;
}

type FinanceData = { months: { month: string; income: number; rental_expense: number; maintenance_expense: number }[]; deposits: { received: number; paid: number } };
export function Finance() {
  const { call } = useApp();
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const columns = fontScale > 1.3 ? 1 : width >= 1024 ? 3 : width >= 680 ? 2 : 1;
  const list = useLoad(() => call<FinanceData>('/activity/finances'));
  const data = list.data;
  const income = data?.months.reduce((sum, month) => sum + month.income, 0) || 0;
  const rental = data?.months.reduce((sum, month) => sum + month.rental_expense, 0) || 0;
  const maintenance = data?.months.reduce((sum, month) => sum + month.maintenance_expense, 0) || 0;
  const max = Math.max(1, ...(data?.months.flatMap((month) => [month.income, month.rental_expense + month.maintenance_expense]) || []));
  return <Page>
    <Title description="Locations clôturées (mois de fin prévu) et interventions terminées sur les six derniers mois.">Tableau de bord financier</Title>
    <Pending error={list.error} loading={list.loading} refresh={list.reload}>
      {data && <>
        <Metrics values={[
          ['Revenus locatifs', mad(income), 'cash-plus', 'success'],
          ['Dépenses locatives', mad(rental), 'cash-minus', 'tertiary'],
          ['Entretien', mad(maintenance), 'wrench-outline', 'warning'],
          ['Solde estimé', mad(income - rental - maintenance), 'wallet-outline', income - rental - maintenance < 0 ? 'error' : 'primary'],
        ]} />
        <Section title="Revenus et dépenses mensuels">
          <Panel><View style={[ui.row, { gap: 20, alignItems: 'stretch' }]}>{[...data.months].reverse().map((month) => {
            const label = new Intl.DateTimeFormat('fr-MA', { month:'long', year:'numeric', timeZone:'UTC' }).format(new Date(month.month + '-01'));
            const expense = month.rental_expense + month.maintenance_expense;
            return <View key={month.month} style={{ ...ui.stack, minWidth: 0, flexBasis: columns === 3 ? '30%' : columns === 2 ? '45%' : '100%',
              flexGrow: 1, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.elevation.level1 }}>
              <Text variant="titleSmall" style={{ textTransform:'capitalize' }}>{label}</Text>
              <Text variant="bodySmall">Revenus · {mad(month.income)}</Text>
              <View style={{ height: 12, backgroundColor: colors.surfaceVariant, borderRadius: 6 }}>
                <View style={{ width: (month.income / max * 100) + '%', height: 12, backgroundColor: colors.primary, borderRadius: 6 }} />
              </View>
              <Text variant="bodySmall">Dépenses · {mad(expense)}</Text>
              <View style={{ height: 12, backgroundColor: colors.surfaceVariant, borderRadius: 6 }}>
                <View style={{ width: (expense / max * 100) + '%', height: 12, backgroundColor: colors.tertiary, borderRadius: 6 }} />
              </View>
            </View>;
          })}</View></Panel>
        </Section>
        <Section title="Cautions en cours">
          <Metrics values={[
            ['Garanties reçues', mad(data.deposits.received), 'shield-check-outline','primary'],
            ['Garanties versées', mad(data.deposits.paid), 'shield-outline','secondary'],
          ]} />
          <Text variant="bodySmall">Les cautions ne sont pas intégrées au solde estimé. Les montants sont calculés à partir des opérations enregistrées.</Text>
        </Section>
      </>}
    </Pending>
    <Button icon="refresh" onPress={list.reload}>Actualiser</Button>
  </Page>;
}
