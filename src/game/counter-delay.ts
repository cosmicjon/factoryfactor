import {shortDate} from './calendar'
import {queue,deadline,clockText} from './pickups'
import {counterStock} from './finished-goods'
import type {GameState} from './types'

const advice:Record<string,string>={
  'Em treinamento':'Confira se há outro funcionário habilitado para cobrir o turno.',
  'Equipe ocupada':'Libere alguém para o atendimento ou reforce a equipe do turno.',
  'Sem funcionário compatível':'Contrate alguém que possa atender e carregar pedidos.',
  'Pausa por exaustão':'Revise os intervalos e distribua o trabalho.',
  'Fora do turno':'Confira a escala e os intervalos da equipe.',
  'Doca 3 ocupada':'Acompanhe a carga em andamento antes de ampliar a equipe.',
  'Empilhadeira ocupada':'Confira as movimentações que estão usando a empilhadeira.',
}
export function counterDelay(s:GameState,now=s.hour*60){
  const waiting=s.movement?.waiting
  if(!waiting?.length)return
  const seen=new Set<string>()
  for(const q of queue(s)){
    if(q.arrival>now||deadline(q.arrival)<=now||seen.has(q.key))continue
    seen.add(q.key)
    const task=waiting.find(t=>t.key===q.key&&['venda','expedicao_balcao'].includes(t.job))
    if(!task||!advice[task.reason]||counterStock(s,q.key)<q.qty)continue
    const end=deadline(q.arrival)
    const sku=s.products.find(p=>p.id===q.key)?.sku??q.key
    return {key:q.key,urgent:end-now<=120,reason:task.reason,
      detail:`${q.ticket?'Pedido #'+q.ticket+' · ':''}${sku} · ${q.qty} un. disponíveis para este pedido. Cancelamento em ${shortDate(Math.floor(end/1440)+1)} às ${clockText(end)}. ${advice[task.reason]}`}
  }
}
