import {provider,offers} from './licensing'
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

    const {data}=await supabase.rpc('ff_license_v51')
    const tier=offers.find(o=>o.tier===data)?.tier??'Grátis'
    if((await supabase.auth.getSession()).data.session?.user.id!==session.user.id)return ANONYMOUS
    provider.read=()=>tier
    return {
      userId: session.user.id,
      email: session.user.email ?? null,
      displayName: null,
      plan: 'gratuito',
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

    void emit().catch(()=>{if(active)handler(ANONYMOUS)});
    const { data: sub } = supabase.auth.onAuthStateChange(()=>{provider.read=()=>'Grátis'; setTimeout(()=>{void emit().catch(()=>{if(active)handler(ANONYMOUS)})},0)});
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
