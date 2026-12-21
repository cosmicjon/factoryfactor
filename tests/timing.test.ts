import assert from 'node:assert/strict';
import {createInitialState} from '../src/game/initialState';
import {activity,baseMinutes,beginMoves,finishMoves,jobs,roles,schedule,type Job} from '../src/game/movement';
import {worker} from './crew';

const state=createInitialState();
const cargo={key:'carga',label:'Lote',qty:1};
for(const job of Object.keys(jobs) as Job[]){
  const task={...cargo,job};
  state.employees=[{...worker(roles[job][0]),skill:60}];
  const times=[1,20,40].map(qty=>{
    beginMoves(state);
    assert(schedule(state,[{...task,qty}]));
    return state.movement!.done[0].minutes;
  });
  assert(times[0]<times[2],job);
  const duration=(qty:number)=>baseMinutes({...task,qty});
  assert(duration(1)>duration(2)-duration(1));
  assert(Math.abs(duration(3000)-2*duration(2000)+duration(1000))<1e-9);
}
for(const job of ['recebimento','reserva','entrega'] as const){
  let s=createInitialState();
  s.employees=[{...worker('almoxarife'),skill:60}];
  const task={...cargo,job,qty:{recebimento:1800,reserva:504,entrega:630}[job]};
  assert.equal(baseMinutes(task),70);
  beginMoves(s);
  assert(!schedule(s,[task]));
  assert.equal(s.movement!.done.length,0);
  assert.equal(activity(s.movement!)[0].minutes,60);
  assert(!schedule(s,[{...cargo,job:'material'}]));
  finishMoves(s);
  s=JSON.parse(JSON.stringify(s));
  s.hour=22;
  beginMoves(s);
  assert(!schedule(s,[task]));
  assert.equal(activity(s.movement!).length,0);
  finishMoves(s);
  s.hour=32;
  s.employees=[{...worker('almoxarife','outro'),skill:60}];
  beginMoves(s);
  assert(schedule(s,[task]));
  assert.equal(s.movement!.done[0].minutes,10);
  assert.deepEqual(s.movement!.progress,{});
}
console.log('PASS timing: seven rates, long loads, employee limits, shift break, save and handover');
