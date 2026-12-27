import assert from 'node:assert/strict'
import {routePlanner,trafficCells,floorObstacles} from '../src/visual/navigation'
import {sceneSchedule} from '../src/visual/receiving'
import {createInitialState} from '../src/game/initialState'
import type {Point,Flow} from '../src/visual/model'
import {roadQueue} from '../src/visual/yard'
const plan=routePlanner([[-1,-1,1,1]],.5)
const path=plan([[-4,0],[0,0],[4,0]])
assert.deepEqual(path.at(-1),[4,0])
assert(path.length>=4)
for(let i=1;i<path.length;i++)for(let n=0;n<=100;n++){
 const [x,z]=path[i].map((v,j)=>v+(path[i-1][j]-v)*n/100)
 assert(Math.max(Math.abs(x),Math.abs(z))>=1.4999)
}
const s=createInitialState()
const dock=routePlanner(floorObstacles(s),.48)
assert.equal(dock([[24,5],[31,5]]).length,2)
assert(dock([[24,0],[31,0]]).length>2)
const flow=(id:string,from:Point,to:Point):Flow=>({id,employeeId:id,itemId:id,kind:'material',label:id,from,to,qty:1,unit:'kg',color:'#fff',waypoints:[from,to]})
const a=flow('a',[13,7],[23,7]),b=flow('b',[18,4],[18,10])
const cells=trafficCells(a.waypoints!)
assert([...trafficCells(b.waypoints!)].some(k=>cells.has(k)))
const [first,second]=sceneSchedule(s,[a,b])
assert(second.delay>=first.delay+first.duration-1e-9)
assert.equal(sceneSchedule(s,[a,flow('c',[13,3],[23,3])])[1].delay,0)
for(const d of [-1,1]){
 const [front,back]=roadQueue([{id:'1',start:2,end:7},{id:'2',start:2,end:9}],d)
 for(let i=0;i<=100;i++)assert(d*((front.start-back.start)*(1-i/100)+(front.end-back.end)*i/100)>=4.899)
}
console.log('PASS obstacle clearance, dock openings, shared crossings and traffic spacing')
