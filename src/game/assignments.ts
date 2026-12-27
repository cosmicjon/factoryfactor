import {DELEGATION_AREAS} from './delegation'
import {roles, type Job} from './movement'
import {equipmentModel} from './content'
import type {GameState} from './types'

// Clean live assignments only. Completed work and partial loads remain historical.
export function reconcileAssignments(s:GameState){
  const members=new Map(s.employees.map(e=>[e.id,e]))
  for(const a of DELEGATION_AREAS){
    const id=s.areaLeads?.[a.id]
    if(id&&members.get(id)?.role!==a.role)delete s.areaLeads![a.id]
  }
  for(const job of Object.keys(roles) as Job[]){
    const id=s.movementLeads?.[job]
    if(!id)continue
    const person=members.get(id)
    if(!person||!roles[job].includes(person.role))delete s.movementLeads![job]
  }
  for(const eq of s.equipment){
    eq.operators=eq.operators.filter(id=>{
      const e=members.get(id)
      return e?.role==='operador'&&e.station===eq.id
    })
    if(eq.status==='operando'&&eq.operators.length<equipmentModel(eq.modelId).operatorsRequired)
      eq.status='parado'
  }
  if(s.postCovers)s.postCovers=s.postCovers.filter(c=>{
    const machine=s.equipment.find(q=>q.id===c.machine)
    const owner=members.get(c.owner)
    if(!machine||owner?.role!=='operador'||owner.station)return false
    if(machine.operators.includes(c.cover))return true
    // A replacement left mid-shift. Keep the original post reserved.
    if(machine.operators.length<equipmentModel(machine.modelId).operatorsRequired){
      machine.operators.push(owner.id)
      owner.station=machine.id
    }
    return false
  })
  for(const e of s.employees)if(e.station&&!s.equipment.some(q=>q.id===e.station&&q.operators.includes(e.id)))e.station=null
}

// Covers last one simulated hour. Renew only if the titular is still unavailable.
// A manual reassignment, sale or permanent departure supersedes this record.
export function restorePosts(s:GameState){
  for(const c of s.postCovers??[]){
    const machine=s.equipment.find(q=>q.id===c.machine)
    const owner=s.employees.find(e=>e.id===c.owner&&e.role==='operador')
    const cover=s.employees.find(e=>e.id===c.cover&&e.station===c.machine)
    if(!machine||!owner||owner.station||!cover||!machine.operators.includes(c.cover))continue
    machine.operators=machine.operators.map(id=>id===c.cover?owner.id:id)
    owner.station=machine.id
    cover.station=null
  }
  delete s.postCovers
}
