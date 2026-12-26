import assert from 'node:assert/strict'
import {beginMoves,schedule} from '../src/game/movement'
import {createInitialState} from '../src/game/initialState'
import {worker} from './crew'
import {visits,pose,bays} from '../src/visual/yard'
import {sceneSchedule} from '../src/visual/receiving'
import {withApproaches} from '../src/visual/walking'
import type {Flow} from '../src/visual/model'

const s=createInitialState()
s.employees=Array.from({length:8},(_,i)=>worker('almoxarife',String(i)))
beginMoves(s)
const flows:Flow[]=[]
for(const n of bays){
 for(let i=0;i<6;i++){
   const id=n+'-'+i
   flows.push({id,taskKey:id,employeeId:String(i),kind:n===1?'recebimento':n===2?'entrega':'venda',stage:'saida',itemId:'aco-1020',from:[23,5],to:[31,5],unit:'un.',label:'Teste',qty:10,color:'#fff'})
 }
}
const rows=visits(s,withApproaches(sceneSchedule(s,flows),s))
for(const n of bays){
 const line=rows.filter(v=>v.bay===n)
 assert.equal(line.length,6)
 for(let i=1;i<line.length;i++)assert(line[i].start>=line[i-1].end-1e-8)
 for(let frame=0;frame<=1000;frame++){
   const cars=line.map((v,i)=>pose(v,frame/1000,i,line)).filter(q=>q.visible)
   assert(cars.filter(q=>q.stage!=='Espera').length<=1)
   assert(cars.filter(q=>q.stage==='Espera').length<=6)
   assert(cars.every(q=>Number.isFinite(q.x+q.z+q.yaw)))
 }
}
const split=visits(s,sceneSchedule(s,[flows[12],{...flows[12],id:'extra'}]))
assert.equal(split.length,1)
assert.equal(split[0].qty,20)
assert.equal(visits(s,sceneSchedule(s,[{...flows[12],stage:'aguardando'}])).length,0)
for(const job of ['entrega','expedicao_balcao'] as const){
 beginMoves(s)
 for(let i=0;i<10;i++)schedule(s,[{job,key:String(i),qty:100,label:'Teste'}])
 assert(s.movement!.done.reduce((sum,t)=>sum+t.minutes,0)<=60)
 assert(s.movement!.waiting.some(t=>t.reason.includes('Doca')))
}
beginMoves(s)
assert(!schedule(s,[{job:'entrega',key:'gigante',qty:1800,label:'Longa'}]))
assert(!schedule(s,[{job:'entrega',key:'outra',qty:1,label:'Curta'}]))
const held=visits(s,[]).filter(v=>v.bay===2)
assert(held[0].held)
assert.equal(pose(held[1],.5,1,held).stage,'Espera')
console.log('PASS yard')

import {gateOpening} from '../src/visual/yard'
import {approach} from '../src/visual/annex'
import {plots,connected} from '../src/game/modular'
for(const bay of bays){
 const line=rows.filter(v=>v.bay===bay)
 let crossings=0
 for(let i=0;i<=5000;i++){
   const p=i/5000
   line.forEach((v,j)=>{
     const position=pose(v,p,j,line)
     if(position.visible&&Math.abs(Math.abs(position.x)-44)<2){
       assert.equal(gateOpening(v,p),1)
       crossings++
     }
   })
 }
 assert(crossings>0)
}
assert(connected(plots.map(p=>p.propertyId)))
for(const p of plots){
 assert(Math.abs(p.x)-12>52)
 const path=approach(undefined,[p.x,p.z])
 assert(path.some(([x,z])=>Math.abs(x)===55&&Math.abs(z)===16))
}
console.log('PASS open barriers on all three crossings, road clearance and eight annexes')
