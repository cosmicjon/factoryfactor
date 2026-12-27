import assert from 'node:assert/strict'
import {initCareer,catalog,recordCareer,report} from '../src/game/achievements'
import {createSession,DEFAULT_SETTINGS} from '../src/visual/session-model'
import {prepareSession,saveSession,readSession,DOCK_SAVE_KEY} from '../src/visual/session-storage'
import {archive,results} from '../src/visual/results'
import {tick} from '../src/game/engine'

const memory=new Map<string,string>()
let fail=false
Object.assign(globalThis,{localStorage:{
 getItem:(k:string)=>memory.get(k)??null,removeItem:(k:string)=>memory.delete(k),
 setItem:(k:string,v:string)=>{if(fail&&k===DOCK_SAVE_KEY){fail=false;throw new Error('full')}memory.set(k,v)}
}})
const fresh=()=>{const s=createSession('new',DEFAULT_SETTINGS);initCareer(s,'standard');return s}
let s=fresh()
assert.equal(s.career!.awards.length,0)
assert(prepareSession(s))
for(let i=0;i<16;i++)s=tick(s)
assert.equal(s.career!.days.length,1)
assert.equal(s.career!.days[0].day,1)
const c=s.career!
const oldCash=s.cash
s.totalProduced=1500;s.contractsCompleted=10;s.reputation=85
s.properties.push({...s.properties[0],id:'extra'})
const notices:string[]=[]
const notify=(_:unknown,msg:string)=>{notices.push(msg)}
for(let day=2;day<=361;day++){
 s.hour=24*day
 s.history.push({day,quality:95,morale:80,produced:100,sold:99,revenue:300.07,expenses:122.02,cash:oldCash})
 s.history=s.history.slice(-30)
 recordCareer(s,notify)
 recordCareer(s,notify)
}
assert.equal(c.awards.length,catalog.length)
assert.equal(new Set(c.awards.map(a=>a.id)).size,catalog.length)
assert.equal(c.days.length,361)
s.reputation=1;s.properties.pop()
recordCareer(s,notify)
assert.equal(c.awards.length,12)
assert.equal(s.cash,oldCash)
const r=results(s)
assert.equal(r.rated,false)
assert.deepEqual(r.checkpoints.map(p=>p.days),[30,60,90,180,360])
assert.equal(r.daily[360].date,'01/jan/A2')
assert.equal(r.daily[359].netCents,17805)

assert(!JSON.stringify(r).includes('ledger'))
assert.equal(saveSession(s,[]),'saved')
assert.deepEqual(results(readSession()!),r)
const next=fresh()
fail=true
assert(!prepareSession(next))
assert.deepEqual(archive(),[])
assert.equal(readSession()!.career!.runId,c.runId)
assert(prepareSession(next))
assert.equal(archive()[0].runId,c.runId)
assert.equal(archive()[0].status,'retired')
assert.notEqual(next.career!.runId,c.runId)
assert.equal(archive()[0].playerId,results(next).playerId)
for(let i=0;i<6;i++)assert(prepareSession(fresh()))
assert.equal(archive().length,5)
delete s.career
initCareer(s)
const legacy=report(s,'test','active')
assert.equal(legacy.origin,'legacy')
assert.equal(legacy.daily.length,30)
assert.equal(legacy.checkpoints.length,0)
assert(legacy.awards.every(a=>a.hour===null))
console.log('PASS 12 awards, 361 days, checkpoints, legacy, restore and rollback')
