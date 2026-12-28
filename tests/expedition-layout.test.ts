import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/initialState';
import { storageCapacity } from '../src/game/selectors';
import { productPackaging } from '../src/game/finished-goods';
import { floorPlan, laboratoryPoint } from '../src/visual/plant-layout';
import { expeditionAddresses, expeditionLots, expeditionPallets, palletForLot } from '../src/visual/expedition-model';
import { dockExitPath } from '../src/visual/dock-layout';
import { machinePoint, employeePlace, type PendingSale } from '../src/visual/model';
import type { GameState, Contract } from '../src/game/types';

function fixture(){
  const s=createInitialState();s.hour=177*24+12;s.storageExpansion=1380-storageCapacity(s);s.laboratories=1;
  s.equipment=Array.from({length:3},(_,i)=>({...s.equipment[0],id:`eq-${i}`,operators:[]}));
  s.finishedLots=[];s.finishedGoods={};
  for(const [productId,n,qty] of [['sup-100',12,10],['gab-200',20,8],['red-300',6,8]] as const){
    for(let i=0;i<n;i++)s.finishedLots.push({id:`${productId}-${i}`,productId,qty,quality:85,source:'automatico',createdHour:s.hour-(n-i)*24});
    s.finishedGoods[productId]=n*qty;
  }
  s.contracts=[{id:'reserve',kind:'avulso',clientId:'fixture',client:'Teste',productId:'sup-100',unitsPerDelivery:30,deliveriesTotal:1,deliveriesDone:0,pricePerUnit:70,qualityRequired:70,intervalDays:2,nextDueDay:179,penalty:100,lateDays:0,status:'ativo',proposed:{unitsPerDelivery:30,intervalDays:2,qualityRequired:70},signedDay:178,signedBy:null} satisfies Contract];
  return s;
}
function check(s:GameState,pending:PendingSale[]=[]){
  const before=JSON.stringify([s,pending]),plan=floorPlan(s),pallets=expeditionPallets(s,pending);
  const occupied=new Set<string>(),destinations=new Map<string,string>();
  const expected=new Map<string,number>(),actual=new Map<string,number>();
  const key=(l:ReturnType<typeof expeditionLots>[number])=>`${l.zone}:${l.contractId??''}:${l.id}`;
  for(const lot of expeditionLots(s,pending))expected.set(key(lot),(expected.get(key(lot))??0)+lot.qty);
  for(const p of pallets){
    const [x,z]=p.point,address=`${x},${z}:${p.level}`;
    assert.ok(!occupied.has(address),'No pallets occupy the same shelf address');occupied.add(address);
    assert.ok(Number.isInteger(p.level)&&p.level>=0&&p.level<3);
    if(p.rackId){
      const rack=[...plan.palletRacks,...plan.mixedRacks].find(r=>r.id===p.rackId)
      assert.ok(rack?.bays.some(([a,b])=>x===a&&z===b),'Stored product must occupy an installed bay')
      for(let i=0;i<s.equipment.length;i++){
        const [mx,mz]=machinePoint(i,s)
        assert.ok(Math.abs(x-mx)>2.74||Math.abs(z-mz)>2.16,'Rack overlaps a machine')
      }
    }else{
    assert.ok(plan.logisticsAreas.some(a=>Math.abs(x-a.center[0])+.94<a.size[0]/2&&Math.abs(z-a.center[1])+.94<a.size[1]/2),'Pallet is entirely inside expedition');
    for(const area of plan.sectors.filter(a=>a.id!=='logistica'))assert.ok(Math.abs(x-area.center[0])>.94+area.size[0]/2||Math.abs(z-area.center[1])>.94+area.size[1]/2,'Pallet cannot enter another work sector');
    }
    const cell=p.point.join(',');assert.ok(!destinations.has(cell)||destinations.get(cell)===p.lot.zone,'Each rack serves only one destination');destinations.set(cell,p.lot.zone);
    const pack=productPackaging(p.lot.productId);
    assert.ok(p.overflowLots||p.qty<=pack.unitsPerPack*pack.packsPerPallet);
    for(const lot of p.overflowLots??[{...p.lot,qty:p.qty}])actual.set(key(lot),(actual.get(key(lot))??0)+lot.qty);
    assert.ok(palletForLot(pallets,p.lot.zone,p.lot.productId,p.lot.id));
  }
  assert.deepEqual([...actual].sort(),[...expected].sort(),'Every lot, product, destination and piece is preserved');
  assert.equal(JSON.stringify([s,pending]),before,'Rendering cannot modify the save');
  return {plan,pallets};
}
const state=fixture();
const pending:PendingSale[]=[{productId:'gab-200',label:'Gabinete',lotId:'waiting-gab',qty:12,soldAtHour:state.hour-8},{productId:'red-300',label:'Redutor',lotId:'waiting-red',qty:8,soldAtHour:state.hour-8}];
const {plan,pallets}=check(state,pending);
assert.equal(new Set(state.equipment.map((_,i)=>machinePoint(i,state)[1])).size,1,'Three machine slots use one production row');
assert.equal(plan.sectors.find(s=>s.id==='pd')!.size[0],4.5,'One lab uses a compact research area');
assert.ok(pallets.some(p=>p.point[0]<10),'The freed central floor must be used');
assert.ok(new Set(pallets.map(p=>p.point[0])).size>3,'Pallets use more than three long lanes');
const lab=laboratoryPoint(state,0);
state.employees=[{id:'researcher',name:'Teste',role:'pesquisador',station:null,wage:20,skill:80,fatigue:0,morale:80,hiredDay:1,lowMoraleDays:0}];
assert.equal(employeePlace(state,0).task,"Intervalo no RH");
state.hour-=1; // Check the laboratory position during working hours.
assert.deepEqual(employeePlace(state,0).point,[lab[0],lab[1]+1.4]);
// Outbound loads turn into row gaps and travel in clear aisles, not through pallets.
for(const p of pallets){
  const path=dockExitPath(p.lot.zone==='contrato'?2:3,p.point,plan.productionNorth-.5);
  for(let i=1;i<path.length-1;i++){
    const [a,b]=[path[i],path[i+1]];
    for(const other of pallets){
      const dx=b[0]-a[0],dz=b[1]-a[1],length=dx*dx+dz*dz;
      const t=length?Math.max(0,Math.min(1,((other.point[0]-a[0])*dx+(other.point[1]-a[1])*dz)/length)):0;
      assert.ok(Math.hypot(other.point[0]-a[0]-t*dx,other.point[1]-a[1]-t*dz)>.9,'Dock route enters a stored pallet');
    }
  }
}
const dense=fixture();dense.finishedLots=[];dense.finishedGoods={};
for(let i=0;i<1500;i++){
  const productId=i%2?'sup-100':'gab-200';
  dense.finishedLots.push({id:`fragment-${i}`,productId,qty:1,source:'ordem',orderId:`of-${i}`,quality:85,createdHour:dense.hour-i});
  dense.finishedGoods[productId]=(dense.finishedGoods[productId]??0)+1;
}
const waiting=Array.from({length:200},(_,i)=>({productId:'red-300',label:'Redutor',lotId:`sold-${i}`,qty:1,soldAtHour:dense.hour-1}));
const overloaded=check(dense,waiting);
assert.deepEqual(overloaded.plan,plan,'Extra products or lot fragments cannot enlarge the building');
assert.ok(overloaded.pallets.some(p=>p.overflowLots),'Extreme fragmentation uses an explicit rack summary');
assert.equal(new Set(overloaded.pallets.map(p=>p.lot.zone)).size,3,'Overflow never hides another destination');
assert.ok(overloaded.pallets.length<=expeditionAddresses(dense).length*3);
const empty=fixture();empty.finishedLots=[];empty.finishedGoods={};assert.deepEqual(floorPlan(empty),plan);
console.log(JSON.stringify({passed:true,capacity:storageCapacity(state),floorDepth:plan.depth,floorBays:expeditionAddresses(state).length,normalPallets:pallets.length,normalPieces:pallets.reduce((n,p)=>n+p.qty,0),fragmentedPieces:1700,cases:['compact production and research','multiple pallet columns','separate destinations and batches','clear dock routes','researcher follows laboratory','fixed footprint at all stock levels','exact overflow manifests','immutable saves']},null,2));
