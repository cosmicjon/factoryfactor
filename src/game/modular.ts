import type {GameState} from './types'
export const lotOrigin=66
export const plots=Array.from({length:8},(_,i)=>({
 propertyId:'lote-'+i,name:'Lote '+(i+1)+' · '+(i<4?'Oeste':'Leste'),
 x:(i<4?-1:1)*(lotOrigin+24*Math.floor(i%4/2)),z:i%2?10:-10,
 capacity:0,machineSlots:0,price:18000+i*1200,monthlyRent:450+i*30,
 acquirable:true,description:'Terreno industrial • 480 m²',region:'interior' as const,size:'pequeno' as const
}))
export const plot=(id:string)=>plots.find(p=>p.propertyId===id)
export function connected(ids:string[]){
 const pending=ids.filter(id=>plot(id)),seen=plots.filter(p=>pending.includes(p.propertyId)&&Math.abs(p.x)===lotOrigin)
 for(const a of seen)for(const b of plots)if(pending.includes(b.propertyId)&&!seen.includes(b)&&Math.abs(a.x-b.x)+Math.abs(a.z-b.z)<=24)seen.push(b)
 return seen.length===pending.length
}
export const parts={
 warehouse:['Rack de almoxarifado',3200,'#326c80','M'],locker:['Armário de peças',1650,'#6c5495','A'],shelf:['Estante Kanban',2600,'#346791','E'],
 bay:['Produção',3600,'#137a74','P'],rack:['Porta-pallets',4800,'#a45c18','R'],
 floor:['Piso industrial',550,'#547588','▤'],wall:['Divisória',780,'#495469','━'],
 aisle:['Corredor',650,'#356681','↔'],gate:['Passagem',1250,'#65599a','Π']
} as const
export type Cell={lot:string,i:number,k:keyof typeof parts,r:number}
export function point(c:Cell):[number,number]{
 if(c.lot===home)return [-6+c.i%3*6,-9+Math.floor(c.i/3)*6]
 const p=plot(c.lot)!
 return [p.x-9+c.i%4*6,p.z-6+Math.floor(c.i/4)*6]
}
export const same=(a:Cell,b:Cell)=>a.i===b.i&&a.lot===b.lot
export const extras=(s:GameState,k:Cell['k'])=>(s.modules||[]).filter(c=>c.k===k&&c.lot!==home)
export function quote(s:GameState,next:Cell[]){
 const old=inventory(s)
 if(!next.some(c=>c.lot===home))next=[...starter,...next]
 let cost=0
 for(const k of Object.keys(parts) as Cell['k'][]){
 const removed=old.filter(c=>c.k===k&&!next.some(d=>same(c,d)&&d.k===k&&d.r===c.r)).length
 const added=next.filter(c=>c.k===k&&!old.some(d=>same(c,d)&&d.k===k&&d.r===c.r)).length
 cost+=Math.min(removed,added)*250+Math.max(0,added-removed)*parts[k][1]+Math.max(0,removed-added)*150
 }
 return cost
}
export function problem(s:GameState,cells:Cell[]){
 for(const c of cells){
 if((c.lot!==home&&!plot(c.lot))||!s.properties.some(p=>p.propertyId===c.lot)||!Object.prototype.hasOwnProperty.call(parts,c.k)||!Number.isInteger(c.i)||c.i<0||c.i>=(c.lot===home?9:12)||![0,1,2,3].includes(c.r))return 'Posição inválida'
 if(cells.filter(d=>same(c,d)).length>1)return 'Espaço ocupado'
 if(c.lot!==home&&[4,5,6,7].includes(c.i)&&!['floor','aisle','gate'].includes(c.k))return 'Reserve a faixa central para passagem'
 }
 if(cells.some(c=>c.lot===home)){
 if(cells.filter(c=>c.lot===home&&c.k==='rack').length<2)return 'Mantenha dois porta-pallets para o fluxo de saída.'
 if(!cells.some(c=>c.lot===home&&c.k==='bay'))return 'Mantenha uma vaga no galpão.'
 }
 return ''
}

export const home='heranca-interior'
export const starter:Cell[]=[6,7,8,3,4].map((i,n)=>({lot:home,i,k:n<3?'bay':'rack',r:0}))
// Older saves only recorded annexes. Supply the inherited layout without posting a purchase.
export function inventory(s:GameState){
 const list=s.modules??[]
 return list.some(c=>c.lot===home)?list:[...starter,...list]
}
export const inside=(s:GameState,k:Cell['k'])=>inventory(s).filter(c=>c.lot===home&&c.k===k)
export const capacityOf=(k:Cell['k'])=>k==='rack'||k==='warehouse'?150:k==='locker'?60:k==='shelf'?90:0
export const storeBonus=(s:GameState)=>inventory(s).reduce((n,c)=>n+capacityOf(c.k),0)-300

