import { supabase } from '../lib/supabase';
import type { GameState } from './types';
import { type SaveEnvelope, type SaveStore, SAVE_VERSION } from './saveStore';

/**
 * Save na nuvem via tabela saves do Supabase.
 * Debounce: só grava a cada 5s no máximo, para não saturar o banco a 4x.
 */
export class SupabaseSaveStore implements SaveStore {
  readonly kind = 'nuvem' as const;
  private pending: SaveEnvelope | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  async load(): Promise<SaveEnvelope | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('saves')
      .select('state, version, saved_at')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error || !data) return null;
    if (data.version !== SAVE_VERSION) return null;

    return {
      version: data.version,
      savedAt: data.saved_at,
      state: data.state as GameState,
    };
  }

  async save(envelope: SaveEnvelope): Promise<boolean> {
    this.pending = envelope;
    if (this.timer) return true;

    return new Promise<boolean>((resolve) => {
      this.timer = setTimeout(async () => {
        this.timer = null;
        if (!this.pending) { resolve(false); return; }

        const env = this.pending;
        this.pending = null;

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { resolve(false); return; }

        const { error } = await supabase
          .from('saves')
          .upsert({
            user_id: user.id,
            version: env.version,
            state: env.state,
            saved_at: env.savedAt,
          });

        resolve(!error);
      }, 5000);
    });
  }

  async clear(): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from('saves').delete().eq('user_id', user.id);
  }
}
