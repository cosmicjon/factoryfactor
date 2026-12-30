import assert from 'node:assert/strict'
import {book,cashGroups,due,keys,changePeriod,range,scheduleOf} from '../src/game/closing'
import {tick,provision,post} from '../src/game/engine'
import {createInitialState} from '../src/game/initialState'
import {reducer} from '../src/game/reducer'
import {dre,dayOf} from '../src/game/selectors'
import {shortDate} from '../src/game/calendar'
import {worker} from './crew'
import {receiveFinished} from '../src/game/finished-goods'
import {observeHour} from '../src/visual/model'
const near=(a:number,b:number)=>assert(Math.abs(a-b)<1e-6,a+' != '+b)
const base=()=>{
 const s=createInitialState()
 s.tutorialCompleted=s.persistenceEnabled=true
 s.paused=s.autoPauseImportant=false
 s.cash=100000;s.ledger=[]
 return s
}
let s=base()
s.employees=[worker('vendedor'),worker('supervisor','Ana')]
receiveFinished(s,'sup-100',50,85)
const first=tick(s)
assert(first.today.sold>0)
assert.equal(first.cash,s.cash)
assert.equal(observeHour(s,first).sold,first.today.sold)
assert(book(first).cycles.salario.sales>0)
assert(book(first).cycles.salario.cost>0)
assert(book(first).cycles.armazenagem.cost>0)
assert(book(first).cycles.sucata.cost>0)
const solo=structuredClone(s);solo.employees=solo.employees.slice(0,1)
assert(book(tick(solo)).cycles.sucata.cost>book(first).cycles.sucata.cost)
s=base()
for(const group of keys)assert(changePeriod(s,group,30))
s=reducer(s,{type:'SET_PERIOD',group:'salario',period:7})
s=reducer(s,{type:'SET_PERIOD',group:'armazenagem',period:15})
s.stock=[]
provision(s,'venda','Lote 1',250)
provision(s,'venda','Lote 2',350)
provision(s,'salario','Folha',-175)
provision(s,'armazenagem','Estoque',-100)
provision(s,'taxas','Taxa',-25)
assert.deepEqual(scheduleOf(s).map(r=>r.date),[8,16,31])
near(dre(s,7).result,300)
near(s.cash,100000)
s.hour=47
s=tick(s)
changePeriod(s,'salario',15)
assert.equal(due(book(s).cycles.salario),8)
s.hour=167
s=tick(JSON.parse(JSON.stringify(s)))
near(s.cash,100425)
assert.equal(book(s).cycles.salario.period,15)
near(dre(s,15).result,300-2*(6.5+3*1.15))
assert.equal(s.ledger.filter(e=>e.flow==='caixa'&&e.category==='venda').length,1)
assert.equal(book(s).cycles.salario.sales,0)
s=tick(s)
near(s.cash,100425)
s.hour=359
s.employees=[worker('supervisor','Ana')]
s=tick(s)
near(s.cash,100325)
assert.equal(book(s).receipts.find(r=>r.group==='armazenagem')?.owner,'Ana')
s.hour=719;s=tick(s)
// Ana assina o fechamento, mas não cobre o consumo fora do turno comercial.
near(s.cash,100300-2*(6.5+3*1.15)-2*(6.5+3.65*1.15))
assert.equal(shortDate(dayOf(s.hour)),'01/fev/A1')
assert.equal(book(s).receipts.find(r=>r.group==='taxas')?.owner,'Ana')
post(s,'insumo','A',-10,'caixa');post(s,'insumo','B',-5,'caixa')
const grouped=cashGroups(s.ledger,'insumo')
assert.equal(grouped.length,1)
assert.equal(grouped[0].amount,-15)
const old=base()
old.hour=359*24+23
post(old,'salario','Pago antes da atualização',-10)
const restored=tick(old)
assert.equal(restored.cash,old.cash)
assert.equal(restored.hour,old.hour)
assert(restored.paused)
assert.equal(range(book(restored).cycles.salario),'30/dez/A1 a 06/jan/A2')
assert.equal(shortDate(due(book(restored).cycles.salario)),'07/jan/A2')
console.log('PASS independent periods, DRE, grouped cash, sale, scrap, supervisor, saved changes and year boundary')
let month=base()
month.marketingBudget=300
month.employees=[worker('supervisor','Ana')]
for(let h=month.hour;h<720;h++){
 const previous=month
 month=tick(previous)
 const cash=month.ledger.filter(e=>e.flow!=='resultado'&&e.id!=='led-0').reduce((n,e)=>n+e.amount,0)
 near(month.cash,100000+cash)
 if(month.hour%24===0){
   const day=dayOf(month.hour)-1
   const charges=month.ledger.filter(e=>e.day===day&&e.flow==='resultado'&&e.amount<0)
   near(charges.reduce((n,e)=>n-e.amount,0),month.history[month.history.length-1].expenses)
 }
}
const payments=month.ledger.filter(e=>e.flow==='caixa')
assert.deepEqual(payments.filter(e=>e.category==='armazenagem').map(e=>e.day),[16,31])
assert.deepEqual(payments.filter(e=>e.category==='salario').map(e=>e.day),[8,15,22,29])
assert.equal(payments.filter(e=>e.category==='marketing').length,1)
near(payments.find(e=>e.category==='marketing')!.amount,-300)
assert(payments.every(e=>e.hour===0))
console.log('PASS 30 calendar days and every hourly cash reconciliation')
