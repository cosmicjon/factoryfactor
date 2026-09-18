import assert from 'node:assert/strict';
import {createInitialState} from '../src/game/initialState';
import {tick,orderStock,post} from '../src/game/engine';
import {reducer} from '../src/game/reducer';
import {proposalFit,negotiate,negotiationCost} from '../src/game/contracts';
import {dailyOutputEstimate} from '../src/game/selectors';
import {creditLimit,LENDERS,missingForLender} from '../src/game/finance';
import {operationalDiagnosis} from '../src/game/advisory';
import {observeFinance} from '../src/visual/finance-model';
import {observeHour} from '../src/visual/model';
import {projectDockHour} from '../src/visual/dock-model';
import {LAB_COST} from '../src/game/content';
import type {Contract} from '../src/game/types';
function factory(){const s=createInitialState();s.hour=8;s.cash=100000;s.persistenceEnabled=true;s.tutorialCompleted=true;s.paused=false;s.autoPauseImportant=false;s.employees=[{id:'op',name:'Teste',role:'operador',station:'eq-1',skill:85,morale:90,fatigue:0,wage:20,hiredDay:1,lowMoraleDays:0}];s.equipment[0].operators=['op'];s.equipment[0].status='operando';s.stock.forEach(l=>l.qty=160);s.storageExpansion=500;s.strategy.contractShare=1;return s;}
let s=factory();const base={unitsPerDelivery:100,intervalDays:2,qualityRequired:75};const c={id:'c',clientId:'agro',client:'Agro',productId:'sup-100',kind:'avulso',status:'aberto',unitsPerDelivery:10000,intervalDays:2,pricePerUnit:70,qualityRequired:75,proposed:base} as Contract;
const smaller={...c,unitsPerDelivery:1,intervalDays:5,qualityRequired:40};assert.equal(proposalFit(s,c).impossible,true);assert.equal(proposalFit(s,smaller).impossible,false);
const cap=dailyOutputEstimate(s);assert.equal(proposalFit(s,{...smaller,unitsPerDelivery:Math.floor(cap*.9),intervalDays:1}).impossible,false);
assert.equal(negotiationCost(base,{...base,intervalDays:3}),9);assert.ok(Math.abs(negotiationCost(base,{...base,unitsPerDelivery:90})-5.5)<1e-8);assert.equal(negotiate(s,base,{...base,unitsPerDelivery:NaN}).accepted,false);assert.equal(negotiate(s,base,{...base,intervalDays:999}).accepted,false);
let pending:Parameters<typeof projectDockHour>[3]=[];let units=0;
for(let i=0;i<48;i++){const before=s;s=tick(s);const frame=observeHour(before,s);assert.ok(frame.reconciled);assert.equal(Number.isInteger(s.totalProduced-before.totalProduced),true);assert.ok(Object.values(s.finishedGoods).every(Number.isInteger));const q=projectDockHour(before,s,frame,pending);pending=q.pending;assert.ok(pending.every(p=>Number.isInteger(p.qty)));units+=s.totalProduced-before.totalProduced;}
assert.ok(units>0);assert.ok(Object.values(s.productionRemainders!).every(n=>n>=0&&n<1));
let reserve=factory();reserve.cash=6000;reserve.autoReorderCashFloor=5000;reserve.stock.forEach(l=>l.qty=0);assert.equal(orderStock(reserve,'aco-1020',400,true),false);assert.equal(reserve.cash,6000);assert.equal(reserve.shipments.length,0);assert.equal(orderStock(reserve,'aco-1020',400,false),true);assert.equal(reserve.cash,1400);
const early=LENDERS.find(l=>l.lenderId==='giro-inicial')!;const credit=factory();credit.hour=6*24;assert.equal(creditLimit(credit,early),5000);assert.deepEqual(missingForLender(credit,early),[]);credit.hour=5*24;assert.ok(missingForLender(credit,early).length);assert.equal(LAB_COST,6000);
let skip=createInitialState();skip.hour=23;skip.cash=100000;skip.autoPauseImportant=false;skip=reducer(skip,{type:'SKIP_TO_MORNING'});let count=0;while(skip.skipUntilHour){skip=tick(skip);count++;assert.ok(count<=9);}assert.equal(count,9);assert.equal(skip.hour,32);assert.equal(skip.paused,true);
let alert=factory();alert.hour=17;alert.cash=5001;alert.autoPauseImportant=true;alert.equipment[0].nightShift=true;alert=reducer(alert,{type:'SKIP_TO_MORNING'});alert=tick(alert);assert.equal(alert.paused,true);assert.equal(alert.skipUntilHour,undefined);
const before=factory(),after=structuredClone(before);post(after,'recrutamento','Custo de admissão — Teste',-900);assert.ok(observeFinance(before,after).notices.some(n=>n.text.startsWith('Admissão')));
const diagnosis=factory();diagnosis.history=[1,2,3].map(day=>({day,produced:100,sold:50,revenue:1000,expenses:500,quality:80,morale:90,cash:100000}));assert.ok(operationalDiagnosis(diagnosis).some(d=>d.message.includes('produziu 300 peças e vendeu 150')));
console.log('PASS: proposal terms, capacity boundary, negotiation budgets, 48 hours of whole units and reconciled docks, cash reserve, early loan, lab, hour-by-hour skip and alert interruption, admission and overproduction diagnosis.');
