import { useState } from 'react';
import { View } from 'react-native';
import { Icon, SegmentedButtons, Text, useTheme } from 'react-native-paper';
import { useAction, useApp, useLoad } from './app-state';
import { Button, amount, Entry, ErrorLine, Field, Metrics, Page, Panel, Pending, Section, Select, Status, Title,
  WorkspaceHeader, ui } from './ui';
import { RentalOperations } from './operations';
import { RentalDocuments } from './rental-tools';
import { shape, dateLabel, mad, today } from './theme';
import type { Dashboard, Need, Notice, Offer, Rental, Resource } from './types';

export function CompanyWorkspace() {
  const { user, online, call, open, go, explore, categories } = useApp();
  const metrics = useLoad(() => call<Dashboard>('/activity/dashboard'), [user?.id]);
  const stats = metrics.data;
  return <Page>
    <WorkspaceHeader title={user?.company || user?.name || 'Mon entreprise'} context="Espace entreprise" icon="domain">
      <View style={ui.row}>
        <Button mode="contained" icon="plus" disabled={!online} onPress={() => open({ screen: 'resourceForm' })}>Publier une annonce</Button>
        <Button mode="contained-tonal" icon="package-variant" onPress={() => open({ screen: 'myResources' })}>Mes annonces</Button>
        <Button mode="contained-tonal" icon="compass-outline" onPress={() => explore({})}>Explorer le matériel</Button>
        <Button mode="contained-tonal" icon="chart-bar" onPress={() => open({ screen: 'finances' })}>Finances</Button>
        <Button mode="contained-tonal" icon="message-text-outline" onPress={() => open({ screen: 'messages' })}>Messagerie</Button>
      </View>
      {categories.length > 0 && <Text variant="bodyMedium">{categories.length} catégories du réseau
        {categories.some((category) => category.listing_count !== undefined) ? ' · ' + categories.reduce((total, category) => total + (category.listing_count || 0), 0) + ' annonces à explorer' : ''}</Text>}
    </WorkspaceHeader>
    <Section title="Tableau de bord">
      <Pending error={metrics.error} loading={metrics.loading} refresh={metrics.reload}>
        {stats && <Metrics values={[
          ['Annonces actives', stats.active, 'package-variant-closed', 'primary'],
          ['Demandes en attente', stats.pending, 'clock-outline', 'warning'],
          ['Réservations actives', stats.current, 'calendar-check-outline', 'tertiary'],
          ['Offres reçues', stats.received, 'inbox-arrow-down-outline', 'secondary'],
        ]} />}
      </Pending>
    </Section>
    <Section title="Locations récentes" action={<Button icon="arrow-right" onPress={() => go('activity')}>Voir les locations</Button>}>
      <Rentals limit={3} />
    </Section>
    {stats && <Section title="Bilan de l’entreprise">
      <Metrics values={[
        ['Annonces enregistrées', stats.listings, 'archive-outline', 'neutral'],
        ['Locations clôturées', stats.completed, 'check-circle-outline', 'success'],
        ['Revenu locatif estimé', mad(stats.revenue), 'wallet-outline', 'primary'],
        ['Note moyenne', stats.rating ? Number(stats.rating).toLocaleString('fr-MA', { maximumFractionDigits: 1 }) + ' / 5' : '—', 'star-outline', 'secondary'],
      ]} />
    </Section>}
  </Page>;
}

export function Activity() {
  const { user, online, open } = useApp();
  const [area, setArea] = useState('rentals');
  if (!user) return <Page narrow><Title>Activité</Title>
    <Text>Connectez-vous pour suivre vos réservations et vos offres.</Text>
    <Button disabled={!online} mode="contained" icon="login" onPress={() => open({ screen: 'auth', next: { screen: 'tab', name: 'activity' } })}>Se connecter</Button>
  </Page>;
  return <Page>
    <View style={ui.spread}>
      <Title description="Suivez vos locations, vos besoins et vos offres.">Activité</Title>
      <Button mode="contained-tonal" icon="message-text-outline" onPress={() => open({ screen: 'messages' })}>Messagerie</Button>
    </View>
    <SegmentedButtons style={{ width: '100%', maxWidth: 480 }} value={area} onValueChange={setArea} density="regular" buttons={[
      { value: 'rentals', label: 'Locations', accessibilityLabel: 'Locations' },
      { value: 'needs', label: 'Besoins', accessibilityLabel: 'Besoins' },
      { value: 'offers', label: 'Offres', accessibilityLabel: 'Offres' },
    ]} />
    {area === 'rentals' ? <Rentals /> : area === 'needs' ? <Needs /> : <Offers />}
  </Page>;
}

function Rentals({ limit }: { limit?: number }) {
  const { call, user, open } = useApp();
  const list = useLoad(() => call<Rental[]>('/reservations'));
  return <Pending error={list.error} loading={list.loading} refresh={list.reload} empty="Aucune réservation">
    {list.data?.length ? <View>
      {(limit ? list.data.slice(0, limit) : list.data).map((item) => <Entry key={item.id} icon={user?.id === item.owner_id ? 'arrow-down-left' : 'arrow-up-right'}
        title={item.resource_title} description={(user?.id === item.owner_id ? 'Reçue · ' + item.renter : 'Envoyée · ' + item.owner) +
          '\n' + dateLabel(item.start_date) + ' – ' + dateLabel(item.end_date)}
        right={<Status value={item.status} />} press={() => open({ screen: 'reservation', id: item.id })} />)}
    </View> : undefined}
  </Pending>;
}

const lifecycle: [Rental['status'], string][] = [
  ['pending', 'Demande'], ['confirmed', 'Confirmation'], ['in_progress', 'Remise du matériel'],
  ['returned', 'Restitution'], ['completed', 'Clôture'],
];

export function ReservationDetails({ id }: { id: number }) {
  const { call, user, online, confirm, feedback, refresh, open } = useApp();
  const { colors } = useTheme();
  const list = useLoad(() => call<Rental>('/reservations/' + id), [id]);
  const action = useAction();
  const item = list.data;
  if (!item) return <Page narrow><Pending error={list.error} loading={list.loading} refresh={list.reload} /></Page>;
  const owner = user?.id === item.owner_id;
  const myCollection = owner ? item.owner_collected : item.renter_collected;
  const myReturn = owner ? item.owner_returned : item.renter_returned;
  const progress = lifecycle.findIndex(([status]) => status === item.status);
  const steps: { action: string; title: string; detail: string; primary?: boolean }[] = [];
  if (item.status === 'pending' && owner) steps.push(
    { action: 'confirm', title: 'Accepter la réservation', detail: 'Le stock sera vérifié et réservé sur ces dates.', primary: true },
    { action: 'refuse', title: 'Refuser la réservation', detail: 'Le locataire recevra une notification.' },
  );
  if ((item.status === 'pending' && !owner) ||
    (item.status === 'confirmed' && !item.owner_collected && !item.renter_collected)) {
    steps.push({ action: 'cancel', title: 'Annuler la réservation', detail: 'Votre partenaire recevra une notification.' });
  }
  if (item.status === 'confirmed' && !myCollection && today() >= item.start_date) {
    steps.push({ action: 'collect', title: 'Confirmer la remise', detail: 'Les deux entreprises doivent confirmer la remise.', primary: true });
  }
  if (item.status === 'in_progress' && !myReturn) steps.push({
    action: 'return', title: 'Confirmer la restitution', detail: 'Les deux entreprises doivent confirmer la restitution.', primary: true,
  });
  if (item.status === 'returned') steps.push({
    action: 'complete', title: 'Clôturer la location', detail: 'Après la clôture, chaque partenaire pourra déposer un avis.', primary: true,
  });
  return <Page narrow>
    <Title description={'Réservation n° ' + item.id}>{item.resource_title}</Title>
    <View style={ui.spread}>
      <Status value={item.status} />
      <Button icon="domain" onPress={() => open({ screen: 'company', id: owner ? item.renter_id : item.owner_id })}>{owner ? item.renter : item.owner}</Button>
    </View>
    <Panel>
      <View style={ui.row}>
        <View style={{ width: 42, height: 42, borderRadius: shape.control, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' }}>
          <Icon source="calendar-range-outline" size={23} color={colors.onPrimaryContainer} />
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text variant="titleMedium">{dateLabel(item.start_date)} → {dateLabel(item.end_date)}</Text>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>Fin exclue · {item.quantity} unité(s)</Text>
        </View>
      </View>
      <View style={{ paddingTop: 16, gap: 4, borderTopWidth: 1, borderColor: colors.outlineVariant }}>
        <Text variant="labelLarge" style={{ color: colors.onSurfaceVariant }}>Montant total</Text>
        <Text variant="headlineLarge" style={{ color: colors.primary }}>{mad(item.total_price)}</Text>
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>{item.offer_id ? 'Montant convenu dans l’offre' : mad(item.daily_price) + ' / jour / unité, tarif convenu'}</Text>
      </View>
    </Panel>
    <Button mode="contained-tonal" icon="message-text-outline" onPress={() => open({ screen: 'conversation', id })}>Contacter votre partenaire</Button>
    <RentalDocuments item={item} />
    {progress >= 0 && <Section title="Suivi de la location">
      <Panel>
        <View style={{ gap: 0 }}>{lifecycle.map(([status, name], position) => <View key={status} style={{ flexDirection: 'row', alignItems: 'stretch', gap: 12 }}>
          <View style={{ width: 34, alignItems: 'center' }}>
            <View style={{ width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
              backgroundColor: position <= progress ? colors.primaryContainer : colors.surfaceVariant }}>
              <Icon source={position < progress ? 'check' : position === progress ? 'record-circle-outline' : 'circle-outline'}
                size={19} color={position <= progress ? colors.onPrimaryContainer : colors.onSurfaceVariant} />
            </View>
            {position < lifecycle.length - 1 && <View style={{ flex: 1, width: 2, minHeight: 16, backgroundColor: position < progress ? colors.primary : colors.outlineVariant }} />}
          </View>
          <View style={{ flex: 1, paddingTop: 6, paddingBottom: position === lifecycle.length - 1 ? 0 : 18, gap: 3 }}>
            <Text variant="titleSmall">{name}</Text>
            {position <= progress && <Text variant="bodySmall" style={{ color: position === progress ? colors.primary : colors.onSurfaceVariant }}>
              {position === progress ? 'Étape actuelle' : 'Terminée'}
            </Text>}
          </View>
        </View>)}</View>
      </Panel>
    </Section>}
    {item.status === 'confirmed' && <Text>{myCollection ? 'Remise enregistrée. En attente de votre partenaire.' :
      today() < item.start_date ? 'La remise peut être confirmée à partir du ' + dateLabel(item.start_date) + '.' :
        'Vous pouvez enregistrer l’état des lieux ci-dessous avant de confirmer la remise du matériel.'}</Text>}
    {item.status === 'in_progress' && <Text>{myReturn ? 'Restitution enregistrée. En attente de votre partenaire.' : 'Vous pouvez enregistrer l’état des lieux ci-dessous avant de confirmer la restitution.'}</Text>}
    <ErrorLine error={action.error || list.error} />
    {steps.map((step) => <Button key={step.action} disabled={!online || action.busy} mode={step.primary ? 'contained' : 'outlined'}
      onPress={() => confirm(step.title + ' ?', step.detail, () => void action.run(async () => {
        await call('/reservations/' + id + '/actions', { method: 'POST', data: { action: step.action } });
        feedback('Réservation mise à jour.');
        refresh();
      }), step.title)}>{step.title}</Button>)}
    <RentalOperations item={item} />
    {item.status === 'completed' && (item.reviewed ? <Text>Votre avis a été publié.</Text> : <ReviewForm id={id} />)}
  </Page>;
}

function ReviewForm({ id }: { id: number }) {
  const { call, refresh, feedback, online } = useApp();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const action = useAction();
  return <Panel>
    <Text variant="titleMedium">Évaluer votre partenaire</Text>
    <Select label="Note" value={rating} set={setRating} options={[1, 2, 3, 4, 5].map((value) => ({ value, label: value + ' / 5 étoiles' }))} />
    <Field label="Votre avis" value={comment} onChangeText={setComment} multiline maxLength={1000} />
    <ErrorLine error={action.error} />
    <Button mode="contained" disabled={!online || action.busy || comment.trim().length < 3} onPress={() => void action.run(async () => {
      await call('/reservations/' + id + '/review', { method: 'POST', data: { rating, comment } });
      feedback('Avis publié.');
      refresh();
    })}>Publier mon avis</Button>
  </Panel>;
}

function Needs() {
  const { call, user, open, online } = useApp();
  const list = useLoad(() => call<Need[]>('/needs'));
  const [scope, setScope] = useState('board');
  const items = list.data?.filter((need) => scope === 'mine' ? need.company_id === user?.id : need.company_id !== user?.id);
  return <View style={ui.stack}>
    <View style={ui.spread}>
      <Button mode={scope === 'board' ? 'contained-tonal' : 'text'} onPress={() => setScope('board')}>Besoins du réseau</Button>
      <Button mode={scope === 'mine' ? 'contained-tonal' : 'text'} onPress={() => setScope('mine')}>Mes besoins</Button>
    </View>
    <Pending error={list.error} loading={list.loading} refresh={list.reload} empty="Aucun besoin dans cette liste">
      {items?.length ? <View>{items.map((item) => <Entry key={item.id} title={item.title} icon="clipboard-text-outline"
        description={item.city + ' · ' + item.category + '\n' + mad(item.max_budget) + ' maximum'}
        right={<Status value={item.status} />} press={() => open({ screen: 'need', id: item.id })} />)}</View> : undefined}
    </Pending>
    <Button icon="plus" disabled={!online} onPress={() => open({ screen: 'needForm' })}>Nouveau besoin</Button>
  </View>;
}

function Offers() {
  const { call, user, open } = useApp();
  const list = useLoad(() => call<Offer[]>('/needs/offers'));
  const [scope, setScope] = useState('received');
  const items = list.data?.filter((offer) => scope === 'received' ? offer.requester_id === user?.id : offer.company_id === user?.id);
  return <View style={ui.stack}>
    <View style={ui.row}>
      <Button mode={scope === 'received' ? 'contained-tonal' : 'text'} onPress={() => setScope('received')}>Reçues</Button>
      <Button mode={scope === 'sent' ? 'contained-tonal' : 'text'} onPress={() => setScope('sent')}>Envoyées</Button>
    </View>
    <Pending error={list.error} loading={list.loading} refresh={list.reload} empty="Aucune offre dans cette liste">
      {items?.length ? <View>{items.map((offer) => <Entry key={offer.id} icon="handshake-outline"
        title={offer.resource_title} description={offer.need_title + '\n' + mad(offer.total_price)} right={<Status value={offer.status} />}
        press={() => open({ screen: 'offer', id: offer.id })} />)}</View> : undefined}
    </Pending>
  </View>;
}

export function NeedDetails({ id }: { id: number }) {
  const { call, user, online, open, confirm, refresh, feedback } = useApp();
  const list = useLoad(() => call<Need>('/needs/' + id), [id]);
  const action = useAction();
  const item = list.data;
  if (!item) return <Page narrow><Pending error={list.error} loading={list.loading} refresh={list.reload} /></Page>;
  const mine = user?.id === item.company_id;
  return <Page narrow>
    <Title description={item.category + ' · ' + item.city}>{item.title}</Title>
    <Status value={item.status} />
    <Text variant="bodyLarge">{item.description}</Text>
    <Panel>
      <Text variant="titleMedium">{mad(item.max_budget)} de budget total</Text>
      <Text>{item.quantity} unité(s) · {dateLabel(item.start_date)} → {dateLabel(item.end_date)} (fin exclue)</Text>
      <Button mode="text" icon="domain" onPress={() => open({ screen: 'company', id: item.company_id })}>{item.company}</Button>
    </Panel>
    {mine && item.status === 'open' && <View style={ui.row}>
      <Button mode="contained-tonal" disabled={!online || action.busy} onPress={() => open({ screen: 'needForm', item })}>Modifier</Button>
      <Button mode="outlined" disabled={!online || action.busy} onPress={() => confirm('Fermer ce besoin ?',
        'Les offres en attente seront refusées et le besoin retiré du réseau.', () => void action.run(async () => {
          await call('/needs/' + id + '/close', { method: 'POST' });
          feedback('Besoin fermé.');
          refresh();
        }), 'Fermer le besoin')}>Fermer le besoin</Button>
    </View>}
    <ErrorLine error={list.error || action.error} />
    {!mine && item.status === 'open' && item.start_date >= today() && <OfferForm need={item} />}
    <Section title={mine ? 'Comparer les offres' : 'Mes offres pour ce besoin'}>
      {item.offers?.length ? <View>{item.offers.map((offer) => <Entry key={offer.id} icon="handshake-outline"
        title={offer.company + ' · ' + mad(offer.total_price)}
        description={offer.resource_title + (offer.rating ? ' · ' + Number(offer.rating).toFixed(1).replace('.', ',') + ' / 5' : '')}
        right={<Status value={offer.status} />} press={() => open({ screen: 'offer', id: offer.id })} />)}</View> :
        <Text>Aucune offre pour le moment.</Text>}
    </Section>
  </Page>;
}

function OfferForm({ need }: { need: Need }) {
  const { call, online, refresh, feedback, open } = useApp();
  const [resourceId, setResourceId] = useState<number>();
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const action = useAction();
  const list = useLoad(() => call<Resource[]>('/resources/mine'));
  const options = list.data?.filter((item) => item.status === 'published' && item.category_id === need.category_id &&
    item.city.localeCompare(need.city, 'fr', { sensitivity: 'base' }) === 0 && item.quantity >= need.quantity)
    .map((item) => ({ value: item.id, label: item.title })) || [];
  return <Panel>
    <Text variant="titleLarge">Proposer une offre</Text>
    <Pending loading={list.loading} error={list.error} refresh={list.reload}>
      {list.data && (options.length ? <>
        <Select label="Ressource proposée" value={resourceId} set={setResourceId} options={options} />
        <Field label="Prix total proposé (MAD)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
        <Field label="Informations complémentaires" value={note} onChangeText={setNote} multiline maxLength={1000} />
        <ErrorLine error={action.error} />
        <Button mode="contained" disabled={!online || action.busy || !resourceId || !(amount(price) > 0 && amount(price) <= need.max_budget)}
          onPress={() => void action.run(async () => {
            await call('/needs/' + need.id + '/offers', { method: 'POST', data: { resource_id: resourceId, total_price: amount(price), note } });
            feedback('Offre envoyée.');
            setResourceId(undefined); setPrice(''); setNote('');
            refresh();
          })}>Envoyer l’offre</Button>
      </> : <><Text>Aucune de vos annonces ne correspond à la catégorie, à la ville et à la quantité demandée.</Text>
        <Button disabled={!online} onPress={() => open({ screen: 'resourceForm' })}>Publier une ressource</Button></>)}
    </Pending>
  </Panel>;
}

export function OfferDetails({ id }: { id: number }) {
  const { call, user, online, open, confirm, refresh, feedback } = useApp();
  const list = useLoad(async () => {
    const result = (await call<Offer[]>('/needs/offers')).find((item) => item.id === id);
    if (!result) throw new Error('Offre introuvable.');
    return result;
  }, [id]);
  const action = useAction();
  const item = list.data;
  return <Page narrow>
    <Pending loading={list.loading} error={list.error} refresh={list.reload}>
      {item && <>
        <Title description={item.need_title}>{item.resource_title}</Title>
        <Status value={item.status} />
        <Panel><Text variant="titleLarge">{mad(item.total_price)} au total</Text>
          {item.note && <Text>{item.note}</Text>}
          <Button icon="domain" onPress={() => open({ screen: 'company', id: item.company_id })}>{item.company}</Button>
          <Button icon="package-variant" onPress={() => open({ screen: 'resource', id: item.resource_id })}>Voir la ressource proposée</Button>
        </Panel>
        {item.reservation_id && <Button mode="contained-tonal" onPress={() => open({ screen: 'reservation', id: item.reservation_id! })}>Suivre la réservation</Button>}
        <ErrorLine error={action.error} />
        {item.requester_id === user?.id && item.status === 'pending' && <>
          <Button mode="contained" disabled={!online || action.busy} onPress={() => confirm('Accepter cette offre ?',
            'Une demande de réservation sera créée au montant proposé. Les autres offres seront refusées.', () => void action.run(async () => {
              const result = await call<{ reservation_id: number }>('/needs/offers/' + id + '/actions', { method: 'POST', data: { action: 'accept' } });
              feedback('Offre acceptée. La demande est en attente de confirmation.');
              refresh();
              open({ screen: 'reservation', id: result.reservation_id });
            }), 'Accepter l’offre')}>Accepter l’offre</Button>
          <Button mode="outlined" disabled={!online || action.busy} onPress={() => confirm('Refuser cette offre ?',
            'L’entreprise qui a proposé cette offre recevra une notification.', () => void action.run(async () => {
              await call('/needs/offers/' + id + '/actions', { method: 'POST', data: { action: 'refuse' } });
              feedback('Offre refusée.');
              refresh();
            }), 'Refuser l’offre')}>Refuser l’offre</Button>
        </>}
      </>}
    </Pending>
  </Page>;
}

export function Notifications() {
  const { call, refresh, open, online } = useApp();
  const list = useLoad(() => call<Notice[]>('/activity/notifications'));
  const action = useAction();
  return <Page narrow>
    <Title>Notifications</Title>
    <Pending loading={list.loading} error={list.error} refresh={list.reload} empty="Aucune notification">
      {list.data?.length ? <View>{list.data.map((item) => <Entry key={item.id}
        icon={item.read_at ? 'bell-outline' : 'bell-badge-outline'} title={item.message}
        description={(item.read_at ? 'Lue' : 'Non lue') + ' · ' + dateLabel(item.created_at)}
        press={() => void action.run(async () => {
          if (!item.read_at && online) {
            await call('/activity/notifications/' + item.id, { method: 'PATCH' });
            refresh();
          }
          open({ screen: item.target === 'offers' ? 'offer' : 'reservation', id: item.target_id });
        })} />)}</View> : undefined}
    </Pending>
  </Page>;
}
