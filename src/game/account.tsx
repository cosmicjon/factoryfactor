// Provedor de sessão. Só um componente vive aqui, para o Fast Refresh
// preservar o estado da fábrica quando este arquivo é editado.
//
// O contrato, o store local e o hook estão em accountStore.ts — é lá que o
// Bolt troca a implementação local pela do Supabase Auth.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  ANONYMOUS,
  AccountContext,
  defaultAccountStore,
  type Account,
  type AccountContextValue,
  type AccountStore,
} from './accountStore';

export function AccountProvider({
  children,
  store = defaultAccountStore,
}: {
  children: ReactNode;
  /** Injetável: o Bolt passa a implementação Supabase por aqui. */
  store?: AccountStore;
}) {
  const [account, setAccount] = useState<Account>(ANONYMOUS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    store
      .current()
      .then((a) => vivo && setAccount(a))
      .catch(() => vivo && setAccount(ANONYMOUS))
      .finally(() => vivo && setLoading(false));
    const cancelar = store.subscribe((a) => vivo && setAccount(a));
    return () => {
      vivo = false;
      cancelar();
    };
  }, [store]);

  const run = useCallback(async (fn: () => Promise<unknown>, fallback: string) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : fallback);
    }
  }, []);

  const value = useMemo<AccountContextValue>(
    () => ({
      account,
      loading,
      store,
      error,
      signIn: (email, password) =>
        run(() => store.signIn(email, password), 'Não foi possível entrar.'),
      signUp: (email, password, displayName) =>
        run(() => store.signUp(email, password, displayName), 'Não foi possível criar a conta.'),
      signOut: () => run(() => store.signOut(), 'Não foi possível sair.'),
    }),
    [account, loading, store, error, run],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}
