import assert from 'node:assert/strict'
import {plots,connected,lotOrigin} from '../src/game/modular'
import {annexEdges,solidEdges,approach} from '../src/visual/annex'
import {createInitialState} from '../src/game/initialState'
import {routePlanner,floorObstacles} from '../src/visual/navigation'

assert.equal(annexEdges([]).length,0)
assert.equal(annexEdges(plots.slice(0,1)).length,4)
assert.equal(annexEdges(plots.slice(0,2)).length,6)
assert.equal(annexEdges(plots).length,16)
let layouts=0
for(let mask=1;mask<256;mask++){
 const lots=plots.filter((_,i)=>mask&(1<<i))
 if(!connected(lots.map(l=>l.propertyId)))continue
 layouts++
 const edges=annexEdges(lots)
 const s=createInitialState()
 s.properties.push(...lots.map(p=>({...s.properties[0],propertyId:p.propertyId,id:p.propertyId})))
 const route=routePlanner(floorObstacles(s),.48)
 assert.equal(edges.filter(e=>e.gate).length,lots.filter(l=>Math.abs(l.x)===lotOrigin).length)
 for(const l of lots){
   const path=approach(s,[l.x,l.z])
   const planned=route(path)
   assert.deepEqual(planned.at(-1),[l.x,l.z])
   for(const [i,[x,z]] of planned.entries()){
     if(!i)continue
     const [a,b]=planned[i-1]
     for(const w of edges.flatMap(solidEdges)){
       if(Math.max(a,x)<w.x-w.w/2||Math.min(a,x)>w.x+w.w/2||Math.max(b,z)<w.z-w.d/2||Math.min(b,z)>w.z+w.d/2)continue
       for(let j=0;j<=100;j++)
         assert(Math.abs(a+(x-a)*j/100-w.x)>=w.w/2||Math.abs(b+(z-b)*j/100-w.z)>=w.d/2)
     }
   }
 }
}
console.log('PASS',layouts,'connected layouts')
