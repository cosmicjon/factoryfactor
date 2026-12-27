import { useContext, useId, useState, type ReactNode } from 'react';
import { NoticeFocus } from './HorizontalPanels';
import { ItemIcon } from './ItemIcon';
import './item-catalog.css';

interface Entry {
  id: string;
  name: string;
  group?: string;
  detail: ReactNode;
  notice?: string;
  icon?: string;
  status?: string;
}

export function ItemCatalog({items, label}: {items: Entry[]; label: string}) {
  const focus = useContext(NoticeFocus);
  const initial = focus ? items.find(item => item.notice === focus) : undefined;
  const groups = [...new Set(items.map(item => item.group ?? ''))];
  const [chosenGroup, setGroup] = useState(initial?.group ?? groups[0]);
  const group = groups.includes(chosenGroup) ? chosenGroup : groups[0];
  const [selected, select] = useState(initial?.id);
  const prefix = useId();
  return <section className="item-catalog" aria-label={label}>
    {groups.length > 1 && <div className="catalog-groups" role="group" aria-label="Categorias">
      {groups.map(name => <button key={name} type="button" aria-pressed={name === group}
        onClick={() => { if (name !== group) { setGroup(name); select(undefined); } }}>{name}</button>)}
    </div>}
    <div className="catalog-items">
      {items.filter(item => (item.group ?? '') === group).map(item =>
        <button key={item.id} type="button" aria-expanded={item.id === selected}
          aria-controls={prefix + item.id} onClick={() => {
            const open = selected !== item.id;
            select(open ? item.id : undefined);
            if (open) requestAnimationFrame(() => {
              const detail = document.getElementById(prefix + item.id);
              const page = detail?.closest('.panel-page');
              if (detail && page && detail.getBoundingClientRect().top + 110 > page.getBoundingClientRect().bottom)
                page.scrollTop += detail.getBoundingClientRect().top - page.getBoundingClientRect().top - 70;
            });
          }}>
          <ItemIcon id={item.icon ?? item.id} size={36}/><span>{item.name}
            {item.status && <small className="catalog-status">{item.status}</small>}
          </span>
        </button>)}
    </div>
    {/* Keep forms mounted so switching items preserves draft quantities and prices. */}
    {items.map(item => <div className="catalog-detail" key={item.id} id={prefix + item.id}
      hidden={selected !== item.id || (item.group ?? '') !== group}>{item.detail}</div>)}
  </section>;
}
