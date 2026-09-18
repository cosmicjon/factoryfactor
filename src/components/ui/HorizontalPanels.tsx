import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import './horizontal-panels.css';

export interface PanelTab { label:string; content:ReactNode }
/** Native scrolling keeps touch gestures separate from form and range controls. */
export function HorizontalPanels({tabs,label}:{tabs:PanelTab[];label:string}) {
 const id=useId(),track=useRef<HTMLDivElement>(null),buttons=useRef<(HTMLButtonElement|null)[]>([]);
 const [active,setActive]=useState(0);
 const current=useRef(0);
 const activate=(index:number,focus=false)=>{
  const next=Math.max(0,Math.min(tabs.length-1,index));
  const el=track.current;if(!el)return;
  el.scrollTo({left:next*el.clientWidth,behavior:'instant' as ScrollBehavior});
  if(focus)buttons.current[next]?.focus();
 };
 useEffect(()=>{
  const el=track.current;if(!el)return;
  const observer=new ResizeObserver(()=>el.scrollTo({left:current.current*el.clientWidth,behavior:'instant' as ScrollBehavior}));
  observer.observe(el);return()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  buttons.current[active]?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'});
 },[active]);
 return <div className="horizontal-panels">
  <div className="panel-tab-bar" role="tablist" aria-label={label} aria-orientation="horizontal">
   {tabs.map((tab,i)=><button key={tab.label} ref={el=>{buttons.current[i]=el;}} type="button" role="tab" id={`${id}-tab-${i}`} aria-controls={`${id}-page-${i}`} aria-selected={active===i} tabIndex={active===i?0:-1} onClick={()=>activate(i)} onKeyDown={e=>{let n:number|undefined;if(e.key==='ArrowRight')n=(i+1)%tabs.length;if(e.key==='ArrowLeft')n=(i+tabs.length-1)%tabs.length;if(e.key==='Home')n=0;if(e.key==='End')n=tabs.length-1;if(n!==undefined){e.preventDefault();activate(n,true);}}}>{tab.label}</button>)}
  </div>
  <div className="panel-navigation">
   <button type="button" aria-label="Aba anterior" disabled={active===0} onClick={()=>activate(active-1)}>‹</button>
   <span aria-live="polite">{active+1} / {tabs.length} · {tabs[active].label}</span>
   <button type="button" aria-label="Próxima aba" disabled={active===tabs.length-1} onClick={()=>activate(active+1)}>›</button>
  </div>
  <div ref={track} className="panel-page-track" onScroll={e=>{const el=e.currentTarget;const next=Math.max(0,Math.min(tabs.length-1,Math.round(el.scrollLeft/Math.max(1,el.clientWidth))));if(next!==current.current){current.current=next;setActive(next);}}}>
   {tabs.map((tab,i)=><section key={tab.label} id={`${id}-page-${i}`} role="tabpanel" aria-labelledby={`${id}-tab-${i}`} aria-hidden={active!==i} {...(active!==i?{inert:''} as Record<string,string>:{})} tabIndex={active===i?0:-1} className="panel-page">
    {tab.content}
   </section>)}
  </div>
 </div>;
}
