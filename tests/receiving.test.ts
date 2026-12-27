import assert from 'node:assert/strict';
import {receivingPath,sampleReceiving,parking,sceneSchedule,tripCount} from '../src/visual/receiving';
import {createInitialState} from '../src/game/initialState';
import {beginMoves,schedule} from '../src/game/movement';
import {worker} from './crew';
import type {Flow} from '../src/visual/model';
const s=createInitialState();
s.employees=[worker('almoxarife','a'),worker('operador','b')];
beginMoves(s);
const cargo={key:'x',label:'Papel',qty:300};
assert(schedule(s,[{...cargo,job:'recebimento'}]));
assert(schedule(s,[{...cargo,job:'producao',key:'p',qty:3}]));
const base:Flow={id:'r',kind:'recebimento',taskKey:'x',employeeId:'a',label:'Papel',itemId:'x',qty:300,unit:'kg',from:[-26,3],to:[-21,-3],color:'#fff'};
const rows=sceneSchedule(s,[base,{...base,kind:'producao',taskKey:'p',employeeId:'b',from:[-6,4],to:[-7.2,-2]},{...base,taskKey:'y',employeeId:'b'}]);
assert.equal(rows[0].delay,rows[1].delay);
assert(rows[0].duration>rows[1].duration);
assert(rows[2].delay>=rows[0].duration);
assert.equal(tripCount(base,false),3);
assert.equal(tripCount(base,true),1);
for(const upper of [false,true]){
 const path=receivingPath(base.to,upper,false);
 const end=sampleReceiving(path,1);
 assert.deepEqual([end.x,end.z],parking);
 assert.equal(end.boarding,0);
 assert(sampleReceiving(path,.29).lift>sampleReceiving(path,.24).lift);
 const put=sampleReceiving(path,.75);
 assert(Math.abs(put.load[0]+21)<1e-6&&Math.abs(put.load[2]+3)<1e-6);
 assert.equal(put.lift,upper?1.62:.42);
 assert(!put.visible);
}
console.log('PASS receiving: shared forklift, independent workers, timing, pickup, two levels and parking');

import {handlingCycles} from '../src/game/movement';
import {HourClock} from '../src/game/hour-clock';
import {floorObstacles,itinerary,replayClock,withApproaches} from '../src/visual/walking';
const timer=new HourClock();
for(const speed of [1,2,4]){
 const hour=8+speed;
 const ms=timer.begin(hour,speed,false,0);
 for(let i=0;i<60;i++)assert.equal(timer.minute(hour,(i+.5)*ms/60),i);
 timer.hold(ms/2);
 assert.equal(timer.minute(hour,ms*2),30);
 assert.equal(timer.minute(hour+1,ms*2),0);
}
const samples=[30,120,240,480,900].map(qty=>{
 const state=createInitialState();
 state.hour=9;
 state.employees=[worker('almoxarife','a')];
 beginMoves(state);
 assert(schedule(state,[{...cargo,qty,job:'recebimento',stops:handlingCycles(qty)}]));
 const minutes=state.movement!.done[0].minutes;
 const rows=sceneSchedule(state,[{...base,qty}]);
 assert.equal(rows[0].duration,minutes/60);
 const schedule3d=withApproaches(rows,state);
 const actor=itinerary(state,schedule3d,0,[-20,3.8],floorObstacles(state));
 const clock=replayClock([actor],schedule3d);
 const entry=schedule3d[0];
 let frames=0;
 for(let i=0;i<960;i++){
   const phase=(clock(i/960)-entry.delay)/entry.duration;
   if(phase>=0&&phase<1)frames++;
 }
 return {qty,minutes,seconds:frames/60};
});
for(let i=1;i<samples.length;i++)assert(samples[i].seconds>samples[i-1].seconds);
assert(samples[0].seconds<8);
console.log(samples);
