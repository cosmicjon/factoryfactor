import type {Career} from './achievements'
import {access,type Tier} from './licensing'

export const challenge={id:'ceo-90-v23-cep',days:90,rule:'factoryfactor.standard.v2'}
export function performance(c?:Career){
 const days=c?.days.slice(0,challenge.days)??[]
 const valid=c?.origin==='standard'&&c.rules===challenge.rule&&days.every((d,i)=>d.day===i+1)
 const net=days.reduce((sum,d)=>sum+Math.round(d.revenue*100)-Math.round(d.expenses*100),0)
 const sold=days.reduce((sum,d)=>sum+d.sold,0)
 const reputation=days[days.length-1]?.reputation??0
 const contracts=days[days.length-1]?.contracts??0
 const points=Math.floor(net/10000)+Math.floor(sold/10)+contracts*25+Math.round(reputation*2)
 return {valid,days:days.length,net,sold,reputation,contracts,points}
}
// Call only on trusted, replayed runs. No browser-provided score or user identifier.
export type Authority={user:string;tier:Tier;run:string;challenge:string;sequence:number;finished:boolean;career:Career}
export function adjudicate(session:Authority,authenticatedUser:string,expectedSequence:number){
 const score=performance(session.career)
 if(!authenticatedUser||session.user!==authenticatedUser||!access(session.tier).ranked||
    session.run!==session.career.runId||session.challenge!==challenge.id||session.sequence!==expectedSequence||
    !session.finished||!score.valid||score.days!==challenge.days||!Number.isSafeInteger(score.points))return null
 return {user:session.user,challenge:session.challenge,run:session.run,points:score.points}
}
type Outcome=NonNullable<ReturnType<typeof adjudicate>>
export function standings(rows:Outcome[]){
 const best=new Map<string,Outcome>()
 for(const r of rows)if(r.challenge===challenge.id&&r.points>(best.get(r.user)?.points??-Infinity))best.set(r.user,r)
 let position=0
 return [...best.values()].sort((a,b)=>b.points-a.points).map((r,i,all)=>{
  if(!i||r.points!==all[i-1].points)position=i+1
  return {...r,position}
 })
}
