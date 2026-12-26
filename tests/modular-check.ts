import {createInitialState} from '../src/game/initialState'
import {reducer} from '../src/game/reducer'
import {tick} from '../src/game/engine'
import {machineSlots} from '../src/game/properties'
import {storageCapacity} from '../src/game/selectors'
import {floorPlan,equipmentPoint} from '../src/visual/plant-layout'
import assert from 'node:assert/strict'
let s=createInitialState()
s.tutorialCompleted=true
const a=storageCapacity(s),b=machineSlots(s),n=floorPlan(s).north
s=reducer(s,{type:'RENT_PROPERTY',propertyId:'lote-6'})
assert.equal(s.properties.length,1)
s=reducer(s,{type:'RENT_PROPERTY',propertyId:'lote-4'})
assert.equal(s.properties.length,2)
assert.equal(storageCapacity(s),a)
assert.equal(machineSlots(s),b)
const cash=s.cash,c={lot:'lote-4',i:0,k:'bay' as const,r:0}
s=reducer(s,{type:'BUILD_PLAN',cells:[c,c]})
assert.equal(s.cash,cash)
s=reducer(s,{type:'BUILD_PLAN',cells:[c,{...c,i:2,k:'rack'}]})
assert.equal(machineSlots(s),b+1)
assert.equal(s.cash,cash-8400)
assert.equal(storageCapacity(s),a+150)
assert.equal(floorPlan(s).north,n)
s=reducer(s,{type:'MOVE_BAY',index:0,dest:b})
assert.deepEqual(equipmentPoint(s,0),[38,-16])
s=reducer(s,{type:'RELEASE_PROPERTY',unitId:s.properties[1].id})
assert.equal(s.properties.length,2)
s=JSON.parse(JSON.stringify(s))
for(let i=1;i<=2400;i++){s=tick(s);assert(Number.isFinite(s.cash));if(i%240===0)assert.deepEqual(equipmentPoint(s,0),[38,-16])}
console.log('OK',s.hour,s.cash)

import {inventory,home,starter,quote} from '../src/game/modular'
const h=createInitialState()
const plan=[...starter,{lot:home,i:0,k:'locker' as const,r:0}]
assert.equal(quote(h,inventory(h)),0)
const bought=reducer(h,{type:'BUILD_PLAN',cells:plan})
assert.equal(storageCapacity(bought),960)
assert.equal(bought.cash,h.cash-1650)
const moved=reducer(bought,{type:'BUILD_PLAN',cells:plan.map(c=>c.i===0?{...c,i:1}:c)})
assert.equal(moved.cash,bought.cash-250)
assert.equal(storageCapacity(moved),960)
const full=reducer(moved,{type:'BUILD_PLAN',cells:inventory(moved).filter(c=>c.k!=='rack')})
assert.equal(storageCapacity(full),960)
const inventoryPlan=[...inventory(s),{lot:home,i:2,k:'bay' as const,r:0}]
const renovated=reducer(s,{type:'BUILD_PLAN',cells:inventoryPlan})
assert.equal(machineSlots(renovated),machineSlots(s)+1)
assert.deepEqual(equipmentPoint(renovated,0),[38,-16])
assert.equal(floorPlan(renovated).palletRacks.length,3)
console.log('OK starter, transfer, charge, capacity, invalid demolition')
