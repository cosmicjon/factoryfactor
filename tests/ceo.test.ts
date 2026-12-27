import assert from 'node:assert/strict'
import {access,losses,provider,stage,offers} from '../src/game/licensing'
import {standings,adjudicate,performance,challenge} from '../src/game/ceo'
import {createSession,DEFAULT_SETTINGS} from '../src/visual/session-model'
import {initCareer} from '../src/game/achievements'
import {tick,inspectLicense} from '../src/game/engine'
import {book} from '../src/game/closing'
import {worker} from './crew'
import {reducer} from '../src/game/reducer'
const fresh=()=>createSession('new',DEFAULT_SETTINGS)
let s=fresh()
s.cash=200000
assert.deepEqual(offers.map(o=>o.cents),[199,399,599])
assert.deepEqual(access('Bronze'),{licensed:true,ranked:false,full:false})
assert(access('Silver').ranked&&!access('Silver').full&&access('Gold').full)
assert.equal(stage(s),undefined)
s.employees=[worker('almoxarife'),worker('manutencao'),worker('supervisor')]
assert.equal(losses(s).scrap,0)
for(const e of s.employees)assert(losses({...s,employees:s.employees.filter(p=>p!==e)}).scrap>0)
s.employees=[]
s.closing=book(s)
delete (s.closing.cycles as any).agua
assert(book(s).cycles.agua)
for(const d of [30,45,60,90]){
 s.hour=(d-1)*24-1
 s=tick(s)
 assert.equal(stage(s)?.day,d)
 assert.equal(s.lastInspection,d)
 assert(s.ledger.some(l=>l.category==='agua')&&s.ledger.some(l=>l.category==='energia'))
 const cash=s.cash
 inspectLicense(s)
 assert.equal(s.cash,cash)
 if(d===60)assert.equal(s.ledger.filter(l=>l.category==='multa'&&l.amount===-500).length,1)
}
assert(s.paused)
assert.equal(tick(s).hour,s.hour)
assert.equal(reducer(s,{type:'TOGGLE_PAUSE'}).paused,true)
assert.equal(reducer(s,{type:'RESET_GAME'}).lastInspection,undefined)
const free=provider.read
for(const o of offers){
 provider.read=()=>o.tier
 assert.equal(stage(s),undefined)
 assert.equal(tick(s).hour,s.hour+1)
}
provider.read=free
const c=initCareer(fresh(),'standard')
for(let day=1;day<=90;day++)c.days.push({day,revenue:300,expenses:200,sold:10,contracts:2,reputation:50,produced:15,cash:100,quality:80,morale:80})
assert.equal(performance(c).points,330)
const trusted={user:'a',tier:'Silver' as const,challenge:challenge.id,run:c.runId,sequence:120,finished:true,career:c}
const ranked=adjudicate(trusted,'a',120)!
assert(ranked)
assert(!adjudicate(trusted,'b',120)&&!adjudicate(trusted,'a',119))
assert(!adjudicate({...trusted,tier:'Bronze'},'a',120))
assert(!adjudicate({...trusted,career:{...c,origin:'legacy'}},'a',120))
assert.deepEqual(standings([ranked,ranked,{...ranked,user:'b'},{...ranked,user:'c',points:5}]).map(r=>r.position),[1,1,3])
console.log('PASS licensing, legacy cycles, sanctions, score, ties and permissions')
