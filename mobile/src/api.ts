import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import * as ImagePicker from 'expo-image-picker';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { User } from './types';
declare const process: { env: { EXPO_PUBLIC_API_URL?: string } };

const base = (process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000')).replace(/\/$/, '');
export const mediaUri = (path: string) => base + path + (path.startsWith('/demo/') && path.endsWith('.jpg') ? '?v=photos-real-v1' : '');
export class ApiError extends Error {
  constructor(message: string, public status = 0, public field?: string) {
    super(message);
  }
}
export type Request = { method?: string; data?: unknown; body?: Blob };
export async function api<T>(path: string, request: Request = {}, token?: string): Promise<T> {
  const method = request.method || 'GET';
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (request.body || request.data !== undefined) headers['Content-Type'] = request.body ? 'application/octet-stream' : 'application/json';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), request.body ? 35_000 : 12_000);
  try {
    const response = await (request.body ? expoFetch : fetch)(base + '/api' + path, { method, headers, signal: controller.signal,
      body: request.body || (request.data === undefined ? undefined : JSON.stringify(request.data)) });
    if (response.status === 204) return undefined as T;
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(payload?.error || 'Le service est momentanément indisponible.', response.status, payload?.field);
    return payload as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(method === 'GET' ? 'Le serveur est inaccessible. Vérifiez votre connexion.' :
      'Connexion interrompue. Vérifiez l’état de l’opération avant de réessayer.');
  } finally {
    clearTimeout(timeout);
  }
}

const key = 'resourceshare.session';
type StoredSession = { token: string; user: User };
export async function readToken(): Promise<StoredSession | null> {
  if (Platform.OS === 'web') return null;
  const raw = await SecureStore.getItemAsync(key);
  return raw ? JSON.parse(raw) as StoredSession : null;
}
export function writeToken(session: StoredSession | null) {
  if (Platform.OS === 'web') return Promise.resolve();
  if (!session) return SecureStore.deleteItemAsync(key);
  const { id, role, name, company } = session.user;
  const user = { id, role, name, company, email: '', sector: null, city: null, description: null, contact: null, logo: null };
  return SecureStore.setItemAsync(key, JSON.stringify({ token: session.token, user }),
    { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}

export async function choosePhoto() {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], quality: 0.82, preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (result.canceled) return undefined;
  const asset = result.assets[0];
  const file = Platform.OS === 'web' ? asset.file : new File(asset.uri);
  if (!file || file.size > 10 * 1024 * 1024) throw new ApiError('Sélectionnez une photo de moins de 10 Mo.', 422);
  return file as Blob;
}
