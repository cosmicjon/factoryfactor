/** Integration boundary for Bolt. Not enabled by the local game. Inject an authenticated
 * Supabase client after login; never use service_role in this module or in VITE_* vars. */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { GameState } from '../game/types';
import { createInitialState } from '../game/initialState';
import { encodeDockCheckpoint, decodeDockCheckpoint } from '../visual/dock-model';
import type { PendingSale } from '../visual/model';
import { parseSettings, type GameSettings } from '../visual/session-model';
export interface CloudSnapshot { schemaVersion:1; game:GameState; dockCheckpoint:string; settings:GameSettings }
export interface CloudRecord {revision:number; payload:CloudSnapshot; updated_at:string}
export function captureSnapshot(game:GameState,pending:PendingSale[],settings:GameSettings):CloudSnapshot {
 if(!game.persistenceEnabled)throw new Error('Tutorial não pode ser enviado à nuvem.');
 return structuredClone({schemaVersion:1,game,dockCheckpoint:encodeDockCheckpoint(game,pending),settings});
}
export function restoreSnapshot(snapshot:CloudSnapshot){
 if(snapshot?.schemaVersion!==1||!snapshot.game?.persistenceEnabled||!Number.isFinite(snapshot.game.hour)||!Number.isFinite(snapshot.game.cash)||!Array.isArray(snapshot.game.equipment)||!Array.isArray(snapshot.game.employees)||!Array.isArray(snapshot.game.products)||typeof snapshot.dockCheckpoint!=='string')throw new Error('Formato de salvamento incompatível. Preserve a cópia local.');
 const game={...createInitialState(),...structuredClone(snapshot.game),paused:true};
 return {game,pending:decodeDockCheckpoint(game,snapshot.dockCheckpoint),settings:parseSettings(JSON.stringify(snapshot.settings))};
}
export class BoltCloudGateway {
 constructor(private client:SupabaseClient){}
 private async user(){const {data,error}=await this.client.auth.getUser();if(error||!data.user)throw new Error('Entre na conta para continuar.');return data.user;}
 async load():Promise<CloudRecord|null>{const u=await this.user();const {data,error}=await this.client.from('ff_saves').select('revision,payload,updated_at').eq('user_id',u.id).maybeSingle();if(error)throw error;return data as CloudRecord|null;}
 /** Serialized writes only. A conflict must be shown to the player; never blindly retry
  * with a new revision, since that would overwrite the other device's progress. */
 async save(snapshot:CloudSnapshot,expectedRevision:number):Promise<number>{await this.user();const {data,error}=await this.client.rpc('ff_save_game',{p_payload:snapshot,p_expected_revision:expectedRevision});if(error)throw error;return data as number;}
 async checkout():Promise<string>{await this.user();const {data,error}=await this.client.functions.invoke('ff-create-checkout',{body:{plan:'plus'}});if(error)throw error;return this.redirect(data?.url);}
 async portal():Promise<string>{await this.user();const {data,error}=await this.client.functions.invoke('ff-billing-portal',{body:{}});if(error)throw error;return this.redirect(data?.url);}
 private redirect(value:unknown){if(typeof value!=='string')throw new Error('Pagamento indisponível.');const u=new URL(value);if(u.protocol!=='https:'||!['checkout.stripe.com','billing.stripe.com'].includes(u.hostname))throw new Error('Destino de pagamento inválido.');return u.href;}
}
