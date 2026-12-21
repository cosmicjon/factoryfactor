import {equipmentModel,itemModel} from '../game/content';
import {contractStage,contractStock,inTransit} from '../game/finished-goods';
import {equipmentReport,isRunningNow} from '../game/selectors';
import type {Equipment,GameState} from '../game/types';
import {DOCKS} from './dock-layout';
import {expeditionPallets} from './expedition-model';
import {machinePoint,stockPoint,type Frame,type Point} from './model';
import {floorPlan} from './plant-layout';

export function machineStatus(s:GameState,eq:Equipment){
  const report=equipmentReport(s,eq);
  if(eq.status==='manutencao'||eq.status==='quebrado')return report.blocker;
  if(!report.staffed)return 'Sem operador';
  if(eq.status!=='operando')return 'Parada';
  if(!isRunningNow(s,eq))return 'Fora do turno';
  if(!s.workingEquipment?.length&&s.movement?.waiting.some(t=>['material','producao'].includes(t.job)&&t.reason==='Equipe ocupada'))return 'Aguarda movimentação';
  if(s.workingEquipment?.includes(eq.id))return 'Produzindo';
  if(s.blockedInputs?.length)return 'Sem material · '+[...new Set(s.blockedInputs)].join(', ');
  return 'Ligada · aguardando produção';
}

export function inspect(s:GameState,f:Frame,id:string){
  const plan=floorPlan(s,f.pendingSales);
  const options=[
    ...s.equipment.map((e,i)=>({id:e.id,name:equipmentModel(e.modelId).name+' · '+(i+1),point:machinePoint(i,s)})),
    ...Array.from({length:plan.rackCount},(_,i)=>({id:'stock-'+i,name:'Rack '+(i+1)+' · '+(s.stock[i]?itemModel(s.stock[i].itemId).name:'Vazio'),point:stockPoint(i)})),
    ...plan.palletRacks.map(r=>({id:r.id,name:'Porta-paletes '+r.id.slice(5),point:r.point})),
    ...Object.values(DOCKS).map(d=>({id:'dock-'+d.number,name:d.label,point:d.point}))
  ];
  const selected=options.find(o=>o.id===id);
  if(!selected)return {options,frame:f,detail:''};
  let detail='';
  const eq=s.equipment.find(e=>e.id===id);
  const rack=plan.palletRacks.find(r=>r.id===id);
  const stock=s.stock[Number(id.slice(6))];
  const dock=Number(id.slice(5));
  let flows=f.flows;
  if(eq){
    const operator=s.employees.find(e=>eq.operators.includes(e.id));
    detail=[operator?.name,machineStatus(s,eq),s.equipment.length>1?'Fluxo da linha compartilhada':''].filter(Boolean).join(' · ');
    const products=s.products.filter(p=>s.machineProducts?.[eq.id]?.includes(p.id));
    flows=f.runningIds.includes(eq.id)?flows.filter(l=>products.some(p=>
      (l.kind==='producao'&&p.id===l.itemId)||(l.kind==='material'&&l.taskKey===p.id&&p.bom.some(b=>b.itemId===l.itemId)))).map(l=>{
      const point=selected.point;
      return l.kind==='material'?{...l,to:point}:{...l,from:point,waypoints:[point,[point[0],7] as Point,...(l.waypoints??[]).slice(2)]};
    }):[];
  }else if(rack){
    const pallets=expeditionPallets(s,f.pendingSales).filter(p=>p.rackId===id);
    detail=pallets.length?pallets.map(p=>p.lot.id+' · '+p.qty+' un.').join(' / '):'Sem pallets';
    flows=flows.filter(l=>rack.bays.some(b=>[l.from,l.to].some(p=>p[0]===b[0]&&p[1]===b[1])));
  }else if(id.startsWith('stock-')){
    detail=stock?stock.qty.toLocaleString('pt-BR')+' '+itemModel(stock.itemId).unit+' disponíveis':'Sem material alocado';
    flows=flows.filter(l=>l.itemId===stock?.itemId);
  }else{
    flows=flows.filter(l=>l.dock===dock||(dock===2&&l.cargo==='contrato'));
    if(dock===2)detail=s.contracts.filter(c=>c.status==='ativo'||inTransit(s,c.id).length).map(c=>{
      const cargo=inTransit(s,c.id);
      const held=contractStock(s,c.productId,c.id);
      return c.client+' · '+contractStage(s,c)+' · '+held+' reservadas'+(cargo.length?' · '+cargo.reduce((n,t)=>n+t.qty,0)+' em trânsito':'');
    }).join(' / ')||'Sem pedidos ativos';
    if(dock===1)detail=s.shipments.filter(t=>t.kind==='recebimento'&&t.status==='em_transito').map(t=>t.description+' · D'+(1+Math.floor(t.arrivesAtHour/24))+' às '+t.arrivesAtHour%24+'h').join(' / ')||'Sem compras em trânsito';
    if(dock===3){
      const pending=Object.values(s.movement?.orders??{}).reduce((a,b)=>a+b,0);
      const paid=f.pendingSales.reduce((n,l)=>n+l.qty,0);
      detail=pending+' peças solicitadas no balcão'+(paid?' · '+paid+' já faturadas em espera':'');
    }
  }
  const related=s.movement?.waiting.filter(t=>dock===1&&t.job==='recebimento'||dock===2&&['reserva','entrega'].includes(t.job)||dock===3&&['venda','expedicao_balcao'].includes(t.job));
  if(id.startsWith('dock-')&&related?.length)detail+=' · '+related.map(t=>t.label+' — '+t.reason).join(' / ');
  return {options,frame:{...f,flows,focus:selected},detail};
}
