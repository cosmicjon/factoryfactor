import type {GameState} from '../game/types'
import type {Job} from '../game/movement'
import type {Bay} from './yard'
export const origin:Record<Job,Bay|0>={recebimento:1,material:0,producao:0,reserva:2,entrega:2,venda:3,expedicao_balcao:3}
export function bottleneck(s:GameState,area:Bay|0){
  const rows=(s.movement?.waiting??[]).filter(t=>origin[t.job]===area&&t.reason!=='Em andamento'&&!t.reason.startsWith('Retirada agendada'))
    .sort((a,b)=>a.since-b.since)
  if(!rows.length)return
  const reason=rows[0].reason
  const short=reason.startsWith('Falta ')?'Falta insumo':reason==='Sem funcionário compatível'?'Sem equipe':
    reason==='Aguarda máquina e operador em turno'?'Sem operador ou máquina':reason
  return {count:rows.length,reason,short,age:Math.max(0,s.hour-rows[0].since)}
}
