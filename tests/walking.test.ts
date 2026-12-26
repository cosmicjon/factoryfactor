import assert from 'node:assert/strict';
import {travel} from '../src/visual/pallet-timing';
import {HourClock} from '../src/game/hour-clock';
import {createInitialState} from '../src/game/initialState';
import {worker} from './crew';
import {employeePlace,type Point,type Flow} from '../src/visual/model';
import {sceneSchedule} from '../src/visual/receiving';
import {replayClock,floorObstacles,itinerary,walkPath,withApproaches} from '../src/visual/walking';
import {beginMoves,schedule} from '../src/game/movement';

const s=createInitialState();
s.hour=9;
s.employees=[{...worker('operador','Rui'),station:'eq-1'},worker('almoxarife','Ana')];
s.equipment[0].operators=['Rui'];
beginMoves(s);
s.movement!.cycles=[{machine:'M1',product:s.products[0].name,minutes:20}];
const home=employeePlace(s,0).point;
const p=s.products[0].id;
const flow=(kind:Flow['kind'],from:Point,to:Point,id:string):Flow=>({
  id,kind,from,to,employeeId:'Rui',worker:'Rui',label:'Peças',itemId:p,qty:5,unit:'un.',color:'#fff'
});
const batch=[
 {...flow('recebimento',[-26,3],[-21,-3],'r'),qty:320,itemId:'aco-1020',taskKey:'shipment'},
 {...flow('material',[-21,-3],[-6,4],'m1'),itemId:'aco-1020',taskKey:p},
 {...flow('material',[-16,-3],[-6,4],'m2'),itemId:'embalagem',taskKey:p},
 {...flow('producao',[-6,4],[-7.2,-2],'p'),waypoints:[[-6,4],[-6,7],[10,7],[10,1],[-5,1],[-5,-2],[-7.2,-2]] as Point[]},
 flow('reserva',[-7.2,-2],[21,-6],'s'),
 flow('entrega',[21,-6],[31,-6],'e'),
 flow('venda',[14,4],[31,5],'v'),
 flow('expedicao_balcao',[19,5],[31,5],'b')
];
const walls=floorObstacles(s);
assert(walkPath([-9,4],[-3,4],walls).length>2);
const timeline=withApproaches(sceneSchedule(s,batch));
const track=itinerary(s,timeline,0,home,walls);
assert.deepEqual(track.at(0).point,home);
assert(track.legs.length>=6);
const m1=timeline[1],m2=timeline[2];
const between=track.legs.find(l=>l.start>=m1.delay+.94*m1.duration-1e-8&&l.end<=m2.delay+.1*m2.duration+1e-8);
assert(between);
assert.deepEqual(between.points[0],track.at(m1.delay+.94*m1.duration).point);
assert(!between.points.some(pt=>pt.join()===home.join()));
const snapshot=JSON.stringify(s);
const clock=replayClock([track],timeline);
assert.equal(clock(0),0);assert.equal(clock(1),1);
let max=0;
for(let i=0;i<50000;i++){
 const a=track.at(clock(i/50000)),b=track.at(clock((i+1)/50000));
 const step=Math.hypot(a.point[0]-b.point[0],a.point[1]-b.point[1],a.height-b.height);
 max=Math.max(max,step);
 assert(step<.04,'position discontinuity at '+i+' step '+step);
}
assert.deepEqual(track.at(.37),track.at(.37));
const end=track.at(1).point;
const next=itinerary(s,timeline,0,end,walls);
assert.deepEqual(next.at(0).point,end);
const idle=itinerary(s,[],0,end,walls);
assert.deepEqual(idle.at(0).point,end);
assert.deepEqual(idle.at(1).point,home);
assert.equal(JSON.stringify(s),snapshot);
console.log('PASS continuous walking', {legs:track.legs.length,max});
const sale=createInitialState();
sale.hour=10;
sale.employees=[worker('vendedor','Bia'),worker('almoxarife','Rui')];
beginMoves(sale);
const request={key:p,label:'Lote',qty:5};
assert(schedule(sale,[{job:'venda',...request},{job:'expedicao_balcao',...request}]));
const counter=withApproaches(sceneSchedule(sale,[batch[6]]));
assert.equal(counter[0].clerk,'Bia');
const clerk=itinerary(sale,counter,0,[8,12],floorObstacles(sale));
assert.equal(clerk.at(counter[0].delay-counter[0].service*.3).mode,'work');
const dock=itinerary(sale,counter,1,[-20,3.8],floorObstacles(sale));
assert(dock.at(counter[0].delay+counter[0].duration*.81).point[0]<=25);

for(const leg of track.legs){
 for(const p of [leg.start,leg.end])assert.deepEqual(track.at(p,true),track.at(p,false));
}
for(let i=0;i<=960;i++){
 const p=clock(i/960), normal=track.at(p), smooth=track.at(p,true);
 assert.deepEqual(track.at(p,false),normal);
 if(normal.mode!=='walk')assert.deepEqual(smooth,normal);
 assert(Math.hypot(normal.point[0]-smooth.point[0],normal.point[1]-smooth.point[1])<.07);
}

// At identical simulated times the same actor must be at the same position,
// including when pausing in the middle of a load transfer.
const timer=new HourClock();
for(const speed of [1,2,4]){
 const duration=timer.begin(9+speed,speed,false,0);
 let last=-1;
 for(let i=0;i<=240;i++){
   const t=clock(timer.read(duration*i/240));
   assert(t>last&&t<=1);
   const [x,z]=track.at(t,true).point,[a,b]=track.at(clock(i/240),true).point;
   assert(Math.hypot(x-a,z-b)<1e-8);
   last=t;
 }
}
timer.begin(20,1,false,0);
timer.hold(6400);
const frozen=track.at(clock(timer.read(6400)),true);
timer.begin(20,4,false,12000);
assert.deepEqual(track.at(clock(timer.read(12000)),true),frozen);
const pallet=batch[3];
assert.equal(travel(pallet,.18),0);
assert(travel(pallet,.181)<.0001);
assert(travel(pallet,.819)>.9999);
assert.equal(travel(pallet,.82),1);
console.log('PASS shared motion at 1x/2x/4x, pause, pickup and braking');
