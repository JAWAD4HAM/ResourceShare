import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { IconButton, Text, useTheme } from 'react-native-paper';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useApp, useAction, useLoad } from './app-state';
import { dateLabel, today } from './theme';
import { Button, Entry, ErrorLine, Field, Page, Panel, Pending, Section, Title, ui } from './ui';
import type { Rental, Resource } from './types';

type Day = { date: string; quantity: number };
const monthStart = (date: string, shift = 0) => new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1 + shift, 1)).toISOString().slice(0, 10);
const daysOfMonth = (month: string) => (Date.parse(monthStart(month, 1)) - Date.parse(month)) / 86400000;
const weekdays = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di'];

export function AvailabilityCalendar({ item, selected, choose }: { item: Resource; selected?: string; choose?: (date: string) => void }) {
  const { call, online } = useApp();
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [month, setMonth] = useState(monthStart(selected || today()));
  const first = monthStart(month);
  const end = monthStart(month, 1);
  const calendar = useLoad(() => call<Day[]>('/public/resources/' + item.id + '/calendar?start_date=' + first + '&end_date=' + end), [item.id, month]);
  const cells = calendar.data?.filter((day) => day.date.startsWith(first.slice(0, 7)));
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  const compact = fontScale < 1.4 && width >= 430;
  return <Section title="Calendrier de disponibilité">
    <View style={ui.spread}>
      <IconButton icon="chevron-left" accessibilityLabel="Mois précédent" disabled={month <= monthStart(today())}
        style={ui.iconTarget} onPress={() => setMonth(monthStart(month, -1))} />
      <Text variant="titleMedium" style={{ textTransform: 'capitalize' }}>
        {new Intl.DateTimeFormat('fr-MA', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(first))}
      </Text>
      <IconButton icon="chevron-right" accessibilityLabel="Mois suivant" style={ui.iconTarget} onPress={() => setMonth(end)} />
    </View>
    {choose && <Text variant="bodySmall">Sélectionnez un premier jour disponible, puis indiquez la date de fin.</Text>}
    {!online ? <Text>Connectez-vous pour consulter les disponibilités actualisées.</Text> :
      <Pending loading={calendar.loading} error={calendar.error} refresh={calendar.reload}>
        {cells?.length === daysOfMonth(first) ? <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {compact && weekdays.map((day) => <View key={day} style={{ width: '14.2857%', alignItems: 'center', paddingBottom: 8 }}>
            <Text variant="labelMedium">{day}</Text></View>)}
          {compact && Array.from({ length: offset }, (_, i) => <View key={'empty-' + i} style={{ width: '14.2857%' }} />)}
          {cells.map((day) => {
            const available = day.quantity > 0;
            const active = selected === day.date;
            return <View key={day.date} style={{ width: compact ? '14.2857%' : '33.3333%', padding: 2 }}>
              <Pressable disabled={!choose || !available} accessibilityRole={choose ? 'button' : undefined}
                accessibilityState={{ selected: active, disabled: Boolean(choose) && !available }}
                accessibilityLabel={dateLabel(day.date) + ', ' + (available ? day.quantity + ' unité(s) disponible(s)' : 'indisponible')}
                onPress={() => choose?.(day.date)} style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', alignItems: 'center',
                  borderRadius: 8, backgroundColor: active || pressed ? colors.primary : available ? colors.primaryContainer : colors.surfaceVariant,
                  borderWidth: active ? 2 : 0, borderColor: colors.primary })}>
                <Text variant="labelLarge" style={{ color: active ? colors.onPrimary : available ? colors.onPrimaryContainer : colors.onSurfaceVariant }}>
                  {compact ? Number(day.date.slice(8)) : new Intl.DateTimeFormat('fr-MA', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(day.date))}
                </Text>
                <Text variant="labelSmall" style={{ color: active ? colors.onPrimary : available ? colors.onPrimaryContainer : colors.onSurfaceVariant }}>
                  {available ? day.quantity + ' disp.' : '—'}
                </Text>
              </Pressable>
            </View>;
          })}
        </View> : undefined}
      </Pending>}
    <Text variant="bodySmall">Le nombre indique le stock disponible. La disponibilité finale est vérifiée lors de la réservation.</Text>
  </Section>;
}

export function Messages() {
  const { call, open, user } = useApp();
  const list = useLoad(() => call<Rental[]>('/reservations'));
  return <Page>
    <Title description="Échangez avec vos partenaires à propos de vos locations.">Messagerie</Title>
    <Pending error={list.error} loading={list.loading} refresh={list.reload} empty="Aucune conversation. Les échanges sont liés à vos réservations.">
      {list.data?.length ? <View>{list.data.map((item) => <Entry key={item.id} icon="message-text-outline"
        title={user?.id === item.owner_id ? item.renter : item.owner} description={item.resource_title + ' · ' + dateLabel(item.start_date)}
        press={() => open({ screen: 'conversation', id: item.id })} />)}</View> : undefined}
    </Pending>
    <Button icon="refresh" onPress={list.reload}>Actualiser</Button>
  </Page>;
}

type Message = { id: number; sender_id: number; sender: string; body: string; created_at: string };
type MessagePage = { items: Message[]; hasMore: boolean };

export function Conversation({ id }: { id: number }) {
  const { call, user, online, open } = useApp();
  const { colors } = useTheme();
  const rental = useLoad(() => call<Rental>('/reservations/' + id), [id]);
  const messages = useLoad(() => call<MessagePage>('/reservations/' + id + '/messages'), [id]);
  const [older, setOlder] = useState<Message[]>([]);
  const [hasOlder, setHasOlder] = useState<boolean>();
  const [body, setBody] = useState('');
  const action = useAction();
  const reload = messages.reload;
  const latestReload = useRef(reload);
  latestReload.current = reload;
  useEffect(() => {
    if (!online) return;
    const timer = setInterval(() => latestReload.current(), 15_000);
    return () => clearInterval(timer);
  }, [online]);
  const latest = messages.data?.items || [];
  const previousLatest = useRef<Message[]>([]);
  useEffect(() => {
    if (!messages.data) return;
    const previous = previousLatest.current;
    const received = messages.data.items;
    if (previous.length && received.length && previous[0].id < received[0].id) {
      setOlder((items) => [...items, ...previous.filter((message) => message.id < received[0].id)]);
    }
    previousLatest.current = received;
  }, [messages.data]);
  const all = Array.from(new Map([...older, ...latest].map((m) => [m.id, m])).values()).sort((a, b) => a.id - b.id);
  const partner = rental.data && (rental.data.owner_id === user?.id ? rental.data.renter : rental.data.owner);
  const more = hasOlder ?? messages.data?.hasMore;
  return <Page narrow>
    <Title description={rental.data?.resource_title}>{partner || 'Conversation'}</Title>
    <View style={ui.spread}>
      <Button icon="clipboard-text-outline" onPress={() => open({ screen: 'reservation', id })}>Voir la réservation</Button>
      <Button icon="refresh" disabled={!online || messages.loading} onPress={reload}>Actualiser</Button>
    </View>
    <Pending loading={messages.loading} error={messages.error} refresh={reload}>
      {messages.data && <View style={ui.stack}>
        {more && all.length > 0 && <Button disabled={!online || action.busy} onPress={() => void action.run(async () => {
          const previous = await call<MessagePage>('/reservations/' + id + '/messages?before=' + all[0].id);
          setOlder((items) => [...previous.items, ...items]); setHasOlder(previous.hasMore);
        })}>Messages précédents</Button>}
        {all.length === 0 && <Text>Aucun message pour le moment. Démarrez la conversation.</Text>}
        {all.map((message) => {
          const mine = message.sender_id === user?.id;
          return <View key={message.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '90%', padding: 12, gap: 6,
            borderRadius: 14, backgroundColor: mine ? colors.primaryContainer : colors.surfaceVariant }}>
            <Text variant="labelSmall" style={{ color: mine ? colors.onPrimaryContainer : colors.onSurfaceVariant }}>
              {mine ? 'Vous' : message.sender} · {message.created_at.slice(0, 16).replace('T', ' ')}
            </Text>
            <Text style={{ color: mine ? colors.onPrimaryContainer : colors.onSurface }}>{message.body}</Text>
          </View>;
        })}
      </View>}
    </Pending>
    <Field label="Votre message" multiline value={body} onChangeText={setBody} maxLength={2000} />
    <ErrorLine error={action.error || rental.error} />
    <Button mode="contained" icon="send-outline" loading={action.busy} disabled={!online || action.busy || !body.trim() || !rental.data}
      onPress={() => void action.run(async () => {
        await call('/reservations/' + id + '/messages', { method: 'POST', data: { body } });
        setBody(''); reload();
      })}>Envoyer</Button>
  </Page>;
}

type PDF = { filename: string; base64: string };
async function savePDF(pdf: PDF) {
  if (Platform.OS === 'web') {
    const bytes = Uint8Array.from(atob(pdf.base64), (char) => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url; link.download = pdf.filename;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } else {
    const file = new File(Paths.cache, pdf.filename);
    file.create({ overwrite: true });
    file.write(pdf.base64, { encoding: 'base64' });
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
  }
}

export function RentalDocuments({ item }: { item: Rental }) {
  const { call, online, feedback } = useApp();
  const action = useAction();
  const contract = Boolean(item.has_contract) || ['confirmed', 'in_progress', 'returned', 'completed'].includes(item.status);
  const invoice = item.status === 'completed';
  const download = (kind: 'contract' | 'invoice') => void action.run(async () => {
    await savePDF(await call<PDF>('/reservations/' + item.id + '/documents/' + kind));
    feedback('Document prêt.');
  });
  return <Panel>
    <Text variant="titleMedium" accessibilityRole="header">Documents de location</Text>
    <Text variant="bodyMedium">Contrat disponible après confirmation. Facture disponible après clôture.</Text>
    <View style={ui.row}>
      <Button mode="outlined" icon="file-pdf-box" disabled={!online || action.busy || !contract} onPress={() => download('contract')}>Contrat PDF</Button>
      <Button mode="outlined" icon="file-download-outline" disabled={!online || action.busy || !invoice} onPress={() => download('invoice')}>Facture PDF</Button>
    </View>
    <ErrorLine error={action.error} />
  </Panel>;
}
