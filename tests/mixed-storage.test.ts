import assert from 'node:assert/strict'
import {createInitialState} from '../src/game/initialState'
import {starter,home} from '../src/game/modular'
import {storageAreas,outputRoom,fits} from '../src/game/warehouse'
import {materialBins} from '../src/visual/warehouse-layout'
import {expeditionPallets,rackUsage} from '../src/visual/expedition-model'
import {floorPlan} from '../src/visual/plant-layout'
import {inspect} from '../src/visual/inspection'
import {emptyFrame} from '../src/visual/model'

const s=createInitialState()
s.modules=[...starter,...[0,1].map(i=>({lot:home,i,k:'rack' as const,r:0}))]
s.stock=[{...s.stock[0],itemId:'aco-1020',qty:600}]
s.finishedLots=[];s.contracts=[];s.employees=[]
const plan=floorPlan(s)
assert.equal(plan.mixedRacks.length,5)
for(const {point:[x,z]} of plan.mixedRacks){
  assert(Math.abs(x)+1.5<=9.5 && z-.9>=plan.north+1.5 && z+.9<plan.productionNorth-1)
}
for(let materials=0;materials<=15;materials++){
  s.stock[0].qty=600+materials*25
  s.finishedGoods={'gab-200':(39-materials)*4}
  const {positions,mixed}=storageAreas(s)
  assert.equal(positions.slots,39)
  assert.equal(positions.free,0)
  assert.equal(mixed.materials,materials)
  assert.equal(mixed.products,15-materials)
  assert.equal(rackUsage(s).occupied,39)
  assert.equal(outputRoom(s,'gab-200',1),0)
  assert(!fits(s,'aco-1020',1))
  const addresses=expeditionPallets(s).filter(p=>p.rackId?.startsWith('MX-')).map(p=>p.point.join()+':'+p.level)
  for(const b of materialBins(s))if(b.mixedIndex!==undefined)addresses.push(b.point.join()+':'+b.mixedIndex%3)
  assert.equal(new Set(addresses).size,15)
  assert.equal(addresses.length,15)
  assert.match(inspect(s,emptyFrame(8),'MX-1').detail,/3\/3/)
}
s.stock[0].qty=601
assert.equal(storageAreas(s).mixed.free,14)
assert.equal(outputRoom(s,'gab-200',60),56)
s.shipments.push({id:'in',kind:'recebimento',itemId:'aco-1020',qty:349,status:'em_transito'} as typeof s.shipments[number])
assert.equal(storageAreas(s).mixed.reserved,13)
assert.equal(outputRoom(s,'gab-200',60),4)
assert(fits(s,'bem:gab-200',4))
assert(!fits(s,'bem:gab-200',5))
console.log('PASS 24 + 15 addresses, every split, partial loads and pending receipts')
