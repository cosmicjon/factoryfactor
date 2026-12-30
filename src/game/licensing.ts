import {onPost} from './schedule'
import type {GameState} from './types'

export const offers=[
 {tier:'Bronze',cents:199,benefits:'Certificado básico e licença de funcionamento. Sandbox sem fiscalização.'},
 {tier:'Silver',cents:399,benefits:'Tudo do Bronze, participação no CEO Ranking e desafios.'},
 {tier:'Gold',cents:599,benefits:'Acesso completo a todas as funcionalidades premium.'}
] as const
export type Tier='Grátis'|typeof offers[number]['tier']
// Until Bolt supplies a verified purchase, the client has no way to grant a license.
export const provider={read:():Tier=>'Grátis'}
export const currentTier=()=>provider.read()
export const access=(tier:Tier)=>({licensed:offers.some(o=>o.tier===tier),ranked:tier==='Silver'||tier==='Gold',full:tier==='Gold'})
export const inspections=[
 {day:30,title:'Licença de funcionamento pendente',detail:'Regularize a licença em Finanças. A fábrica continua funcionando.'},
 {day:45,title:'Aviso de fiscalização',detail:'A falta de licença pode gerar multa e interdição.'},
 {day:60,title:'Fiscalização interna',detail:'Multa única de R$ 500 por falta de licença.'},
 {day:90,title:'Fábrica interditada',detail:'Operação suspensa. Consulte as licenças em Finanças ou inicie uma nova partida.'}
] as const
export function stage(s:GameState,tier=currentTier()){
 if(s.ranked||!s.persistenceEnabled||access(tier).licensed)return undefined
 const today=1+Math.floor(s.hour/24)
 return inspections.filter(x=>x.day<=today).pop()
}
export const suspended=(s:GameState)=>stage(s)?.day===90
export function losses(s:GameState){
 const missing=(role:string)=>!s.employees.some(e=>e.role===role&&onPost(e,s.hour))
 const warehouse=missing('almoxarife'),maintenance=missing('manutencao'),supervision=missing('supervisor')
 return {warehouse,maintenance,supervision,
  scrap:(warehouse ? 0.012:0)+(maintenance ? 0.018:0)+(supervision ? 0.01:0),
  power:1+(maintenance ? 0.12:0)+(supervision ? 0.05:0),
  water:1+(warehouse ? 0.08:0)+(supervision ? 0.07:0)}
}
