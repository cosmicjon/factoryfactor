import { Check, UsersRound } from 'lucide-react';
import { ROLE_MODELS } from '../../game/content';
import type { RoleId } from '../../game/types';
import { ItemIcon } from './ItemIcon';

type Props = {
  label: string;
  value: RoleId | '';
  onSelect: (role: RoleId) => void;
  onClear?: () => void;
};

export function RolePicker({ label, value, onSelect, onClear }: Props) {
  function option(id: RoleId | '', name: string) {
    const selected = value === id;
    return (
      <button key={id} data-notice={id||undefined} type="button" aria-pressed={selected}
        onClick={() => id ? onSelect(id) : onClear?.()}
        className="relative flex min-w-0 touch-manipulation flex-col items-center justify-start gap-1 rounded-lg border border-slate-600 bg-slate-900 p-1.5 text-center text-xs leading-tight text-slate-200 hover:border-sky-400 aria-pressed:border-sky-400 aria-pressed:bg-sky-950 aria-pressed:text-sky-100 focus-visible:ring-2 focus-visible:ring-white">
          <Check aria-hidden size={16} className={`absolute right-1 top-1 rounded-full bg-sky-400 p-0.5 text-slate-950 ${selected ? '' : 'invisible'}`} />
          {id ? <span className="[&>img]:mr-0"><ItemIcon id={id} size={48} /></span> : <UsersRound aria-hidden size={48} className="p-2" />}
          <span className="[overflow-wrap:anywhere]">{name}</span>
      </button>
    );
  }
  return (
    <fieldset className="w-full min-w-0">
      <legend className="mb-2 text-sm font-medium text-slate-100">{label}</legend>
      <div className="grid gap-2" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 96px),1fr))'}}>
        {onClear && option('', 'Todos os cargos')}
        {ROLE_MODELS.map(role => option(role.roleId, role.name))}
      </div>
    </fieldset>
  );
}
