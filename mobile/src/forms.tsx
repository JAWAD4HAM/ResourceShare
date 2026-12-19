import { useState } from 'react';
import { View } from 'react-native';
import { Icon, IconButton, Text, TextInput, useTheme } from 'react-native-paper';
import { choosePhoto } from './api';
import { useAction, useApp, useLoad } from './app-state';
import { Dates, validDates } from './catalog';
import { mad, shape, states } from './theme';
import type { Condition, Need, Resource, Route, User } from './types';
import { BrandMark, Button, amount, Entry, ErrorLine, Field, Page, Panel, Pending, Photo, Select, Status, Title, WorkspaceHeader, ui,
  useContentWidth } from './ui';

export function SignIn({ register, next }: { register?: boolean; next?: Route }) {
  const { call, authenticate, online } = useApp();
  const [create, setCreate] = useState(Boolean(register));
  const [email, setEmail] = useState('');
  const [secret, setSecret] = useState('');
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [visible, show] = useState(false);
  const action = useAction();
  return <Page narrow>
    <View style={ui.form}>
      <Panel>
        <View style={[ui.row, { paddingBottom: 10 }]}><BrandMark /><Text variant="titleMedium">ResourceShare</Text></View>
        <Title description={create ? 'Créez un compte pour louer et partager du matériel professionnel.' : 'Accédez à votre espace ResourceShare.'}>
          {create ? 'Créer un compte entreprise' : 'Se connecter'}
        </Title>
        {create && <>
          <Field label="Nom complet" value={name} onChangeText={setName} maxLength={100} autoCapitalize="words" error={action.field === 'name'} />
          <Field label="Nom de l’entreprise" value={company} onChangeText={setCompany} maxLength={120} error={action.field === 'company'} />
        </>}
        <Field label="Adresse e-mail" autoComplete="email" keyboardType="email-address" autoCapitalize="none" maxLength={254}
          value={email} onChangeText={setEmail} error={action.field === 'email'} />
        <Field label="Mot de passe" secureTextEntry={!visible} autoComplete={create ? 'new-password' : 'current-password'}
          autoCapitalize="none" value={secret} onChangeText={setSecret} maxLength={128} error={action.field === 'password'}
          right={<TextInput.Icon icon={visible ? 'eye-off-outline' : 'eye-outline'}
            accessibilityLabel={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} onPress={() => show(!visible)} />} />
        {create && <Text variant="bodySmall">12 caractères minimum.</Text>}
        <ErrorLine error={action.error} />
        <Button mode="contained" disabled={!online || action.busy || !email || !secret || (create && (name.trim().length < 2 || company.trim().length < 2 || secret.length < 12))}
          loading={action.busy} onPress={() => void action.run(async () => {
            const result = await call<{ token: string; user: User }>(create ? '/auth/register' : '/auth/login', {
              method: 'POST', data: create ? { email, password: secret, name, company } : { email, password: secret },
            });
            await authenticate(result.token, result.user, next);
          })}>{create ? 'Créer mon compte' : 'Me connecter'}</Button>
        <Button onPress={() => setCreate(!create)}>{create ? 'J’ai déjà un compte' : 'Créer un compte entreprise'}</Button>
      </Panel>
    </View>
  </Page>;
}

export function Publication() {
  const { requireCompany, online } = useApp();
  const wide = useContentWidth() >= 650;
  const { colors } = useTheme();
  return <Page>
    <Title description="Mettez du matériel à disposition ou recherchez un équipement.">Publier</Title>
    <View style={[ui.section, wide && { flexDirection: 'row', alignItems: 'flex-start' }]}>
      <View style={wide && { flex: 1 }}><Panel>
        <View style={{ width: 60, height: 60, borderRadius: shape.control, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' }}>
          <Icon source="package-variant-closed" size={30} color={colors.onPrimaryContainer} />
        </View>
        <Text variant="titleLarge">Une ressource à louer</Text>
        <Text>Ajoutez votre équipement, ses photos, son tarif et ses disponibilités au catalogue.</Text>
        <Button mode="contained" icon="plus" disabled={!online} onPress={() => requireCompany({ screen: 'resourceForm' })}>Publier une ressource</Button>
      </Panel></View>
      <View style={wide && { flex: 1 }}><Panel>
        <View style={{ width: 60, height: 60, borderRadius: shape.control, backgroundColor: colors.tertiaryContainer, alignItems: 'center', justifyContent: 'center' }}>
          <Icon source="clipboard-search-outline" size={30} color={colors.onTertiaryContainer} />
        </View>
        <Text variant="titleLarge">Un besoin de matériel</Text>
        <Text>Indiquez les dates et le budget de la location pour recevoir des offres.</Text>
        <Button mode="outlined" icon="clipboard-text-outline" disabled={!online} onPress={() => requireCompany({ screen: 'needForm' })}>Publier un besoin</Button>
      </Panel></View>
    </View>
  </Page>;
}

function PhotoPicker({ images, set, limit, label }: { images: string[]; set: (paths: string[]) => void; limit: number; label: string }) {
  const { call, online } = useApp();
  const action = useAction();
  return <View style={ui.stack}>
    <View style={ui.row}>
      {images.map((path, index) => <View key={index} style={{ width: 86 }}>
        <View style={{ borderRadius: 12, overflow: 'hidden' }}><Photo path={path} ratio={1} label={label + ' ' + (index + 1)} /></View>
        <IconButton icon="close" style={ui.iconTarget} accessibilityLabel={'Retirer la photo ' + (index + 1)}
          onPress={() => set(images.filter((_, i) => i !== index))} />
      </View>)}
    </View>
    {images.length < limit && <Button mode="outlined" icon="image-plus" loading={action.busy} disabled={!online || action.busy}
      onPress={() => void action.run(async () => {
        const file = await choosePhoto();
        if (!file) return;
        const uploaded = await call<{ path: string }>('/uploads', { method: 'POST', body: file });
        set([...images, uploaded.path]);
      })}>{label}</Button>}
    <ErrorLine error={action.error} />
  </View>;
}

export function ResourceForm({ item }: { item?: Resource }) {
  const { call, categories, online, feedback, back, open, refresh } = useApp();
  const [title, setTitle] = useState(item?.title || '');
  const [description, setDescription] = useState(item?.description || '');
  const [category, setCategory] = useState(item?.category_id);
  const [city, setCity] = useState(item?.city || '');
  const [price, setPrice] = useState(item ? String(item.daily_price / 100) : '');
  const [quantity, setQuantity] = useState(item ? String(item.quantity) : '1');
  const [equipment, setEquipment] = useState<Condition>(item?.equipment_condition || 'excellent');
  const [start, setStart] = useState(item?.available_from || '');
  const [end, setEnd] = useState(item?.available_to || '');
  const [images, setImages] = useState(item?.photos || []);
  const [localError, setLocalError] = useState('');
  const action = useAction();
  const categoryChoices = categories.map(({ id, name }) => ({ value: id, label: name }));
  if (item && !categories.some(({ id }) => id === item.category_id)) categoryChoices.push({ value: item.category_id, label: item.category });
  return <Page narrow>
    <Title>{item ? 'Modifier la ressource' : 'Publier une ressource'}</Title>
    <View style={ui.form}>
      <Field label="Titre de l’annonce" value={title} onChangeText={setTitle} maxLength={120} error={action.field === 'title'} />
      <Field label="Description" value={description} onChangeText={setDescription} multiline maxLength={3000} error={action.field === 'description'} />
      <Select label="Catégorie" value={category} set={setCategory} options={categoryChoices} />
      <Field label="Ville" value={city} onChangeText={setCity} maxLength={100} error={action.field === 'city'} />
      <Field label="Prix par jour (MAD)" keyboardType="decimal-pad" value={price} onChangeText={setPrice} error={action.field === 'daily_price'} />
      <Field label="Quantité totale" keyboardType="number-pad" value={quantity} onChangeText={setQuantity} maxLength={4} error={action.field === 'quantity'} />
      <Select label="État du matériel" value={equipment} set={setEquipment}
        options={(['new', 'excellent', 'good', 'fair'] as const).map((value) => ({ value, label: states[value] }))} />
      <Text variant="titleMedium">Période de disponibilité</Text>
      <Text variant="bodySmall">Facultatif. Laissez les deux dates vides pour publier sans période fixe.</Text>
      <Dates start={start} end={end} setStart={setStart} setEnd={setEnd} />
      <Text variant="titleMedium">Photographies</Text>
      <PhotoPicker images={images} set={setImages} limit={6} label="Ajouter une photo" />
      <ErrorLine error={localError || action.error} />
      <Button mode="contained" disabled={!online || action.busy} loading={action.busy} onPress={() => {
        const cents = amount(price);
        const qty = Number(quantity);
        if (!category || title.trim().length < 3 || description.trim().length < 3 || city.trim().length < 2 ||
          !Number.isFinite(cents) || cents < 1 || cents > 100000000 || !Number.isInteger(qty) || qty < 1 || qty > 1000) {
          setLocalError('Vérifiez le titre, la description, la catégorie, la ville, le prix et la quantité (1 à 1 000).'); return;
        }
        if ((start || end) && (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start >= end)) {
          setLocalError('Indiquez une période de disponibilité valide ou laissez les deux dates vides.'); return;
        }
        setLocalError('');
        void action.run(async () => {
          const saved = await call<{ id: number }>(item ? '/resources/' + item.id : '/resources', {
            method: item ? 'PUT' : 'POST', data: {
              title, description, category_id: category, city, daily_price: cents, quantity: qty, equipment_condition: equipment,
              photos: images, available_from: start || null, available_to: end || null,
            },
          });
          feedback(item ? 'Annonce mise à jour.' : 'Ressource publiée.');
          refresh();
          if (item) back();
          else open({ screen: 'resource', id: saved.id }, true);
        });
      }}>{item ? 'Enregistrer' : 'Publier la ressource'}</Button>
    </View>
  </Page>;
}

export function NeedForm({ item }: { item?: Need }) {
  const { call, categories, online, feedback, back, open, refresh, confirm } = useApp();
  const [title, setTitle] = useState(item?.title || '');
  const [description, setDescription] = useState(item?.description || '');
  const [category, setCategory] = useState(item?.category_id);
  const [city, setCity] = useState(item?.city || '');
  const [budget, setBudget] = useState(item ? String(item.max_budget / 100) : '');
  const [quantity, setQuantity] = useState(item ? String(item.quantity) : '1');
  const [start, setStart] = useState(item?.start_date || '');
  const [end, setEnd] = useState(item?.end_date || '');
  const [localError, setLocalError] = useState('');
  const action = useAction();
  const categoryChoices = categories.map(({ id, name }) => ({ value: id, label: name }));
  if (item && !categories.some(({ id }) => id === item.category_id)) categoryChoices.push({ value: item.category_id, label: item.category });
  function submit() {
    const cents = amount(budget);
    const qty = Number(quantity);
    if (!category || title.trim().length < 3 || description.trim().length < 3 || city.trim().length < 2 ||
      !Number.isFinite(cents) || cents < 1 || cents > 100000000 || !Number.isInteger(qty) || qty < 1 || qty > 1000 || !validDates(start, end)) {
      setLocalError('Renseignez le titre, la description, la catégorie, la ville, le budget, la quantité et les dates.'); return;
    }
    setLocalError('');
    const save = () => void action.run(async () => {
      const saved = await call<{ id: number }>(item ? '/needs/' + item.id : '/needs', {
        method: item ? 'PUT' : 'POST', data: { title, description, category_id: category, city, max_budget: cents,
          quantity: qty, start_date: start, end_date: end },
      });
      feedback(item ? 'Besoin mis à jour.' : 'Besoin publié.');
      refresh();
      if (item) back();
      else open({ screen: 'need', id: saved.id }, true);
    });
    if (item) confirm('Modifier ce besoin ?', 'Si vous modifiez le besoin, les offres en attente seront refusées.', save, 'Enregistrer');
    else save();
  }
  return <Page narrow>
    <Title>{item ? 'Modifier le besoin' : 'Publier un besoin'}</Title>
    <View style={ui.form}>
      <Field label="Matériel recherché" value={title} onChangeText={setTitle} maxLength={120} />
      <Field label="Description du besoin" value={description} onChangeText={setDescription} maxLength={3000} multiline />
      <Select label="Catégorie" value={category} set={setCategory} options={categoryChoices} />
      <Field label="Ville souhaitée" value={city} onChangeText={setCity} maxLength={100} />
      <Field label="Quantité nécessaire" value={quantity} keyboardType="number-pad" onChangeText={setQuantity} maxLength={4} />
      <Dates start={start} end={end} setStart={setStart} setEnd={setEnd} />
      <Field label="Budget total maximum (MAD)" value={budget} keyboardType="decimal-pad" onChangeText={setBudget} />
      <ErrorLine error={localError || action.error} />
      <Button mode="contained" disabled={!online || action.busy} loading={action.busy} onPress={submit}>{item ? 'Enregistrer' : 'Publier le besoin'}</Button>
    </View>
  </Page>;
}

export function MyResources() {
  const { call, online, open, confirm, refresh, feedback } = useApp();
  const { colors } = useTheme();
  const list = useLoad(() => call<Resource[]>('/resources/mine'));
  const action = useAction();
  return <Page narrow>
    <Title>Mes annonces</Title>
    <Button mode="contained" icon="plus" style={{ alignSelf: 'flex-start' }} disabled={!online}
      onPress={() => open({ screen: 'resourceForm' })}>Nouvelle ressource</Button>
    <Pending error={list.error} loading={list.loading} refresh={list.reload} empty="Vous n’avez pas encore publié d’annonce">
      {list.data?.length ? <View style={ui.stack}>{list.data.map((item) => <Panel key={item.id}>
        <View style={[ui.row, { alignItems: 'flex-start', flexWrap: 'nowrap', gap: 12 }]}>
          <View style={{ width: 68, borderRadius: 10, overflow: 'hidden' }}><Photo path={item.photos[0]} ratio={1} /></View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="titleMedium" >{item.title}</Text>
            <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>{mad(item.daily_price)} / jour · {item.quantity} unité(s)</Text>
            <Status value={item.status} />
          </View>
        </View>
        <Button mode="outlined" icon="wrench-outline" onPress={() => open({ screen: 'maintenance', id: item.id })}>Maintenance</Button>
        {['published', 'archived'].includes(item.status) && <View style={ui.row}>
          <Button disabled={!online || action.busy} onPress={() => open({ screen: 'resourceForm', item })}>Modifier</Button>
          <Button disabled={!online || action.busy} onPress={() => confirm(item.status === 'published' ? 'Archiver l’annonce ?' : 'Republier l’annonce ?',
            item.status === 'published' ? 'L’annonce sera retirée du catalogue. Les locations restent dans l’historique.' : 'L’annonce sera visible dans le catalogue.',
            () => void action.run(async () => {
              await call('/resources/' + item.id + '/status', { method: 'PATCH', data: { status: item.status === 'published' ? 'archived' : 'published' } });
              feedback(item.status === 'published' ? 'Annonce archivée.' : 'Annonce republiée.');
              refresh();
            }))}>{item.status === 'published' ? 'Archiver' : 'Republier'}</Button>
        </View>}
      </Panel>)}</View> : undefined}
    </Pending>
  </Page>;
}

export function Profile() {
  const { user, online, open, logout, confirm, preference, setPreference } = useApp();
  const action = useAction();
  return <Page narrow>
    {user ? <WorkspaceHeader title={user.name} context={user.company || undefined} icon="account-circle-outline" /> : <Title>Profil</Title>}
    {user ? <>
      <View>
        <Entry icon="account-circle-outline" title="Compte et entreprise" description="Coordonnées, présentation et logo"
          press={() => open({ screen: 'profileEdit' })} />
        <Entry icon="key-outline" title="Modifier le mot de passe" press={() => open({ screen: 'password' })} />
        <Entry icon="package-variant" title="Mes annonces" press={() => open({ screen: 'myResources' })} />
        <Entry icon="heart-outline" title="Favoris" press={() => open({ screen: 'favorites' })} />
        <Entry icon="history" title="Consultés récemment" press={() => open({ screen: 'recent' })} />
      </View>
      <ErrorLine error={action.error} />
      <Button mode="outlined" icon="logout" disabled={!online || action.busy} onPress={() =>
        confirm('Se déconnecter ?', 'Vous pourrez continuer à consulter le catalogue public.', () => void action.run(logout), 'Me déconnecter')}>
        Se déconnecter
      </Button>
      {!online && <Text variant="bodySmall">Reconnectez-vous au réseau pour fermer votre session.</Text>}
    </> : <>
      <Text variant="bodyLarge">Connectez-vous pour gérer vos ressources et suivre vos demandes.</Text>
      <Button mode="contained" icon="login" disabled={!online} onPress={() => open({ screen: 'auth' })}>Se connecter</Button>
      <Button mode="outlined" disabled={!online} onPress={() => open({ screen: 'auth', register: true })}>Créer un compte entreprise</Button>
      <Entry icon="history" title="Consultés récemment" press={() => open({ screen: 'recent' })} />
    </>}
    <Select label="Apparence" value={preference} set={setPreference} options={[
      { value: 'system', label: 'Système' }, { value: 'light', label: 'Claire' }, { value: 'dark', label: 'Sombre' },
    ]} />
  </Page>;
}

export function EditProfile() {
  const { user, setUser, call, online, feedback } = useApp();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [company, setCompany] = useState(user?.company || '');
  const [sector, setSector] = useState(user?.sector || '');
  const [city, setCity] = useState(user?.city || '');
  const [desc, setDesc] = useState(user?.description || '');
  const [contact, setContact] = useState(user?.contact || '');
  const [logo, setLogo] = useState(user?.logo ? [user.logo] : []);
  const account = useAction();
  const business = useAction();
  return <Page narrow>
    <Title>Compte et entreprise</Title>
    <Panel>
      <Text variant="titleLarge">Informations du compte</Text>
      <Text variant="bodySmall">Ces coordonnées sont privées.</Text>
      <Field label="Nom complet" value={name} onChangeText={setName} maxLength={100} />
      <Field label="Adresse e-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" maxLength={254} />
      <ErrorLine error={account.error} />
      <Button mode="contained" loading={account.busy} disabled={!online || account.busy} onPress={() => void account.run(async () => {
        setUser(await call('/auth/me', { method: 'PATCH', data: { name, email } }));
        feedback('Compte mis à jour.');
      })}>Enregistrer le compte</Button>
    </Panel>
    <Panel>
      <Text variant="titleLarge">Profil public de l’entreprise</Text>
      <Text variant="bodySmall">Les informations ci-dessous sont visibles dans le catalogue public.</Text>
      <Field label="Nom de l’entreprise" value={company} onChangeText={setCompany} maxLength={120} />
      <Field label="Secteur d’activité" value={sector} onChangeText={setSector} maxLength={100} />
      <Field label="Ville" value={city} onChangeText={setCity} maxLength={100} />
      <Field label="Présentation" value={desc} onChangeText={setDesc} maxLength={3000} multiline />
      <Field label="Coordonnées publiques" value={contact} onChangeText={setContact} maxLength={150} />
      <PhotoPicker images={logo} set={setLogo} limit={1} label="Ajouter un logo" />
      <ErrorLine error={business.error} />
      <Button mode="contained" loading={business.busy} disabled={!online || business.busy} onPress={() => void business.run(async () => {
        setUser(await call('/auth/company', { method: 'PUT', data: { name: company, sector, city, description: desc, contact, logo: logo[0] || null } }));
        feedback('Profil public mis à jour.');
      })}>Enregistrer le profil public</Button>
    </Panel>
  </Page>;
}

export function PasswordForm() {
  const { call, online, feedback, back } = useApp();
  const [current, setCurrent] = useState('');
  const [secret, setSecret] = useState('');
  const action = useAction();
  return <Page narrow>
    <Title>Modifier le mot de passe</Title>
    <Field label="Mot de passe actuel" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" maxLength={128} />
    <Field label="Nouveau mot de passe" value={secret} onChangeText={setSecret} secureTextEntry autoComplete="new-password" maxLength={128} />
    <Text variant="bodySmall">12 caractères minimum. Les autres sessions seront fermées.</Text>
    <ErrorLine error={action.error} />
    <Button mode="contained" loading={action.busy} disabled={!online || action.busy || !current || secret.length < 12}
      onPress={() => void action.run(async () => {
        await call('/auth/password', { method: 'POST', data: { current, password: secret } });
        feedback('Mot de passe modifié.');
        back();
      })}>Enregistrer le mot de passe</Button>
  </Page>;
}
