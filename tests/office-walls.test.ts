import assert from 'node:assert/strict'
import {createInitialState} from '../src/game/initialState'
import {officeWalls,offices,workshop,laboratoryPoint} from '../src/visual/plant-layout'
import {floorObstacles,walkPath} from '../src/visual/navigation'
import {plots,point,starter} from '../src/game/modular'
import type {Point} from '../src/visual/model'
const s=createInitialState()
s.laboratories=4
assert.equal(workshop(s)[1],laboratoryPoint(s,0)[1])
s.properties.push(...plots.map(p=>({...s.properties[0],id:p.propertyId,propertyId:p.propertyId})))
s.modules=[...starter,...plots.map((p,i)=>({lot:p.propertyId,i:1,k:'wall' as const,r:i%2}))]
const obstacles=floorObstacles(s)
function check(a:Point,b:Point){
 const path=walkPath(a,b,obstacles)
 assert.deepEqual(path.at(-1),b)
 for(let i=1;i<path.length;i++){
  const [x,z]=path[i-1],[u,v]=path[i]
  for(let j=0;j<=200;j++){
   const px=x+(u-x)*j/200,pz=z+(v-z)*j/200
   for(const w of officeWalls)assert(Math.abs(px-w.x)>w.w/2||Math.abs(pz-w.z)>w.d/2)
  }
 }
 return path
}
for(const x of offices){
 const path=check([x,6],[x,11.4])
 assert(path.length>2)
 check([x,11.4],[-24.45,workshop(s)[1]+1.4])
}
for(const c of s.modules.slice(starter.length)){
 const [x,z]=point(c)
 assert(check([x-2,z-2],[x+2,z+2]).length>2)
}
console.log('PASS three office doors, workshop and dividers across eight plots')
