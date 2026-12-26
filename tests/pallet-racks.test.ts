import { rackFrame, supportY } from '../src/visual/rack-frame';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/initialState';
import { reducer } from '../src/game/reducer';
import { machineSlots } from '../src/game/properties';
import { storageCapacity } from '../src/game/selectors';
import { palletRackCount, storageExpansionQuote, RACK_BAYS, RACK_LEVELS, RACK_STREETS } from '../src/game/storage-expansion';
import { floorPlan } from '../src/visual/plant-layout';
import { expeditionBays, expeditionPallets } from '../src/visual/expedition-model';
import { captureSnapshot, restoreSnapshot } from '../src/integrations/bolt';
import { DEFAULT_SETTINGS } from '../src/visual/session-model';

let state=createInitialState();state.cash=5_000_000;state.persistenceEnabled=true;
const slots=machineSlots(state),initialCapacity=storageCapacity(state);
assert.equal(palletRackCount(state),2);
const fullQuote=storageExpansionQuote(state,2);
assert.equal(fullQuote.cost,Math.round(6000+initialCapacity*4));
let next=reducer(state,{type:'EXPAND_STORAGE'});
assert.equal(next.cash,state.cash-fullQuote.cost);
assert.equal(next.storageExpansion,0);assert.equal(palletRackCount(next),4);
assert.equal(storageCapacity(next),initialCapacity+300);
assert.equal(next.ledger.filter(l=>l.description.includes('Obra modular')).length,1);
const initial=state;state=next;
for(const racks of [1,1,2,1,2,2,1] as const){
  if(palletRackCount(state)+racks>6){
    const rejected=reducer(state,{type:"EXPAND_STORAGE",racks});assert.equal(rejected.cash,state.cash);assert.equal(palletRackCount(rejected),palletRackCount(state));state=initial;
  }
  const before=structuredClone(state),quote=storageExpansionQuote(state,racks),oldPlan=floorPlan(state);
  next=reducer(state,{type:'EXPAND_STORAGE',racks});
  assert.equal(next.cash,state.cash-quote.cost);
  assert.equal(next.storageExpansion,state.storageExpansion);
  assert.equal(storageCapacity(next)-storageCapacity(state),quote.capacity);
  assert.equal(palletRackCount(next),palletRackCount(state)+racks);
  assert.equal(machineSlots(next),slots);
  assert.deepEqual(state,before,'Expansion must not mutate its input');
  assert.deepEqual(floorPlan(next).palletRacks.slice(0,oldPlan.palletRacks.length),oldPlan.palletRacks,'Existing racks keep their addresses as new modules arrive');
  state=next;
}
state=initial;
const poor={...state,cash:storageExpansionQuote(state,1).cost-1};
next=reducer(poor,{type:'EXPAND_STORAGE',racks:1});
assert.equal(next.cash,poor.cash);assert.equal(next.storageExpansion,poor.storageExpansion);
for(const racks of [0,3,-1,NaN]){
  next=reducer(state,{type:'EXPAND_STORAGE',racks} as never);
  assert.equal(next.cash,state.cash);assert.equal(next.storageExpansion,state.storageExpansion);
}
// The organization bonus changes usable points, never the number of structures.
const keeper={...state,employees:[{id:'keeper',name:'Teste',role:'almoxarife' as const,station:null,wage:20,skill:80,fatigue:0,morale:80,hiredDay:1,lowMoraleDays:0}]};
assert.equal(palletRackCount(keeper),palletRackCount(state));
const quote=storageExpansionQuote(keeper,1);assert.equal(quote.capacity,172.5);
next=reducer(keeper,{type:'EXPAND_STORAGE',racks:1});
assert.ok(Math.abs(storageCapacity(next)-storageCapacity(keeper)-quote.capacity)<1e-8);
// Old +300 saves and new +150 saves resume without a new counter or migration.
for(const expansion of [0,300,600,450,750]){
  const saved={...state,storageExpansion:expansion};
  const restored=restoreSnapshot(JSON.parse(JSON.stringify(captureSnapshot(saved,[],DEFAULT_SETTINGS)))).game;
  assert.equal(palletRackCount(restored),2+expansion/150);
  assert.equal(storageCapacity(restored),storageCapacity(saved));assert.equal(restored.cash,saved.cash);
}
for(let expansion=0;expansion<=6000;expansion+=150){
  const s={...state,storageExpansion:expansion,finishedLots:[],finishedGoods:{}};
  const plan=floorPlan(s),bays=expeditionBays(s);
  assert.equal(plan.palletRacks.length,palletRackCount(s));
  assert.equal(bays.filter(b=>b.rackId).length,plan.palletRacks.length*RACK_BAYS);
  assert.ok(new Set(plan.palletRacks.map(r=>r.street)).size<=RACK_STREETS);
  for(const rack of plan.palletRacks){
    const decks: number[][] = [];
    rackFrame(rack,(x,y,z,w,h,d)=>{
      if(w>=1.2 && d>=1.2) decks.push([x,y+h/2,z,w,d]);
    });
    assert.equal(decks.length,RACK_BAYS*(RACK_LEVELS-1));
    for(const [x,z] of rack.bays) for(let level=1;level<RACK_LEVELS;level++){
      assert.equal(decks.filter(([cx,top,cz,w,d])=>
        Math.abs(top-supportY(level))<1e-6 && Math.abs(cx-x)+.6<=w/2 && Math.abs(cz-z)+.6<=d/2
      ).length,1);
    }
    assert.ok(rack.point[1]-2.495>plan.north+.6);
    if(plan.palletRacks.indexOf(rack)<2)assert.deepEqual(rack.point,[plan.palletRacks.indexOf(rack)?0:-6,-3])
    else assert.ok(rack.point[1]+2.495<plan.productionNorth-1);
    assert.ok(Math.abs(rack.point[0])+1<9.5);
    assert.equal(bays.filter(b=>b.rackId===rack.id).reduce((n,b)=>n+b.levels,0),RACK_BAYS*RACK_LEVELS);
  }
  const loaded={...s,finishedGoods:{'gab-200':2000,'sup-100':1000}};
  const pallets=expeditionPallets(loaded);
  assert.deepEqual(floorPlan(loaded),plan,'Loading or emptying stock cannot build racks');
  assert.equal(pallets.reduce((n,p)=>n+p.qty,0),3000);
  assert.ok(pallets.every(p=>p.rackId||p.level===0),'No upper shelves exist without an installed rack');
  assert.ok(pallets.some(p=>p.rackId&&p.level>0),'Finished stock uses purchased upper shelves');
}
console.log('PASS: 1/2-rack pricing and capacity, default +300 expansion, cash rejection, invalid quantities, keeper bonus, legacy/new snapshot resume, four streets, 41 expansion layouts, stationary racks, 3000-piece load conservation and no unpurchased upper shelves.');
