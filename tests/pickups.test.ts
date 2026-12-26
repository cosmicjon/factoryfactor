import assert from 'node:assert/strict'
import {arrivalTime,deadline,expire,loss,mood,queue} from '../src/game/pickups'
import {createInitialState} from '../src/game/initialState'
import {tick} from '../src/game/engine'
import {reducer} from '../src/game/reducer'
import {beginMoves} from '../src/game/movement'
import {receiveFinished} from '../src/game/finished-goods'
import {demandFor} from '../src/game/selectors'
import {visits,pose} from '../src/visual/yard'
assert.deepEqual([14,15,29,30,59,60,299,300].map(mood),['','😒','😒','😠','😠','😡','😡','🤬'])
assert.equal(deadline(480),900)
assert.equal(deadline(720),1110)
assert.equal(arrivalTime(19),32*60)
let s=createInitialState()
s.hour=14;s.paused=false;beginMoves(s)
const id='sup-100'
receiveFinished(s,id,70,80)
s.counterQuotes={[id]:Array.from({length:10},(_,i)=>({qty:2,cents:4200,ticket:i+1,arrival:i===0?480:720}))}
s.nextPickup=10
s.movement!.orders[id]=20
const product=s.products.find(p=>p.id===id)!
const base=demandFor(s,product)
const cars=visits(s,[])
assert.equal(cars.length,10)
assert.equal(cars.filter((v,i)=>pose(v,.8,i,cars).visible).length,6)
assert.equal(expire(s,899).count,0)
assert.equal(expire(s,900).count,1)
assert.equal(s.movement!.orders[id],18)
assert.equal(loss(s),5)
assert.equal(demandFor(s,product),base*.95)
s.hour=18
assert.equal(expire(s,1109).count,0)
const closed=reducer(s,{type:'PICKUP_CLOSE',hour:18})
assert.equal(queue(closed).length,0)
assert.equal(queue(s).length,9)
assert.equal(loss(closed),40)
assert.equal(closed.finishedGoods[id],70)
assert.equal(closed.cash,s.cash)
assert.equal(closed.movement!.orders[id],undefined)
assert.equal(expire(closed,1110).count,0)
expire(closed,2550)
assert.equal(loss(closed),0)
const skipped=tick(JSON.parse(JSON.stringify(s)))
assert.equal(skipped.pickupHistory?.length,10)
assert(queue(skipped).every(r=>r.arrival===32*60))
console.log('PASS cutoff, expiry, capacity, recovery, persistence, no phantom revenue')
