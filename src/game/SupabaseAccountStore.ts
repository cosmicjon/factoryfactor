import { supabase } from '../lib/supabase';
import type { Account, AccountStore } from './accountStore';

/**
 * Autenticação via Supabase Auth + tabela profiles.
 * Substitui LocalAccountStore ao ligar o backend.
 */
export class SupabaseAccountStore implements AccountStore {
  async current(): Promise<Account> {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return ANONYMOUS;

    const { data: profile } = await supabase
      .from('profiles')
      .select('display_name, plan')
      .eq('id', session.user.id)
      .single();

    return {
      userId: session.user.id,
      email: session.user.email ?? null,
      displayName: profile?.display_name ?? null,
      plan: (profile?.plan as Account['plan']) ?? 'gratuito',
    };
  }

  async signIn(email: string, password: string): Promise<Account> {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    return this.current();
  }

  async signUp(email: string, password: string, displayName: string): Promise<Account> {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } },
    });
    if (error) throw new Error(error.message);
    return this.current();
  }

  async signOut(): Promise<void> {
    await supabase.auth.signOut();
  }

  subscribe(handler: (account: Account) => void): () => void {
    let active = true;

    const emit = async () => {
      if (!active) return;
      handler(await this.current());
    };

    emit();
    const { data: sub } = supabase.auth.onAuthStateChange(() => emit());
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }
}

const ANONYMOUS: Account = {
  userId: null,
  email: null,
  displayName: null,
  plan: 'gratuito',
};
