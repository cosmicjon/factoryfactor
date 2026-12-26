import assert from 'node:assert/strict';
import {createInitialState} from '../src/game/initialState';
import {reducer} from '../src/game/reducer';
import {tick,orderStock} from '../src/game/engine';
import {worker} from './crew';
import {observeHour} from '../src/visual/model';
import {projectDockHour} from '../src/visual/dock-model';
import {receiveFinished} from '../src/game/finished-goods';
import {beginMoves,schedule} from '../src/game/movement';
import type {GameState} from '../src/game/types';

function shift(){
 const s=createInitialState();
 s.tutorialCompleted=s.persistenceEnabled=true;
 s.paused=s.autoPauseImportant=false;
 return s;
}
const frame=(a:GameState,b:GameState)=>projectDockHour(a,b,observeHour(a,b),[]).frame;
let s=shift();
s.employees=[worker('pesquisador'),worker('manutencao')];
assert(orderStock(s,'polimero',45));
s.shipments[0].arrivesAtHour=s.hour+1;
s=tick(s);
assert.equal(s.stock.find(l=>l.itemId==='polimero'),undefined);
assert.equal(s.movement!.waiting[0].reason,'Sem funcionário compatível');
const before=JSON.parse(JSON.stringify(s));
before.employees.push(worker('operador','Apoio'),worker('almoxarife','Titular'));
const assigned=reducer(before,{type:'SET_MOVEMENT_LEAD',job:'recebimento',employeeId:'Apoio'});
s=tick(assigned);
assert.equal(frame(assigned,s).flows.find(f=>f.kind==='recebimento')!.employeeId,'Apoio');
assert.equal(s.shipments[0].status,'concluido');
assert.equal(s.movement!.done[0].support,true);
assert(!tick(s).movement!.done.some(t=>t.job==='recebimento'));

let sales=shift();
receiveFinished(sales,'sup-100',50,85);
sales=tick(sales);
assert(sales.movement!.orders['sup-100']>0);
assert.equal(sales.finishedGoods['sup-100'],50);
assert(!sales.ledger.some(l=>l.category==='venda'));
sales.employees=[worker('vendedor'),worker('almoxarife')];
const sold=tick(sales);
assert.equal(sold.movement!.done.find(t=>t.job==='venda')!.employeeId,'vendedor');
assert.equal(sold.movement!.done.find(t=>t.job==='expedicao_balcao')!.employeeId,'almoxarife');
assert.equal(frame(sales,sold).sold,50-sold.finishedGoods['sup-100']);
assert.equal(sold.ledger.filter(l=>l.category==='venda').length,2);
assert.equal(new Set(sold.collected!.map(q=>q.ticket)).size,2);

let rush=shift();
rush.employees=[worker('operador','Junior')];
for(let i=0;i<8;i++){
 assert(orderStock(rush,'embalagem',5));
 rush.shipments.at(-1)!.arrivesAtHour=9;
}
const busy=tick(rush);
assert(busy.movement!.waiting.length>0);
assert(busy.employees[0].fatigue>0);
assert(busy.movement!.done.reduce((n,t)=>n+t.minutes,0)<=60);
assert.equal(busy.movement!.done.length+busy.movement!.waiting.length,8);
busy.employees.push(worker('almoxarife','Ana'));
const drained=tick(busy);
assert.equal(drained.movement!.waiting.length,0);
assert.equal(drained.shipments.filter(t=>t.status==='concluido').length,8);
assert.equal(drained.movement!.done[0].employeeId,'Ana');

let order=shift();
order.employees=[{...worker('operador','Rui'),station:'eq-1'}];
order.equipment[0].operators=['Rui'];
order=reducer(order,{type:'CREATE_MANUFACTURING_ORDER',productId:'sup-100',quantity:3});
order=tick(order);
assert.equal(order.totalProduced,0);
assert(order.movement!.waiting.some(t=>t.job==='material'));
order=reducer(order,{type:'START_EQUIPMENT',equipmentId:'eq-1'});
const output=tick(order);
assert.equal(output.totalProduced,3);
const flows=frame(order,output).flows;
assert(flows.length>0&&flows.every(f=>f.employeeId==='Rui'));
assert(flows.findIndex(f=>f.kind==='material')<flows.findIndex(f=>f.kind==='producao'));
assert.equal(output.workforce!.orders[0].status,'concluida');
const limited=shift();
limited.employees=[worker('operador')];
beginMoves(limited);
const request={job:'material' as const,label:'A',key:'A',qty:1};
assert(!schedule(limited,Array(20).fill(request)));
assert.equal(limited.movement!.done.length,0);
console.log('PASS movement', {handled:busy.movement!.done.length,waiting:busy.movement!.waiting.length,fatigue:busy.employees[0].fatigue,cleared:drained.movement!.waiting.length});
assert(output.movement!.cycles!.length>0);
const cycleMinutes=output.movement!.cycles!.reduce((sum,c)=>sum+c.minutes,0);
assert(cycleMinutes>0&&cycleMinutes<=60);
