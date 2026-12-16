import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { DependencyList } from 'react';
import { ApiError, type Request } from './api';
import type { Category, Filters, Route, Tab, User } from './types';

export type Preference = 'system' | 'light' | 'dark';
export type AppState = {
  user: User | null; online: boolean; categories: Category[]; preference: Preference; sync: number;
  call: <T>(path: string, request?: Request) => Promise<T>;
  open: (route: Route, replace?: boolean) => void; back: () => void; go: (tab: Tab) => void; explore: (filters: Filters) => void;
  requireCompany: (route: Route) => void; authenticate: (token: string, user: User, next?: Route) => Promise<void>;
  logout: () => Promise<void>; setUser: (user: User) => void; setPreference: (value: Preference) => void;
  feedback: (message: string) => void; refresh: () => void; checkConnection: () => Promise<void>;
  confirm: (title: string, description: string, accept: () => void, label?: string) => void;
};

export const AppContext = createContext<AppState>(null!);
export const useApp = () => useContext(AppContext);

export function useLoad<T>(task: () => Promise<T>, dependencies: DependencyList = [], initial?: T) {
  const { sync, online } = useApp();
  const [local, reload] = useState(0);
  const [data, setData] = useState<T | undefined>(initial);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!initial);
  const current = useRef(task);
  current.current = task;
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    current.current().then((result) => {
      if (live) setData(result);
    }, (failure: Error) => {
      if (live) setError(failure.message);
    }).finally(() => {
      if (live) setLoading(false);
    });
    return () => { live = false; };
  // The caller supplies changes that should refetch this view.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync, local, online, ...dependencies]);

  return { data, error, loading, reload: () => reload((n) => n + 1) };
}

export function useAction() {
  const { feedback } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [field, setField] = useState<string>();
  const locked = useRef(false);
  async function run(work: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    setField(undefined);
    try {
      await work();
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'Une erreur est survenue.';
      setError(message);
      feedback(message);
      if (failure instanceof ApiError) setField(failure.field);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return { run, busy, error, field };
}
