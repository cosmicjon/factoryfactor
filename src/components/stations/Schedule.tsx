import { useGame } from '../../game/context';
import { WEEKDAYS } from '../../game/calendar';
import { roleModel } from '../../game/content';
import { atLunch, dayOff, lunchHours, weekdayIndex, shiftDay,shiftOf,shiftLength,shifts,absent,type Shift } from '../../game/schedule';
import { ItemIcon } from '../ui/ItemIcon';

const toggle = 'min-h-10 rounded-md border border-slate-500 text-xs font-semibold text-slate-100 aria-pressed:bg-amber-400 aria-pressed:text-slate-950 aria-pressed:border-amber-400 focus-visible:ring-2 focus-visible:ring-white';

export function Schedule() {
  const {state, dispatch} = useGame();

  return <section className="mb-4 space-y-3 text-slate-100">
    <h3 className="font-semibold">Escala de trabalho</h3>
    <p className="text-sm text-slate-300">Escolha o turno de cada pessoa e toque nos dias de folga. A folga vale para o turno que começa naquele dia, mesmo quando termina no dia seguinte.</p>
    {!state.employees.length && <p>Contrate alguém para definir a escala.</p>}
    {state.employees.map(e => {
      const hours = lunchHours(e);
      const shift=shiftOf(e)
      const today=weekdayIndex((shiftDay(e,state.hour)-1)*24)
      const off = dayOff(e, state.hour);
      const days = e.daysOff ?? [];
      return <article tabIndex={-1} data-notice={'schedule-'+e.id} key={e.id} aria-label={e.name} className="rounded-lg border border-slate-600 bg-slate-900 p-3">
        {e.retention?.request&&<p className="mb-2 text-sm text-amber-300">{e.retention.request}</p>}
        <header className="flex flex-wrap items-center gap-2">
          <ItemIcon id={e.role} size={40}/>
          <div><strong className="text-sm">{e.name}</strong><p className="text-xs text-slate-300">{roleModel(e.role).name}</p></div>
          <span className="ml-auto text-xs text-amber-300">{absent(e,state.hour)?'Falta no turno':off ? 'Folga no turno' : atLunch(e,state.hour) ? 'Em intervalo' : (7-days.length)*(shiftLength(e)-hours)+' h/semana'}</span>
        </header>
        <label className="mt-3 block text-xs">Turno
          <select aria-label={'Turno de '+e.name} value={e.shift??'comercial'} className="mt-1 block min-h-11 w-full rounded-md border border-slate-500 bg-slate-800 px-2 text-sm text-slate-100"
            onChange={event=>dispatch({type:'SET_SHIFT',employeeId:e.id,shift:event.target.value as Shift})}>
            {Object.entries(shifts).map(([key,v])=><option key={key} value={key}>{v.name} · {String(v.start).padStart(2,'0')}h às {String(v.end).padStart(2,'0')}h</option>)}
          </select>
        </label>
        <p className="mt-1 text-xs text-slate-300">{shiftLength(e)-hours} h de trabalho{shift.end<shift.start?' · saída no dia seguinte':''}</p>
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
            <legend className="mb-1 text-xs">Intervalo · {shift.breakAt}h às {shift.breakAt+hours}h</legend>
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
