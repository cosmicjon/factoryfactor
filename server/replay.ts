import {z} from 'zod'
import {validate,step,finished,protocol} from '../src/game/ranked'
import {adjudicate,challenge} from '../src/game/ceo'
import type {GameState} from '../src/game/types'

export const request=z.discriminatedUnion('op',[
 z.object({op:z.literal('start'),protocol:z.literal(protocol)}).strict(),
 z.object({op:z.literal('sync'),protocol:z.literal(protocol),id:z.string().uuid(),
   actions:z.array(z.unknown()).max(20000)}).strict()
])
export type Row={id:string;owner:string;seq:number;digest:string;state:GameState;points:number|null}
async function hash(actions:unknown[]){
 const bytes=new TextEncoder().encode(JSON.stringify(actions))
 const result=await crypto.subtle.digest('SHA-256',bytes)
 return Array.from(new Uint8Array(result),n=>n.toString(16).padStart(2,'0')).join('')
}
export async function advance(row:Row,owner:string,actions:unknown[],tier:'Gold'|'Silver'){
 if(row.owner!==owner||row.state.ranked?.protocol!==protocol||actions.length<row.seq)throw Error('Conflito')
 const prefix=actions.slice(0,row.seq).map(validate)
 if(row.seq&&await hash(prefix)!==row.digest)throw Error('Histórico diferente')
 let state=row.state
 for(const raw of actions.slice(row.seq,row.seq+48)){
   if(finished(state))throw Error('Partida encerrada')
   const action=validate(raw)
   state=step(state,action,prefix.length)
   prefix.push(action)
 }
 const seq=prefix.length
 const result=adjudicate({user:owner,tier,run:row.id,challenge:challenge.id,
   sequence:seq,finished:finished(state),career:state.career!},owner,seq)
 if(finished(state)&&!result)throw Error('Resultado inválido')
 return {state,seq,digest:await hash(prefix),points:result?.points??null}
}
