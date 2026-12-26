import { useGame } from '../../game/context';
import { WEEKDAYS } from '../../game/calendar';
import { roleModel } from '../../game/content';
import { atLunch, dayOff, lunchHours, weekdayIndex } from '../../game/schedule';
import { ItemIcon } from '../ui/ItemIcon';

const toggle = 'min-h-10 rounded-md border border-slate-500 text-xs font-semibold text-slate-100 aria-pressed:bg-amber-400 aria-pressed:text-slate-950 aria-pressed:border-amber-400 focus-visible:ring-2 focus-visible:ring-white';

export function Schedule() {
  const {state, dispatch} = useGame();
  const today = weekdayIndex(state.hour);
  return <section className="mb-4 space-y-3 text-slate-100">
    <h3 className="font-semibold">Escala de trabalho</h3>
    <p className="text-sm text-slate-300">Toque nos dias de folga semanal. Toque de novo para desmarcar. A jornada vai das 8h às 18h, com intervalo a partir das 12h.</p>
    {!state.employees.length && <p>Contrate alguém para definir a escala.</p>}
    {state.employees.map(e => {
      const hours = lunchHours(e);
      const off = dayOff(e, state.hour);
      const days = e.daysOff ?? [];
      return <article key={e.id} aria-label={e.name} className="rounded-lg border border-slate-600 bg-slate-900 p-3">
        <header className="flex flex-wrap items-center gap-2">
          <ItemIcon id={e.role} size={40}/>
          <div><strong className="text-sm">{e.name}</strong><p className="text-xs text-slate-300">{roleModel(e.role).name}</p></div>
          <span className="ml-auto text-xs text-amber-300">{e.retention?.absent===Math.floor(state.hour/24)+1?'Falta hoje':off ? 'Folga hoje' : atLunch(e,state.hour) ? 'Em intervalo' : (7-days.length)*(10-hours)+' h/semana'}</span>
        </header>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <fieldset className="min-w-0 grow basis-72">
            <legend className="mb-1 text-xs">Folgar · {days.length ? days.length+' de 7 dias' : 'Nenhum dia'}</legend>
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAYS.map((name,weekday)=><button key={name} type="button" className={toggle}
                aria-label={name} aria-pressed={days.includes(weekday)} aria-current={weekday===today?'date':undefined}
                onClick={()=>dispatch({type:'TOGGLE_DAY_OFF',employeeId:e.id,weekday})}>
                <span className={today===weekday?'underline underline-offset-4':''}>{name.slice(0,3)}</span>
              </button>)}
            </div>
          </fieldset>
          <fieldset className="min-w-0 grow basis-40">
            <legend className="mb-1 text-xs">Intervalo · 12h às {12+hours}h</legend>
            <div className="grid grid-cols-2 gap-1">
              {([1,2] as const).map(h=><button key={h} type="button" className={toggle} aria-pressed={hours===h}
                onClick={()=>dispatch({type:'SET_BREAK',employeeId:e.id,hours:h})}>{h} h</button>)}
            </div>
          </fieldset>
        </div>
      </article>;
    })}
  </section>;
}
