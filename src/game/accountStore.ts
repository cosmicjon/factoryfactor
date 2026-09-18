// Conta do jogador e plano de assinatura.
//
// ================== PONTO DE TROCA PARA O BOLT ==================
// Este arquivo é a ÚNICA porta entre o jogo e a autenticação. Hoje ele guarda
// a sessão no navegador para o jogo rodar sem backend. Ao ligar o Bolt
// Database, substitua o corpo de `LocalAccountStore` por Supabase Auth:
//
//   signIn  -> supabase.auth.signInWithPassword / signInWithOtp
//   signOut -> supabase.auth.signOut
//   session -> supabase.auth.onAuthStateChange
//   plan    -> SELECT plan FROM profiles WHERE id = auth.uid()
//
// A interface `AccountStore` e o hook `useAccount` NÃO mudam. Nenhum
// componente do jogo importa Supabase diretamente.
// ================================================================

import { createContext, useContext } from 'react';

/** Plano do jogador. Só existem dois, de propósito. */
export type Plan = 'gratuito' | 'assinante';

export interface Account {
  userId: string | null;
  email: string | null;
  displayName: string | null;
  plan: Plan;
}

export const ANONYMOUS: Account = {
  userId: null,
  email: null,
  displayName: null,
  plan: 'gratuito',
};

export interface AccountStore {
  /** Lê a sessão atual. Null quando ninguém entrou. */
  current(): Promise<Account>;
  signIn(email: string, password: string): Promise<Account>;
  signUp(email: string, password: string, displayName: string): Promise<Account>;
  signOut(): Promise<void>;
  /** Avisa quando a sessão ou o plano mudam. Devolve o cancelador. */
  subscribe(handler: (account: Account) => void): () => void;
}

const STORAGE_KEY = 'factoryfactor:account';

/**
 * Implementação local: sessão no navegador, sem servidor.
 *
 * Serve para desenvolver e para o jogo funcionar antes do backend existir.
 * Não valida senha — não há o que validar sem servidor. Nunca use isto para
 * decidir cobrança: o plano aqui é uma preferência local, não uma assinatura.
 */
export class LocalAccountStore implements AccountStore {
  private handlers = new Set<(account: Account) => void>();

  private read(): Account {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? { ...ANONYMOUS, ...(JSON.parse(raw) as Partial<Account>) } : ANONYMOUS;
    } catch {
      return ANONYMOUS;
    }
  }

  private write(account: Account): Account {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(account));
    } catch {
      // Navegador sem armazenamento: a sessão vira efêmera, o jogo segue.
    }
    for (const handler of this.handlers) handler(account);
    return account;
  }

  async current(): Promise<Account> {
    return this.read();
  }

  async signIn(email: string): Promise<Account> {
    const existing = this.read();
    return this.write({
      ...existing,
      userId: existing.userId ?? `local-${email}`,
      email,
      displayName: existing.displayName ?? email.split('@')[0],
    });
  }

  async signUp(email: string, _password: string, displayName: string): Promise<Account> {
    return this.write({ userId: `local-${email}`, email, displayName, plan: 'gratuito' });
  }

  async signOut(): Promise<void> {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // idem
    }
    for (const handler of this.handlers) handler(ANONYMOUS);
  }

  subscribe(handler: (account: Account) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  /** Só existe no modo local: alterna o plano para testar as travas premium. */
  async setPlanForTesting(plan: Plan): Promise<Account> {
    return this.write({ ...this.read(), plan });
  }
}

// ---------------------------------------------------------------- Contexto

export interface AccountContextValue {
  account: Account;
  loading: boolean;
  store: AccountStore;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  error: string | null;
}

export const AccountContext = createContext<AccountContextValue | null>(null);

/** Store padrão: local. O provider aceita outro por injeção. */
export const defaultAccountStore = new LocalAccountStore();

export function useAccount(): AccountContextValue {
  const context = useContext(AccountContext);
  if (!context) throw new Error('useAccount precisa estar dentro de <AccountProvider>.');
  return context;
}
