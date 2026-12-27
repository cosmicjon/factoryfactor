import assert from 'node:assert/strict'
import {worker} from './crew'
import {createInitialState} from '../src/game/initialState'
import {starter,home} from '../src/game/modular'
import {defaults} from '../src/game/kanban'
import {orderStock} from '../src/game/engine'
import {storageAreas,plantStorage,physicalKanban} from '../src/game/warehouse'
import {materialBins,shelfSlices} from '../src/visual/warehouse-layout'
import {rackUsage,expeditionPallets} from '../src/visual/expedition-model'
import {emptyFrame} from '../src/visual/model'
import {inspect} from '../src/visual/inspection'
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const s=createInitialState()
s.cash=100000
s.modules=[...starter,{lot:home,i:5,k:'shelf',r:0},{lot:home,i:0,k:'warehouse',r:0}]
s.stock=[{...s.stock[0],itemId:'aco-1020',qty:140}]
s.kanban={...defaults(),bins:[{'aco-1020':51}]}
s.finishedGoods={'sup-100':74,'gab-200':40}
s.finishedLots=[]
s.contracts=[]
close(plantStorage(s,home),1140)
s.employees=[worker('almoxarife')]
assert.ok(orderStock(s,'aco-1020',637))
const a=storageAreas(s)
close(a.capacity,1297.5)
close(a.capacity,plantStorage(s,home))
close(a.warehouse.capacity,862.5)
close(a.production.used,345) // 12 of 12 occupied
close(a.warehouse.reserved,637)
close(a.warehouse.free,136.5)
close(a.kanban.used,51)
close(a.used+a.free+a.reserved,a.capacity)
close(materialBins(s).reduce((v,b)=>v+b.used,0),89)
assert.equal(rackUsage(s).occupied,12)
assert.equal(rackUsage(s).units,114)
assert.match(inspect(s,emptyFrame(8),'kanban-0').detail,/51 kg/)
s.finishedGoods={'gab-200':114}
const r=rackUsage(s)
assert.equal(r.free,0)
assert.equal(r.floorUnits,66)
assert.equal(r.floorPallets,17)
assert.equal(r.units,114)
assert.equal(expeditionPallets(s).filter(p=>p.rackId).length,12)
s.stock[0].qty=0
assert.deepEqual(physicalKanban(s),[{}])
close(storageAreas(s).kanban.used,0)
const mix=Array.from({length:14},(_,i)=>({itemId:String(i),qty:1+i,volume:.8}))
const parts=shelfSlices(mix,150,12)
for(const l of mix)close(parts.filter(p=>p.itemId===l.itemId).reduce((v,p)=>v+p.qty,0),l.qty)
close(parts.reduce((v,p)=>v+p.height,0)/12,84/150)
console.log('PASS stock, reservations, picking, rack positions and floor overflow')
