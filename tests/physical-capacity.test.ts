import assert from 'node:assert/strict'
import {createInitialState} from '../src/game/initialState'
import {receiveFinished} from '../src/game/finished-goods'
import {storageAreas,outputRoom,storageProblem,billableStorage} from '../src/game/warehouse'
import {expeditionPallets,rackByPlant,rackUsage} from '../src/visual/expedition-model'
import {starter} from '../src/game/modular'
import {worker} from './crew'
const s=createInitialState()
s.stock=[];s.contracts=[];s.finishedGoods={};s.finishedLots=[]
s.employees=[worker('almoxarife')]
s.properties.push({...s.properties[0],id:'other',propertyId:'lote-0'})
s.modules=[...starter,...[0,1,2,3,8,9].map(i=>({i,lot:'lote-0',k:'rack' as const,r:0}))]
receiveFinished(s,'sup-100',88,85);s.hour++
receiveFinished(s,'gab-200',192,85)
const check=()=>{
 const a=storageAreas(s),p=expeditionPallets(s),r=rackUsage(s,p),byPlant=rackByPlant(s,p)
 assert.equal(r.occupied,a.positions.occupied)
 assert.equal(r.units,a.positions.units)
 assert.equal(r.floorPallets,a.positions.floor)
 assert.equal(r.slots,a.positions.slots)
 assert.equal(byPlant.reduce((n,x)=>n+x.occupied,0),r.occupied)
 assert.equal(byPlant.reduce((n,x)=>n+x.units,0)+r.floorUnits,r.units)
 assert.equal(new Set(p.map(x=>x.point.join()+':'+x.level)).size,p.length)
 return r
}
assert.deepEqual(check(),{slots:48,occupied:48,free:0,units:280,pallets:51,floorUnits:12,floorPallets:3})
assert.equal(billableStorage(s),224)
assert.equal(storageAreas(s).production.free,0)
assert.equal(outputRoom(s,'gab-200',10),0)
const prior=structuredClone(s)
s.modules.push({lot:'lote-0',i:10,k:'rack',r:0})
assert.equal(check().floorPallets,0)
assert.equal(check().free,3)
assert.equal(storageProblem(s,prior),'Produtos acabados')
assert.equal(outputRoom(s,'gab-200',20),12)
receiveFinished(s,'gab-200',9,85)
assert.equal(check().free,0)
assert.equal(outputRoom(s,'gab-200',10),3)
assert.equal(outputRoom(s,'red-300',10),0)
s.hour+=24
assert.equal(outputRoom(s,'gab-200',10),0)
s.employees=[]
assert.equal(check().free,0)
s.contracts=[{id:'a',productId:'sup-100',status:'ativo',nextDueDay:1,unitsPerDelivery:1,deliveriesDone:0,deliveriesTotal:1} as typeof s.contracts[number]]
for(let i=1;i<=88;i++){
 s.contracts[0].unitsPerDelivery=i
 check()
}
console.log('PASS 2 plants, 280 pieces, 51 pallets, floor, extra rack, partial lots and destination splits')
import {beginMoves,manifest} from '../src/game/movement'
beginMoves(s)
s.movement!.staged.a=manifest(s,'a')
assert.equal(storageAreas(s).dispatch,88)
assert.equal(check().free,3)
s.shipments.push({id:'test',kind:'recebimento',itemId:'bem:gab-200',status:'em_transito',qty:9} as typeof s.shipments[number])
assert.equal(storageAreas(s).positions.reserved,3)
assert.equal(storageAreas(s).positions.free,0)
assert.equal(check().free,3) // Physically empty, reserved for incoming goods.
assert.equal(outputRoom(s,'gab-200',3),0)
