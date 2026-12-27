import { report, initCareer, type Report } from '../game/achievements'
import { BANKRUPTCY_FLOOR } from '../game/engine'
import type { GameState } from '../game/types'

export const archiveKey='factoryfactor:results:v1',profileKey='factoryfactor:profile:v1'
function profile(){
 try{
   const id=localStorage.getItem(profileKey)
   if(id)return id
   const fresh=crypto.randomUUID()
   localStorage.setItem(profileKey,fresh)
   return fresh
 }catch{return 'anonymous'}
}
export function results(s:GameState,retired=false){
 return report(s,profile(),s.cash<BANKRUPTCY_FLOOR?'bankrupt':retired?'retired':'active')
}
export function archive():Report[]{
 try{
   const rows=JSON.parse(localStorage.getItem(archiveKey)??'[]')
   return rows.filter((r:Report)=>r?.schema==='factoryfactor.results.v1'&&Array.isArray(r.daily)&&Array.isArray(r.awards))
 }catch{return []}
}
export function archiveRun(previous:GameState){
 initCareer(previous)
 const last=results(previous,true)
 const recent=[last,...archive().filter(r=>r.runId!==last.runId)].slice(0,5)
 try{localStorage.setItem(archiveKey,JSON.stringify(recent));return true}
 catch{return false}
}
