import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import './horizontal-panels.css';

export interface PanelTab { label: string; content: ReactNode }
export const NoticeFocus=createContext<string|undefined>(undefined);
export const GuidedTab=createContext<string|undefined>(undefined);
const PanelNavigation = createContext<(label: string) => void>(() => {});

/** Shortcuts change tabs without remounting their forms or losing drafts. */
export function PanelActions({ actions }: { actions: { tab: string; label: string }[] }) {
  const navigate = useContext(PanelNavigation);
  return <nav className="panel-quick-actions" aria-label="Ações deste setor">
    {actions.map(action => <button key={action.label} type="button" onClick={() => navigate(action.tab)}>
      {action.label}<ArrowRight size={16} aria-hidden="true" />
    </button>)}
  </nav>;
}

/** Native horizontal scrolling preserves touch gestures and mounted form state. */
export function HorizontalPanels({ tabs, label }: { tabs: PanelTab[]; label: string }) {
  const id = useId();
  const track = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const target=useContext(GuidedTab);
  const first=Math.max(0,tabs.findIndex(t=>t.label===target));
  const [active, setActive] = useState(first);
  const current = useRef(first);
  const activate = (index: number, focus = false) => {
    const next = Math.max(0, Math.min(tabs.length - 1, index));
    current.current = next;
    setActive(next);
    track.current?.scrollTo({ left: next * track.current.clientWidth, behavior: 'instant' as ScrollBehavior });
    if (focus) buttons.current[next]?.focus({ preventScroll: true });
  };
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const observer = new ResizeObserver(() => el.scrollTo({ left: current.current * el.clientWidth, behavior: 'instant' as ScrollBehavior }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const bar = strip.current, button = buttons.current[active];
    if (!bar || !button) return;
    const b = button.getBoundingClientRect(), s = bar.getBoundingClientRect();
    if (b.left < s.left) bar.scrollLeft -= s.left - b.left;
    if (b.right > s.right) bar.scrollLeft += b.right - s.right;
  }, [active]);
  return <PanelNavigation.Provider value={name => {
    const index = tabs.findIndex(tab => tab.label === name);
    if (index >= 0) activate(index, true);
  }}><div className="horizontal-panels">
    <div className="panel-tabs-row">
      <button type="button" className="panel-tab-arrow" aria-label="Aba anterior" disabled={active === 0} onClick={() => activate(active - 1, true)}><ChevronLeft size={18} /></button>
      <div ref={strip} className="panel-tab-bar" role="tablist" aria-label={label} aria-orientation="horizontal">
        {tabs.map((tab, i) => <button key={tab.label} ref={el => { buttons.current[i] = el; }} type="button" role="tab" id={`${id}-tab-${i}`} aria-controls={`${id}-page-${i}`} aria-selected={active === i} tabIndex={active === i ? 0 : -1} onClick={() => activate(i)} onKeyDown={e => {
          let next: number | undefined;
          if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
          if (e.key === 'ArrowLeft') next = (i + tabs.length - 1) % tabs.length;
          if (e.key === 'Home') next = 0;
          if (e.key === 'End') next = tabs.length - 1;
          if (next !== undefined) { e.preventDefault(); activate(next, true); }
        }}>{tab.label}</button>)}
      </div>
      <button type="button" className="panel-tab-arrow" aria-label="Próxima aba" disabled={active === tabs.length - 1} onClick={() => activate(active + 1, true)}><ChevronRight size={18} /></button>
    </div>
    <span className="sr-only" aria-live="polite">{tabs[active]?.label}, aba {active + 1} de {tabs.length}</span>
    <div ref={track} className="panel-page-track" onScroll={e => {
      const el = e.currentTarget;
      const next = Math.max(0, Math.min(tabs.length - 1, Math.round(el.scrollLeft / Math.max(1, el.clientWidth))));
      if (next !== current.current) { current.current = next; setActive(next); }
    }}>
      {tabs.map((tab, i) => <section key={tab.label} id={`${id}-page-${i}`} role="tabpanel" aria-labelledby={`${id}-tab-${i}`} aria-hidden={active !== i} {...(active !== i ? { inert: '' } as Record<string, string> : {})} tabIndex={active === i ? 0 : -1} className="panel-page">
        {tab.content}
      </section>)}
    </div>
  </div></PanelNavigation.Provider>;
}
