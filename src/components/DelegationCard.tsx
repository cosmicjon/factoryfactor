import {inShift} from '../game/schedule'
import {shortDate} from '../game/calendar'
import {desks,requirement,type Desk} from '../game/administration'
import {dayOf,clockLabel} from '../game/selectors'
import {assessment} from '../game/attributes'
import {roleModel} from '../game/content'
import {DELEGATION_AREAS,delegateFor} from '../game/delegation'
import {useGame} from '../game/context'
import {Card} from './ui/kit'
import {ItemIcon} from './ui/ItemIcon'
import {MovementLeads} from './MovementLeads'

export function DelegationCard(){
  const {state:s,dispatch}=useGame()
  const day=dayOf(s.hour)
  const enabled=DELEGATION_AREAS.filter(a=>s.delegation?.[a.id])
  const vacancies=enabled.filter(a=>!s.employees.some(e=>e.role===a.role))
  return <Card className="mb-5" title="Delegação por área"
    hint="Escolha um titular ou deixe a equipe decidir. Na ausência do titular, alguém do mesmo cargo pode cobrir o turno. Uma vaga autorizada volta a operar após a contratação.">
    <p className="mb-3 text-sm">{enabled.length} de {DELEGATION_AREAS.length} áreas delegadas · {vacancies.length} sem responsável</p>
    {s.postCovers?.map(c=><p className="my-2 text-sm text-amber-300" key={c.owner}>{s.employees.find(e=>e.id===c.cover)?.name} cobre o posto de {s.employees.find(e=>e.id===c.owner)?.name} nesta hora.</p>)}
    <div className="space-y-2">
      {DELEGATION_AREAS.map(a=>{
        const crew=s.employees.filter(e=>e.role===a.role)
        const selected=crew.find(e=>e.id===s.areaLeads?.[a.id])
        const lead=delegateFor(s,a.id)
        const active=!!s.delegation?.[a.id]
        const office=desks.includes(a.id as Desk)
        const last=s.administration?.work.find(w=>w.area===a.id&&w.day===day)
        const daily=a.id==='compras'||a.id==='comercial'?s.dailyDecisions?.[a.id]:undefined
        const done=last?.done||daily?.day===day
        const blocker=office?requirement(s,a.id as Desk):''
        const who=selected?.name??lead?.name??roleModel(a.role).name
        const status=!active?'Manual':!crew.length?'Vaga aberta · '+roleModel(a.role).name:
          done?'Concluído hoje · '+(last?.name??daily?.name):
          !crew.some(e=>inShift(e,s.hour))?'Fora do turno · '+who:!lead?'Aguardando disponibilidade · '+who:
          blocker|| (last?.hour===s.hour?'Em andamento · '+last.name:
            (selected&&lead.id!==selected.id?'Cobertura · ':'Responsável · ')+lead.name)
        return <section key={a.id} className="rounded-lg border border-slate-600 p-3">
          <div className="flex items-center gap-2">
            <ItemIcon id={a.role} size={32}/>
            <strong className="flex-1 text-sm">{a.name}</strong>
            <label className="flex items-center gap-1 text-xs">
              <input type="checkbox" aria-label={'Delegar '+a.name} checked={active}
                className="h-4 w-4 accent-emerald-500" onChange={e=>dispatch({type:'SET_DELEGATION',area:a.id,enabled:e.target.checked})}/>
              Delegar
            </label>
          </div>
          <p className={'mt-1 text-xs '+(!active?'text-slate-300':!crew.length||!lead&&!done||blocker&&!done?'text-amber-300':'text-emerald-300')}>{status}</p>
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer">Responsável e atribuições</summary>
            <select className="my-2 w-full rounded bg-slate-800 p-2 text-slate-100" aria-label={'Titular de '+a.name}
              value={selected?.id??''} onChange={e=>dispatch({type:'SET_AREA_LEAD',area:a.id,employeeId:e.target.value})}>
              <option value="">Automático · {roleModel(a.role).name}</option>
              {crew.map(e=><option key={e.id} value={e.id}>{e.name} · {assessment(s,e)[0]}</option>)}
            </select>
            <p>{a.what}</p>
            <p className="mt-1 text-xs">{a.skillEffect}</p>
            <p className="mt-1 text-xs text-slate-300">{a.limit}</p>
            {last&&<p className="mt-2">{clockLabel(last.hour)} · {last.name} · {last.report}</p>}
            {daily&&<p className="mt-2">Última análise · {shortDate(daily.day)} às {clockLabel(daily.hour)} · {daily.name}</p>}
          </details>
        </section>
      })}
    </div>
    <details className="mt-3 rounded-lg border border-slate-600 p-3">
      <summary className="cursor-pointer font-semibold">Tarefas do chão de fábrica</summary>
      <MovementLeads/>
    </details>
  </Card>
}
