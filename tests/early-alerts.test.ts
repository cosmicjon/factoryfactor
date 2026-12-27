import assert from 'node:assert/strict'
import {createInitialState} from '../src/game/initialState'
import {beginMoves,waitFor} from '../src/game/movement'
import {receiveFinished} from '../src/game/finished-goods'
import {inbox} from '../src/game/inbox'
import {worker} from './crew'

const s=createInitialState()
s.hour=9
s.tutorialCompleted=true
beginMoves(s)
const key='sup-100'
const task={key,qty:5,label:'Suporte',job:'venda' as const}
s.counterQuotes={[key]:[{qty:5,cents:4200,arrival:600,ticket:7}]}
waitFor(s,task,'Equipe ocupada')
const dock=()=>inbox(s).find(i=>i.focus==='dock-3')
assert.equal(dock(),undefined)
s.hour=10
assert.equal(dock(),undefined)
receiveFinished(s,key,5,80)
assert.equal(dock()?.priority,'media')
assert.match(dock()!.body,/17:00/)
s.hour=15
assert.equal(dock()?.priority,'alta')
waitFor(s,task,'Aguarda peças livres')
assert.equal(dock(),undefined)
waitFor(s,task,'Doca 3 ocupada')
assert.match(dock()!.subject,/Doca 3 ocupada/)
s.counterQuotes={}
assert.equal(dock(),undefined)
s.employees=[worker('operador','Ana')]
const e=s.employees[0]
const signal=()=>inbox(s).find(i=>i.id==='rh-sinal-'+e.id)
e.daysOff=[]
e.retention={streak:26,fatigueDays:0,delay:0}
assert.equal(signal(),undefined)
e.retention.streak++
assert.equal(signal()?.tab,'Jornada')
e.retention.streak=0
e.retention.fatigueDays=2
assert.equal(signal()?.focus,'schedule-'+e.id)
e.retention={streak:0,fatigueDays:0,delay:0,request:'Peço um aumento.',reason:'sem reajuste'}
assert.equal(signal()?.tab,'Funcionários')
e.retention.notice=4
assert.equal(signal()?.priority,'alta')
delete e.retention
assert.equal(signal(),undefined)
