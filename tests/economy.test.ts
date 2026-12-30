import assert from 'node:assert/strict'
import {takeLoan,tick} from '../src/game/engine'
import {losses} from '../src/game/licensing'
import {book} from '../src/game/closing'
import {createSession,DEFAULT_SETTINGS} from '../src/visual/session-model'
import {worker} from './crew'

const fresh=()=>{
 const s=createSession('new',DEFAULT_SETTINGS)
 s.cash=200000
 s.hour=0
 s.employees=[]
 return s
}
const off=[0,1,2,3,4,5,6]
const credit=fresh()
credit.hour=144
const borrow=(n:number)=>takeLoan(credit,'giro-inicial',n,3)
for(const n of [NaN,Infinity,-1,999,5001])assert.equal(borrow(n),false)
assert(borrow(4000))
assert(!borrow(2000))
assert(borrow(1000))
for(let i=0;i<100;i++)assert(!borrow(1000))
assert.equal(credit.cash,205000)
assert.equal(credit.loans.length,2)

let s=fresh()
s.employees=[worker('pesquisador')]
const base=s.researchPoints
for(let i=0;i<168;i++){
 s.employees[0].daysOff=s.hour%24===23?[]:off
 s=tick(s)
}
assert.equal(s.researchPoints,base)
assert.equal(book(s).cycles.salario.cost,0)
s.employees[0].daysOff=[]
for(let i=0;i<24;i++){
 if(i===18)s.employees[0].daysOff=off
 s=tick(s)
}
assert.equal(s.researchPoints,base+4)

s=fresh()
s.hour=9
s.employees=[worker('almoxarife'),worker('manutencao'),worker('supervisor')]
assert.equal(losses(s).scrap,0)
for(const e of s.employees)e.daysOff=off
const l=losses(s)
assert.equal(l.scrap,.04)
assert(Math.abs(l.water-1.15)<1e-9 && Math.abs(l.power-1.17)<1e-9)

s=fresh()
s.employees=[worker('vendedor')]
s.delegation={...s.delegation,marketing:true}
for(let i=0;i<168;i++){
 s.marketingBudget=i%24<18?3000:0
 s=tick(s)
 if(i===16)assert((s.administration?.reach?.boost??0)>0)
 if(i%24===19)s=JSON.parse(JSON.stringify(s))
}
assert.equal(book(s).cycles.marketing.cost,700)

s=fresh()
s.employees=[worker('operador')]
for(let h=1;h<=24;h++){
 const e=s.employees[0]
 e.shift=h<8||h>=23?'noturno':h<18?'comercial':'intermediario'
 s=tick(s)
}
assert.equal(s.employees[0].regularPunches?.length,9)
assert.equal(book(s).cycles.salario.cost,12*(9+11*1.5))
console.log('PASS economy')
