import {useMemo} from 'react'
import {RACK_BAYS,RACK_LEVELS} from '../../game/storage-expansion'
import {materialSlots,physicalKanban} from '../../game/warehouse'
import {volume,shelves} from '../../game/kanban'
import {equipmentPoint} from '../../visual/plant-layout'
import {rackByPlant} from '../../visual/expedition-model'
import {point} from '../../game/modular'
import {storageAreas,storageProblem,points} from '../../game/warehouse'
import {useState,useEffect} from 'react'
import {useGame} from '../../game/context'
import {home,inventory,starter,connected,plots,parts,quote,problem,same,type Cell} from '../../game/modular'
import {plannedState,machineSlots,missingForPropertyCredit} from '../../game/properties'
import {availableCash,formatMoney} from '../../game/selectors'
import './modules.css'
type Tool=Cell['k']|'move'|'remove'|'turn'
const tools={...Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,v[0]])),move:'Mover',turn:'Girar',remove:'Remover'}
export function PropertiesPanel({onLocateUnit}:{onLocateUnit?:(id:string)=>void}={}){
 const {state:s,dispatch}=useGame()
 const [idx,choose]=useState(-1),[tool,setTool]=useState<Tool>('bay'),[origin,pick]=useState(-1)
 const [history,record]=useState<Cell[][]>([]),[redo,store]=useState<Cell[][]>([])
 const [selected,select]=useState(0),[dest,target]=useState(0)
 const [saved,save]=useState<Cell[]>(()=>{try{return JSON.parse(localStorage.getItem('ff-layout-v1')||'[]')}catch{return []}})
 const [term,months]=useState(24),[notice,tell]=useState('')
 const central=idx<0
 const p=central?{...plots[0],propertyId:home,name:'Galpão inicial',x:0,z:-3}:plots[idx],lot=p.propertyId,unit=s.properties.find(u=>u.propertyId===lot)
 const ids=s.properties.map(u=>u.propertyId)
 const cells=history[history.length-1]??inventory(s),local=cells.filter(c=>c.lot===lot)
 useEffect(()=>{
   const send=(detail:unknown)=>window.dispatchEvent(new CustomEvent('ff:preview',{detail}))
   if(unit&&history.length)send({id:unit.id,cells})
   return ()=>{send(null)}
 },[history,unit?.id])
 const usage=useMemoUsage(s,lot)
 const at=(i:number)=>local.find(c=>c.i===i)
 const cost=quote(s,cells),draft=plannedState(s,cells),cash=availableCash(s)
 const error=problem(s,cells)||(machineSlots(draft)<s.equipment.length?'Há máquinas sem vaga':storageProblem(s,draft)?storageProblem(s,draft)+' sem espaço para estoque e reservas':cost>cash?'Saldo insuficiente':'')
 function change(next:Cell[]){
 const reason=problem(s,next)
 if(reason){tell(reason);return}
 record([...history,next]);store([]);pick(-1);tell('')
 }
 function click(i:number){
 const c=at(i),rest=cells.filter(d=>!c||!same(c,d))
 if(tool==='move'){
 if(origin<0){if(c)pick(i);return}
 if(!c)change(cells.map(d=>d===at(origin)?{...d,i}:d))
 else pick(i)
 }else if(tool==='turn'){if(c&&['shelf','wall','gate','bay'].includes(c.k))change(cells.map(d=>d===c?{...c,r:(c.r+1)%4}:d));else tell('Gire uma estante, divisória, passagem ou vaga de produção.')}
 else if(tool==='remove'){if(c)change(rest)}
 else if(!c)change([...cells,{lot,i,k:tool,r:0}])
 else tell('Use Mover ou Remover para liberar a posição.')
 }
 function preset(count:number,racks:number){
 if(central){
   const next=cells.filter(c=>c.lot!==home)
   const list=[...starter]
   if(count===4)list.push({lot,i:5,k:'bay',r:0},{lot,i:0,k:'shelf',r:0})
   if(count===0)list.push({lot,i:5,k:'rack',r:0},{lot,i:0,k:'rack',r:0},{lot,i:1,k:'warehouse',r:0})
   if(count===2)list.push({lot,i:0,k:'locker',r:0},{lot,i:2,k:'shelf',r:0})
   change([...next,...list]);return
 }
 const slots=[0,1,2,3,8,9,10,11].sort((a,b)=>Math.abs(p.x-9+a%4*6)-Math.abs(p.x-9+b%4*6))
 const next=cells.filter(c=>c.lot!==lot)
 slots.slice(0,count+racks).forEach((i,n)=>next.push({lot,i,k:n<racks?(n%2?'warehouse':'rack'):'bay',r:0}))
 for(let i=4;i<=7;i++)next.push({lot,i,k:'aisle',r:0})
 change(next)
 }
 function reset(){record([]);store([]);pick(-1);tell('')}
 function recommend(){
   const {warehouse,production}=storageAreas(draft)
   const needsRack=Math.max(warehouse.load,production.load)>.7
   const kind=warehouse.load>production.load?'warehouse':'rack'
   const candidates=(central?[0,1,2,3,4,5,6,7,8]:[0,1,2,3,8,9,10,11]).filter(i=>!at(i))
   const options=candidates.map(i=>{
     const x=central?-6+i%3*6:p.x-9+i%4*6,z=central?-9+Math.floor(i/3)*6:p.z+(i<4?-6:6)
     const route=Math.abs(x-(needsRack?0:-18))+Math.abs(z-(needsRack?-5:2))
     const neighbors=local.filter(c=>Math.floor(c.i/4)===Math.floor(i/4)&&Math.abs(c.i-i)===1).length
     return {i,score:route+neighbors*3}
   }).sort((a,b)=>a.score-b.score)
   if(!options.length){tell('Não há células livres fora do corredor.');return}
   const i=options[0].i
   change([...cells,{lot,i,k:needsRack?kind:'bay',r:0}])
   tell((needsRack?parts[kind][0]:'Vaga de produção')+' · sugestão na célula '+(i+1)+' por distância e espaço livre nas laterais.')
 }
 const locked=!connected([...ids,lot])
 return <div className="ffplan">
 <strong>Mercado industrial</strong><p>Personalize a fábrica herdada ou escolha um lote vizinho. O equipamento inicial já está pago.</p>
 <details><summary>Realocar máquinas · fábrica e anexos</summary>
 <p>Escolha a máquina e a vaga de destino. Se estiver ocupada, as máquinas trocam de lugar.</p>
 <select value={selected} onChange={e=>select(+e.target.value)}>{s.equipment.map((e,i)=><option key={e.id} value={i}>{e.modelId} · vaga {(s.slotOrder?.[i]??i)+1}</option>)}</select>
 <select value={dest} onChange={e=>target(+e.target.value)}>{Array.from({length:machineSlots(s)},(_,i)=>{
 const bays=s.modules?.filter(c=>c.k==='bay'&&c.lot!==home)||[],c=bays[i-machineSlots(s)+bays.length]
 return <option key={i} value={i}>{i+1} · {c?plots.find(p=>p.propertyId===c.lot)?.name+' / '+(c.i+1):'Galpão'}</option>
 })}</select>
 <button disabled={!s.equipment[selected]||!!history.length||cash<250||dest===(s.slotOrder?.[selected]??selected)} onClick={()=>dispatch({type:'MOVE_BAY',index:selected,dest})}>Realocar · R$ 250</button>
 </details>
 <div className="lands">{[2,0,-1,4,6,3,1,-2,5,7].map(j=>j<0?<button key={j} className={central?'on':''} onClick={()=>{choose(-1);pick(-1);tell('')}}>{j===-1?'Fábrica':'inicial'}</button>:<button key={j} className={idx===j?'on':''} onClick={()=>{choose(j);pick(-1);tell('')}}>{j+1}<small>{ids.includes(plots[j].propertyId)?'Ativo':connected([...ids,plots[j].propertyId])?'Livre':'Isolado'}</small></button>)}</div>
 <h3>{p.name} · {unit?.tenure??'480 m²'}</h3>
 {!unit?locked?<p>Adquira primeiro um lote vizinho ligado à fábrica.</p>:<>
 <p>Disponível {formatMoney(cash)} · A caução equivale a um aluguel.</p>
 <button disabled={cash<p.monthlyRent} onClick={()=>dispatch({type:'RENT_PROPERTY',propertyId:lot})}>Alugar · {formatMoney(p.monthlyRent)}/mês</button>
 <button disabled={cash<p.price} onClick={()=>dispatch({type:'BUY_PROPERTY',propertyId:lot})}>Comprar · {formatMoney(p.price)}</button>
 <p>Financiamento · 20% de entrada · 1,4% ao mês</p>
 <select value={term} onChange={e=>months(+e.target.value)}>{[24,36,48].map(t=><option key={t} value={t}>{t} meses</option>)}</select>
 <button disabled={!!missingForPropertyCredit(s).length||cash<p.price*.2} onClick={()=>dispatch({type:'FINANCE_PROPERTY',propertyId:lot,termMonths:term})}>{missingForPropertyCredit(s).length?'Disponível após 90 dias':'Financiar · entrada '+formatMoney(p.price*.2)}</button></>:<>
 <button onClick={()=>onLocateUnit?.(unit.id)} disabled={!!history.length}>Ver lote em 3D</button>
 {unit.tenure==='alugado'&&<button disabled={!!local.length||!!history.length||!connected(ids.filter(id=>id!==lot))} onClick={()=>dispatch({type:'RELEASE_PROPERTY',unitId:unit.id})}>Devolver lote vazio</button>}
 <div className="ffstats"><span>Área livre<b>{(central?9-local.length:8-local.filter(c=>c.i<4||c.i>7).length)*36} m²</b></span><span>Vagas de máquina<b>{local.filter(c=>c.k==='bay').length}</b></span><span>Posições de pallets<b>{local.filter(c=>c.k==='rack').length*RACK_BAYS*RACK_LEVELS}</b></span></div>
 {!history.length&&usage.length>0&&<p><b>Em uso neste local</b> · {usage.join(' · ')}</p>}
 <p>{central?'324 m² editáveis. Os quatro racks de materiais ficam na área fixa e somam 600 pontos antes do bônus. Mantenha dois racks de saída e uma vaga.':'288 m² de instalação, 144 m² de circulação e 48 m² de margens.'}</p>
 <button onClick={recommend}>Sugerir expansão</button>
 <h3>Projetos prontos · substituir a grade</h3>
 <button onClick={()=>preset(1,0)}>{central?'Original':'Econômico'}</button><button onClick={()=>preset(2,2)}>Misto</button><button onClick={()=>preset(4,2)}>Produtivo</button><button onClick={()=>preset(0,4)}>Depósito</button>
 {!central&&<p>Depósito · 2 racks de insumos e 2 porta-pallets. Misto e Produtivo · 1 de cada.</p>}
 <h3>Custom · {origin>=0?'toque no destino':'escolha e toque na grade'}</h3>
 <div className="ffcatalog">{(Object.keys(parts) as Cell['k'][]).map(k=><button key={k} className={tool===k?'on':''} onClick={()=>{setTool(k);pick(-1);tell('')}}>
 <b>{parts[k][3]} · {parts[k][0]}</b><span>{formatMoney(parts[k][1])}</span><small>{k==='shelf'?'90 pontos · picking compartilhado':k==='warehouse'?'+'+points(s.employees.some(e=>e.role==='almoxarife')?172.5:150)+' pts · insumos':k==='locker'?'+60 pts · componentes e lubrificante + gavetas de ferramentas':k==='rack'?'+6 posições · acabados':k==='bay'?'+1 vaga':'Infraestrutura'}</small></button>)}</div>
 <p>Cada posição reserva 36 m² com área de serviço. Mover ou girar custa R$ 250. Remover custa R$ 150.</p>
 {Object.entries(tools).filter(([k])=>!(k in parts)).map(([k,v])=><button key={k} className={tool===k?'on':''} onClick={()=>{setTool(k as Tool);pick(-1);tell('')}}>{v}</button>)}
 {notice&&<p role="alert">{notice}</p>}
 <div className="blocks" style={{gridTemplateColumns:central?"repeat(3,1fr)":undefined}}>{Array.from({length:central?9:12},(_,i)=>{
 const c=at(i),m=c&&parts[c.k]
 const bay=c?.k==='bay'?draft.slotOrder?.findIndex((_,j)=>{
   const [x,z]=equipmentPoint(draft,j),pos=point(c)
   return x===pos[0]&&z===pos[1]
 }):-1
 const label=bay!==undefined&&bay>=0?'Vaga '+((draft.slotOrder?.[bay]??bay)+1)+(bay<s.equipment.length?' · ocupada':' · livre'):''
 return <button key={i} aria-label={'Célula '+(i+1)+(m?' '+m[0]:'')+' '+label} style={{background:m?.[2],color:m?'white':undefined,outline:i===origin?'3px solid orange':''}} onClick={()=>click(i)}>{m&&c?<>{m[3]}{['bay','shelf','wall','gate'].includes(c.k)&&'↑→↓←'[c.r]}{label&&<small>{label}</small>}</>:!central&&i>=4&&i<=7?'↔':'+'}</button>
 })}</div>
 <button disabled={!local.length} onClick={()=>{try{localStorage.setItem('ff-layout-v1',JSON.stringify(local));save(local);tell('Modelo salvo neste dispositivo.')}catch{tell('Armazenamento local indisponível.')}}}>Salvar modelo</button>
 <button disabled={!saved.length} onClick={()=>change([...cells.filter(c=>c.lot!==lot),...saved.map(c=>({...c,lot}))])}>Aplicar modelo</button>
 <p>P · vaga de máquina. M · almoxarifado. R · acabados. A · componentes. E · estante compartilhada. Ajuste a reposição em Estoque → Materiais. A máquina é comprada em Produção.</p>
 <button disabled={!history.length} onClick={()=>{store([...redo,cells]);record(history.slice(0,-1));pick(-1)}}>Desfazer</button>
 <button disabled={!redo.length} onClick={()=>{record([...history,redo[redo.length-1]!]);store(redo.slice(0,-1))}}>Refazer</button>
 </>}
 {!!history.length&&<footer><b>Orçamento · {formatMoney(cost)}</b><p>Saldo disponível após a obra · {formatMoney(cash-cost)}</p><p>Após a obra · {machineSlots(draft)} vagas de máquina · {storageAreas(draft).positions.slots} posições de pallets · {points(storageAreas(draft).warehouse.capacity)} pts de insumos</p>
 {error&&<p>{error}</p>}<button className="on" disabled={!!error} onClick={()=>{dispatch({type:'BUILD_PLAN',cells});reset();if(unit)onLocateUnit?.(unit.id)}}>Confirmar obra</button><button onClick={reset}>Descartar</button></footer>}
 </div>
}

function useMemoUsage(s:import('../../game/types').GameState,lot:string){
 return useMemo(()=>{
 const parts:string[]=[]
 const bins=materialSlots(s).filter(b=>(b.cell?.lot??home)===lot)
 const pts=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:1})
 for(const locker of [false,true]){
   const group=bins.filter(b=>(b.cell?.k==='locker')===locker)
   if(group.length)parts.push((locker?'Armários ':'Insumos ')+pts(group.reduce((n,b)=>n+b.used,0))+' / '+pts(group.reduce((n,b)=>n+b.capacity,0))+' pts')
 }
 const picks=shelves(s).map((c,i)=>({c,i})).filter(({c})=>c.lot===lot)
 if(picks.length)parts.push('Kanban '+pts(picks.reduce((n,{i})=>n+volume(physicalKanban(s)[i]??{}),0))+' / '+90*picks.length+' pts')
 const installed=inventory(s).filter(c=>c.lot===lot)
 const here=(k:string,p:number[])=>installed.some(c=>c.k===k&&point(c).join()===p.join())
 const rack=rackByPlant(s).find(r=>r.unit.propertyId===lot)
 if(rack?.slots)parts.push('Porta-paletes '+rack.occupied+'/'+rack.slots+' posições ocupadas · '+rack.units+' peças')
 if(installed.some(c=>c.k==='bay'))parts.push('Máquinas '+s.equipment.filter((e,i)=>here('bay',equipmentPoint(s,i))).length+' / '+installed.filter(c=>c.k==='bay').length)
 return parts
 },[s,lot])
}
