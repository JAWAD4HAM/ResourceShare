import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Card, Chip, Icon, IconButton, Searchbar, Text, useTheme } from 'react-native-paper';
import { Image } from 'expo-image';
import { ApiError, mediaUri } from './api';
import { useAction, useApp, useLoad } from './app-state';
import { cachedResource, cachedResources, findCached, readCache, recentResources, recentSearches, rememberSearch,
  removeCachedResource, viewed, writeCache } from './local';
import { brand, categoryIcons, dateLabel, mad, states, today } from './theme';
import type { Company, Condition, Filters, Resource } from './types';
import { Button, amount, ErrorLine, Field, Page, Panel, Pending, Photo, Section, Select, State, Status, Title, ui,
  useContentWidth } from './ui';

type CatalogPage = { items: Resource[]; hasMore: boolean };
const offlineCopy = 'Les prix et les disponibilités consultés hors ligne peuvent avoir changé.';
async function catalogRequest(call: ReturnType<typeof useApp>['call'], filters: Filters, page: number, online: boolean): Promise<CatalogPage> {
  if (online) {
    try {
      const params = new URLSearchParams({ page: String(page) });
      for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== '') params.set(key, String(value));
      const result = await call<CatalogPage>('/public/resources?' + params.toString());
      void cachedResources(result.items, mediaUri).catch(() => {});
      return result;
    } catch (failure) {
      if (!(failure instanceof ApiError) || failure.status) throw failure;
    }
  }
  const items = await findCached(filters);
  return { items: items.slice((page - 1) * 24, page * 24), hasMore: items.length > page * 24 };
}

function CatalogGrid({ items, localFavorites, toggle }: {
  items: Resource[]; localFavorites?: Set<number>; toggle?: (id: number) => void;
}) {
  const width = useContentWidth();
  const { colors } = useTheme();
  const { open } = useApp();
  const columns = width >= 960 ? 3 : width >= 560 ? 2 : 1;
  return <View style={styles.grid}>
    {items.map((item) => <View key={item.id} style={{ width: columns === 3 ? '33.333%' : columns === 2 ? '50%' : '100%', padding: 7 }}>
      <Card mode="outlined" style={{ flex: 1, backgroundColor: colors.surface, borderColor: colors.outlineVariant, borderRadius: 18 }}
        onPress={() => open({ screen: 'resource', id: item.id, initial: item })} accessibilityLabel={item.title + ', ' + mad(item.daily_price) + ' par jour'}>
        <View style={{ borderTopLeftRadius: 18, borderTopRightRadius: 18, overflow: 'hidden' }}>
          <Photo path={item.photos[0]} icon={categoryIcons[item.category] || 'package-variant'} ratio={1.78} />
        </View>
        <View style={styles.cardContent}>
          <View style={ui.spread}>
            <Text variant="labelMedium" style={{ color: colors.onTertiaryContainer, backgroundColor: colors.tertiaryContainer,
              paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>{item.category}</Text>
            <Text variant="labelMedium" style={{ color: colors.onSurfaceVariant }}>{states[item.equipment_condition]}</Text>
          </View>
          <Text variant="titleMedium" style={{ fontWeight: '700' }}>{item.title}</Text>
          <View style={ui.spread}>
            <View style={[ui.row, { flexShrink: 1, gap: 4 }]}>
              <Icon source="map-marker-outline" size={16} color={colors.onSurfaceVariant} />
              <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant, flexShrink: 1 }}>{item.city}</Text>
            </View>
            <Text variant="titleMedium" style={{ color: colors.primary, fontWeight: '700' }}>{mad(item.daily_price)}
              <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}> / jour</Text>
            </Text>
          </View>
        </View>
      </Card>
      {toggle && <IconButton icon={localFavorites?.has(item.id) ? 'heart' : 'heart-outline'} mode="contained"
        containerColor={colors.surface} iconColor={colors.primary} style={styles.favorite}
        accessibilityLabel={localFavorites?.has(item.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}
        onPress={() => toggle(item.id)} />}
    </View>)}
  </View>;
}

export function Home() {
  const { call, online, explore, categories, go } = useApp();
  const { colors } = useTheme();
  const width = useContentWidth();
  const [query, setQuery] = useState('');
  const list = useLoad(() => catalogRequest(call, {}, 1, online));
  const search = () => explore({ q: query.trim() });
  const split = width >= 720;
  return <Page>
    <View style={[styles.hero, split && { flexDirection: 'row' }]}>
      <View style={[styles.heroBody, split ? { flex: 1.15, padding: 38 } : { padding: 20 }]}>
        <Text accessibilityRole="header" variant="headlineLarge" style={{ color: brand.onHero, fontWeight: '800', maxWidth: 500 }}>
          Le bon matériel,{'\n'}<Text variant="headlineLarge" style={{ color: brand.heroAccent, fontWeight: '800' }}>au bon moment.</Text>
        </Text>
        <Text variant="bodyLarge" style={{ color: brand.heroMuted, maxWidth: 420 }}>
          Louez du matériel auprès d’entreprises proches de vos projets.
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Searchbar value={query} onChangeText={setQuery} onSubmitEditing={search} placeholder="Que recherchez-vous ?"
            accessibilityLabel="Rechercher un équipement" clearAccessibilityLabel="Effacer la recherche"
            style={{ flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant }}
            inputStyle={{ color: colors.onSurface, minWidth: 0 }} iconColor={colors.primary} placeholderTextColor={colors.onSurfaceVariant} />
          <IconButton icon="arrow-right" mode="contained" containerColor={brand.heroAccent} iconColor={brand.hero}
            style={ui.iconTarget} accessibilityLabel="Lancer la recherche" onPress={search} />
        </View>
      </View>
      <Image source={require('../../server/demo/excavatrice.jpg')} accessible={false} contentFit="cover"
        contentPosition="center" style={split ? { flex: 1, minHeight: 320 } : { height: 170 }} />
    </View>
    <Section title="Catégories">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
        {categories.map((category) => <Chip key={category.id} icon={categoryIcons[category.name] || 'shape-outline'} mode="outlined"
          onPress={() => explore({ category_id: category.id })} style={{ backgroundColor: colors.surface, minHeight: 48, justifyContent: 'center' }}>
          {category.name}
        </Chip>)}
      </ScrollView>
    </Section>
    <Section title="Dernières annonces" action={<Button onPress={() => explore({})} icon="arrow-right" contentStyle={{ flexDirection: 'row-reverse' }}>{width < 620 ? 'Tout voir' : 'Voir le catalogue'}</Button>}>
      <Pending error={list.error} loading={list.loading} refresh={list.reload}>
        {list.data?.items.length ? <CatalogGrid items={list.data.items.slice(0, 6)} /> : undefined}
      </Pending>
    </Section>
    <Panel>
      <Text variant="titleMedium">Un besoin précis ?</Text>
      <Text variant="bodyMedium">Décrivez le matériel recherché et recevez des offres d’entreprises.</Text>
      <Button mode="outlined" style={{ alignSelf: 'flex-start' }} icon="clipboard-text-outline" onPress={() => go('publish')}>Décrire mon besoin</Button>
    </Panel>
  </Page>;
}

const conditionOptions = (['new', 'excellent', 'good', 'fair'] as Condition[]).map((value) => ({ value, label: states[value] }));

export function Catalog({ initial }: { initial: Filters }) {
  const { call, online, categories, requireCompany } = useApp();
  const { colors } = useTheme();
  const [filters, setFilters] = useState(initial);
  const [query, setQuery] = useState(initial.q || '');
  const [city, setCity] = useState(initial.city || '');
  const [category, setCategory] = useState(initial.category_id || 0);
  const [equipment, setEquipment] = useState<Condition | ''>(initial.condition || '');
  const [min, setMin] = useState(initial.min === undefined ? '' : String(initial.min / 100));
  const [max, setMax] = useState(initial.max === undefined ? '' : String(initial.max / 100));
  const [start, setStart] = useState(initial.start_date || '');
  const [end, setEnd] = useState(initial.end_date || '');
  const [count, setCount] = useState(initial.quantity ? String(initial.quantity) : '');
  const [sort, setSort] = useState<NonNullable<Filters['sort']>>(initial.sort || 'recent');
  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(1);
  const [formError, setFormError] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const list = useLoad(() => catalogRequest(call, filters, page, online), [filters, page]);
  useEffect(() => { void recentSearches().then(setRecent).catch(() => {}); }, [filters]);
  function apply(search = query) {
    if ((Boolean(start) !== Boolean(end)) || (start && (!validDates(start, end)))) {
      setFormError('Saisissez deux dates valides au format AAAA-MM-JJ.'); setExpanded(true); return;
    }
    if ((min && !Number.isFinite(amount(min))) || (max && !Number.isFinite(amount(max))) ||
      (min && max && amount(min) > amount(max)) || (count && !/^[1-9]\d{0,2}$|^1000$/.test(count))) {
      setFormError('Vérifiez les prix et la quantité.'); setExpanded(true); return;
    }
    setFormError('');
    setPage(1);
    const q = search.trim();
    setQuery(q);
    setFilters({ q, city: city.trim(), category_id: category || undefined, condition: equipment || undefined,
      min: min ? amount(min) : undefined, max: max ? amount(max) : undefined, start_date: start || undefined, end_date: end || undefined,
      quantity: count ? Number(count) : undefined, sort });
    void rememberSearch(q).then(recentSearches).then(setRecent).catch(() => {});
  }
  return <Page>
    <Title description="Trouvez du matériel disponible pour votre prochain projet.">Explorer</Title>
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Searchbar placeholder="Matériel, équipement…" value={query} onChangeText={setQuery} onSubmitEditing={() => apply()}
          clearAccessibilityLabel="Effacer la recherche" accessibilityLabel="Rechercher dans le catalogue"
          style={{ flex: 1 }} inputStyle={{ minWidth: 0 }} />
        <IconButton icon="magnify" mode="contained" style={ui.iconTarget} accessibilityLabel="Rechercher" onPress={() => apply()} />
      </View>
      <View style={ui.row}>
        <Button mode={expanded ? 'contained-tonal' : 'outlined'} icon="tune-variant" onPress={() => setExpanded(!expanded)}
          accessibilityState={{ expanded }}>Filtres et tri</Button>
        {filters.category_id ? <Chip onClose={() => { setCategory(0); setPage(1); setFilters({ ...filters, category_id: undefined }); }}
          closeIconAccessibilityLabel="Retirer le filtre de catégorie">
          {categories.find((item) => item.id === filters.category_id)?.name || 'Catégorie'}
        </Chip> : null}
      </View>
      {expanded && <Panel>
        <Field label="Ville" value={city} onChangeText={setCity} />
        <Select label="Catégorie" value={category} set={setCategory}
          options={[{ value: 0, label: 'Toutes les catégories' }, ...categories.map((item) => ({ value: item.id, label: item.name }))]} />
        <Select label="État" value={equipment} set={setEquipment} options={[{ value: '', label: 'Tous les états' }, ...conditionOptions]} />
        <Field label="Prix minimum (MAD / jour)" value={min} onChangeText={setMin} keyboardType="decimal-pad" />
        <Field label="Prix maximum (MAD / jour)" value={max} onChangeText={setMax} keyboardType="decimal-pad" />
        <Dates start={start} end={end} setStart={setStart} setEnd={setEnd} />
        <Field label="Quantité minimale" value={count} onChangeText={setCount} keyboardType="number-pad" />
        <Select label="Tri" value={sort} set={setSort}
          options={[{ value: 'recent', label: 'Plus récentes' }, { value: 'price_asc', label: 'Prix croissant' }, { value: 'price_desc', label: 'Prix décroissant' }]} />
        <Button mode="contained" onPress={() => apply()}>Appliquer</Button>
        <Button onPress={() => {
          setQuery(''); setCity(''); setCategory(0); setEquipment(''); setMin(''); setMax(''); setStart(''); setEnd('');
          setCount(''); setSort('recent'); setPage(1); setFilters({}); setFormError('');
        }}>Réinitialiser</Button>
      </Panel>}
      <ErrorLine error={formError} />
      {!filters.q && recent.length > 0 && <View style={ui.row}>
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>Recherches récentes</Text>
        {recent.map((search) => <Chip key={search} icon="history" style={{ minHeight: 48, justifyContent: 'center' }} onPress={() => apply(search)}>{search}</Chip>)}
      </View>}
    </View>
    <Pending error={list.error} loading={list.loading} refresh={list.reload}>
      {list.data && (list.data.items.length ? <CatalogGrid items={list.data.items} /> :
        <State icon="magnify" title="Aucune annonce correspondante"
          detail={online ? 'Modifiez vos filtres ou publiez votre besoin.' : 'Aucune annonce enregistrée ne correspond à ces critères.'}
          action={online && <Button mode="contained-tonal" onPress={() => requireCompany({ screen: 'needForm' })}>Publier un besoin</Button>} />)}
    </Pending>
    {(page > 1 || list.data?.hasMore) && <View style={ui.spread}>
      <Button disabled={page === 1 || list.loading} onPress={() => setPage(page - 1)} icon="chevron-left">Précédent</Button>
      <Text>Page {page}</Text>
      <Button disabled={!list.data?.hasMore || list.loading} onPress={() => setPage(page + 1)}>Suivant</Button>
    </View>}
  </Page>;
}

export function validDates(start: string, end: string, future = true) {
  if (![start, end].every((date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date)) return false;
  const days = (Date.parse(end) - Date.parse(start)) / 86400000;
  return days > 0 && days <= 365 && (!future || start >= today());
}

export function Dates({ start, end, setStart, setEnd }: {
  start: string; end: string; setStart: (value: string) => void; setEnd: (value: string) => void;
}) {
  return <View style={{ gap: 8 }}>
    <Field label="Début (AAAA-MM-JJ)" value={start} maxLength={10} onChangeText={setStart} placeholder={today()} />
    <Field label="Fin exclue (AAAA-MM-JJ)" value={end} maxLength={10} onChangeText={setEnd} placeholder={today(1)} />
  </View>;
}

export function ResourceDetails({ id, initial }: { id: number; initial?: Resource }) {
  const { call, user, online, open, feedback, requireCompany, refresh } = useApp();
  const { colors } = useTheme();
  const list = useLoad(async () => {
    if (online) {
      try {
        const item = await call<Resource>('/public/resources/' + id);
        void cachedResources([item], mediaUri).then(() => viewed(id)).catch(() => {});
        return item;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) void removeCachedResource(id).catch(() => {});
        if (!(error instanceof ApiError) || error.status) throw error;
      }
    }
    const item = await cachedResource(id);
    if (!item && !initial) throw new Error('Cette annonce n’a pas été téléchargée.');
    void viewed(id).catch(() => {});
    return item || initial!;
  }, [id], initial);
  const [current, setCurrent] = useState(0);
  const favorites = useFavorites();
  const action = useAction();
  const item = list.error ? undefined : list.data;
  const mine = user?.id === item?.owner_id;
  const canRent = !mine && user?.role !== 'admin';
  return <Page narrow>
    <Pending error={list.error} loading={list.loading} refresh={list.reload}>
      {item && <>
        <Title description={item.category + ' · ' + item.city}>{item.title}</Title>
        <View style={{ borderRadius: 20, overflow: 'hidden' }}>
          <Photo path={item.photos[current]} label={item.photos.length ? item.title + ', photo ' + (current + 1) : undefined} />
        </View>
        {item.photos.length > 1 && <View style={ui.spread}>
          <IconButton accessibilityLabel="Photo précédente" style={ui.iconTarget} icon="chevron-left" disabled={current === 0} onPress={() => setCurrent(current - 1)} />
          <Text>Photo {current + 1} sur {item.photos.length}</Text>
          <IconButton accessibilityLabel="Photo suivante" style={ui.iconTarget} icon="chevron-right" disabled={current >= item.photos.length - 1} onPress={() => setCurrent(current + 1)} />
        </View>}
        <View style={ui.spread}>
          <Text variant="headlineSmall" style={{ color: colors.primary, fontWeight: '700' }}>{mad(item.daily_price)} <Text variant="bodyMedium">/ jour / unité</Text></Text>
          <Status value={item.equipment_condition} />
        </View>
        {!online && <Text variant="bodyMedium">{offlineCopy}</Text>}
        <Text variant="bodyLarge">{item.description}</Text>
        <View style={ui.row}><Icon source="cube-outline" size={19} /><Text>{item.quantity} unité(s) au total</Text></View>
        <View style={ui.row}><Icon source="calendar-month-outline" size={19} /><Text style={{ flexShrink: 1 }}>{item.available_from && item.available_to
          ? 'Du ' + dateLabel(item.available_from) + ' au ' + dateLabel(item.available_to) + ' (fin exclue)' : 'Disponibilité selon les dates choisies'}</Text></View>
        <Button mode="outlined" icon="domain" onPress={() => open({ screen: 'company', id: item.owner_id })}>{item.company}</Button>
        {mine && <Button mode="contained-tonal" disabled={!online} onPress={() => open({ screen: 'resourceForm', item })}>Modifier mon annonce</Button>}
        {canRent && <Button mode="outlined" disabled={!online || action.busy}
          icon={favorites.data?.some((favorite) => favorite.id === id) ? 'heart' : 'heart-outline'}
          onPress={() => {
            if (!user) { requireCompany({ screen: 'resource', id, initial: item }); return; }
            void action.run(async () => {
              const active = favorites.data?.some((favorite) => favorite.id === id);
              await call('/resources/favorites/' + id, { method: active ? 'DELETE' : 'PUT' });
              refresh();
              feedback(active ? 'Retirée des favoris.' : 'Ajoutée aux favoris.');
            });
          }}>{favorites.data?.some((favorite) => favorite.id === id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}</Button>}
        {canRent && <ReservationForm item={item} />}
        {canRent && <ReportForm resourceId={id} />}
      </>}
    </Pending>
  </Page>;
}

function ReservationForm({ item }: { item: Resource }) {
  const { call, user, online, requireCompany, open, feedback, confirm } = useApp();
  const action = useAction();
  const [start, setStart] = useState(item.available_from && item.available_from > today() ? item.available_from : today());
  const [end, setEnd] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [quote, setQuote] = useState<{ quantity: number; days: number; daily_price: number }>();
  const days = validDates(start, end) ? (Date.parse(end) - Date.parse(start)) / 86400000 : 0;
  const qty = Number(quantity);
  const valid = days > 0 && Number.isInteger(qty) && qty >= 1 && qty <= item.quantity;
  return <Panel>
    <Text variant="titleLarge" accessibilityRole="header">Demander une réservation</Text>
    <Dates start={start} end={end} setStart={(value) => { setStart(value); setQuote(undefined); }}
      setEnd={(value) => { setEnd(value); setQuote(undefined); }} />
    <Field label="Quantité" value={quantity} keyboardType="number-pad" maxLength={4} onChangeText={setQuantity} />
    {valid && <Text variant="titleMedium">Total estimé · {mad((quote?.daily_price ?? item.daily_price) * days * qty)} pour {days} jour(s)</Text>}
    {quote && <Text accessibilityLiveRegion="polite">{quote.quantity} unité(s) disponible(s) sur cette période.</Text>}
    <ErrorLine error={action.error} />
    <Button mode="outlined" disabled={!valid || !online || action.busy} onPress={() => void action.run(async () => {
      setQuote(await call('/public/resources/' + item.id + '/availability?start_date=' + start + '&end_date=' + end));
    })}>Vérifier la disponibilité</Button>
    <Button mode="contained" loading={action.busy} disabled={!valid || !online || action.busy || (quote !== undefined && qty > quote.quantity)}
      onPress={() => {
        if (!user) { requireCompany({ screen: 'resource', id: item.id, initial: item }); return; }
        confirm('Envoyer la demande ?', dateLabel(start) + ' → ' + dateLabel(end) + ' (fin exclue) · ' + qty +
          ' unité(s) · ' + mad((quote?.daily_price ?? item.daily_price) * days * qty) + '. Le propriétaire devra confirmer la disponibilité.', () => void action.run(async () => {
          const result = await call<{ id: number }>('/reservations', { method: 'POST', data: {
            resource_id: item.id, start_date: start, end_date: end, quantity: qty, daily_price: quote?.daily_price ?? item.daily_price,
          } });
          feedback('Demande de réservation envoyée.');
          open({ screen: 'reservation', id: result.id });
        }), 'Envoyer');
      }}>Envoyer la demande</Button>
  </Panel>;
}

function ReportForm({ resourceId }: { resourceId: number }) {
  const { user, online, call, requireCompany, feedback } = useApp();
  const [shown, show] = useState(false);
  const [reason, setReason] = useState('');
  const action = useAction();
  if (!shown) return <Button icon="flag-outline" disabled={!online} onPress={() => user ? show(true) : requireCompany({ screen: 'resource', id: resourceId })}>Signaler l’annonce</Button>;
  return <Panel>
    <Text variant="titleMedium">Signaler l’annonce</Text>
    <Field label="Motif du signalement" value={reason} onChangeText={setReason} multiline maxLength={1000} />
    <ErrorLine error={action.error} />
    <View style={ui.row}>
      <Button onPress={() => show(false)}>Annuler</Button>
      <Button mode="contained" disabled={!online || action.busy || reason.trim().length < 5} onPress={() => void action.run(async () => {
        await call('/activity/reports', { method: 'POST', data: { resource_id: resourceId, reason } });
        feedback('Signalement transmis à la modération.');
        show(false); setReason('');
      })}>Envoyer le signalement</Button>
    </View>
  </Panel>;
}

function useFavorites() {
  const { call, user, online } = useApp();
  return useLoad(async () => {
    if (user?.role !== 'company') return [];
    const key = 'favorites:' + user.id;
    if (online) {
      try {
        const items = await call<Resource[]>('/resources/favorites');
        void writeCache(key, items).catch(() => {});
        void cachedResources(items, mediaUri).catch(() => {});
        return items;
      } catch (error) {
        if (!(error instanceof ApiError) || error.status) throw error;
      }
    }
    return await readCache<Resource[]>(key) || [];
  }, [user?.id]);
}

export function Favorites() {
  const { call, online, feedback, refresh } = useApp();
  const favorites = useFavorites();
  const action = useAction();
  return <Page>
    <Title description="Retrouvez les annonces que vous avez enregistrées.">Favoris</Title>
    <Pending error={favorites.error} loading={favorites.loading} empty="Aucune annonce en favori" refresh={favorites.reload}>
      {favorites.data?.length ? <CatalogGrid items={favorites.data} localFavorites={new Set(favorites.data.map((item) => item.id))}
        toggle={online && !action.busy ? (id) => void action.run(async () => {
          await call('/resources/favorites/' + id, { method: 'DELETE' });
          feedback('Retirée des favoris.');
          refresh();
        }) : undefined} /> : undefined}
    </Pending>
  </Page>;
}

export function Recent() {
  const list = useLoad(recentResources);
  return <Page><Title>Consultés récemment</Title>
    <Pending error={list.error} loading={list.loading} empty="Aucune annonce consultée" refresh={list.reload}>
      {list.data?.length ? <CatalogGrid items={list.data} /> : undefined}
    </Pending>
  </Page>;
}

export function CompanyDetails({ id }: { id: number }) {
  const { call } = useApp();
  const result = useLoad(() => call<Company>('/public/companies/' + id), [id]);
  const item = result.data;
  return <Page narrow>
    <Pending loading={result.loading} error={result.error} refresh={result.reload}>
      {item && <>
        {item.logo && <View style={{ width: 92, borderRadius: 16, overflow: 'hidden' }}><Photo path={item.logo} ratio={1} label={'Logo de ' + item.name} /></View>}
        <Title description={[item.sector, item.city].filter(Boolean).join(' · ')}>{item.name}</Title>
        {item.description && <Text variant="bodyLarge">{item.description}</Text>}
        {item.contact && <Panel><Text variant="titleMedium">Contact professionnel</Text><Text selectable>{item.contact}</Text></Panel>}
        <Section title="Avis">
          <Text>{item.rating ? Number(item.rating).toLocaleString('fr-MA', { maximumFractionDigits: 1 }) + ' / 5 · ' + item.review_count + ' avis' : 'Aucun avis pour le moment'}</Text>
          {item.reviews.map((review, i) => <Panel key={i}><Text variant="titleSmall">{review.author} · {review.rating} / 5</Text>
            <Text>{review.comment}</Text><Text variant="bodySmall">{dateLabel(review.created_at)}</Text></Panel>)}
        </Section>
      </>}
    </Pending>
  </Page>;
}

const styles = StyleSheet.create({
  hero: { backgroundColor: brand.hero, borderRadius: 24, overflow: 'hidden' },
  heroBody: { gap: 20, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -7 },
  cardContent: { padding: 18, gap: 10 },
  favorite: { position: 'absolute', top: 10, right: 10, width: 48, height: 48 },
});
