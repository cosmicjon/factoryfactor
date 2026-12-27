import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCircle2, Volume2, VolumeX, X } from 'lucide-react';
import type { InboxItem } from '../game/inbox';
import type { GameEvent } from '../game/types';
import './alerts.css';

import {soundKey,play,unlock} from './alert-audio';
export function useSound(){
  const [sound,set]=useState(()=>{try{return localStorage.getItem(soundKey)!=='off'}catch{return true}});
  useEffect(()=>{
    if(!sound)return;
    document.addEventListener('click',unlock,true);
    document.addEventListener('keydown',unlock,true);
    return ()=>{document.removeEventListener('click',unlock,true);document.removeEventListener('keydown',unlock,true)};
  },[sound]);
  return {sound,control:<button type="button" className="ff-sound" aria-pressed={sound} onClick={()=>{
    if(!sound){unlock();play(false,false)}
    set(!sound);
    try{localStorage.setItem(soundKey,sound?'off':'on')}catch{ /* Somente nesta partida. */ }
  }}>{sound?<Volume2 size={16}/>:<VolumeX size={16}/>} Som dos avisos · {sound?'ligado':'desligado'}</button>};
}

type Notice={key:string; message?:string};
const keyOf=(item:InboxItem)=>[item.id,item.focus,item.priority,item.subject].join('|');
export function Alerts({items,events,sound,open,history,compact}:{
  items:InboxItem[];events:GameEvent[];sound:boolean;open:(item:InboxItem)=>void;history:()=>void;compact:boolean
}){
  const [notice,set]=useState<Notice>();
  const known=useRef(new Set<string>());
  const last=useRef(events[0]?.id);
  const lastSound=useRef(-Infinity);
  useEffect(()=>{
    const fresh=items.find(i=>i.priority!=='baixa'&&!known.current.has(keyOf(i)));
    known.current=new Set(items.map(keyOf));
    const recent=events.slice(0,Math.max(0,events.findIndex(e=>e.id===last.current)));
    last.current=events[0]?.id;
    const milestones=recent.filter(e=>/^(Primeira (produção|venda)|Conquista ·)/.test(e.message)).reverse();
    const warning=recent.find(e=>e.tone==='erro'||e.tone==='alerta');
    const receipt=recent.find(e=>/^(Pedido|Reposição automática) de /.test(e.message));
    const message=milestones.map(e=>e.message).join(' ') || warning?.message || receipt?.message;
    if(!fresh&&!message)return;
    const useItem=fresh && (fresh.priority==='alta'||!milestones.length);
    set(useItem?{key:keyOf(fresh)}:{key:recent[0].id,message});
    if(sound && performance.now()-lastSound.current>1100){
      play(useItem?fresh.priority==='alta':!!warning, !useItem&&(!!milestones.length||!!receipt));
      lastSound.current=performance.now();
    }
  },[items,events,sound]);
  useEffect(()=>{
    if(!notice)return;
    const timer=setTimeout(()=>set(undefined),7500);
    return ()=>clearTimeout(timer);
  },[notice]);
  const item=items.find(i=>keyOf(i)===notice?.key);
  if(!notice||(!item&&!notice.message))return null;
  const win=notice.message?.startsWith('Primeira ');
  return <div className={'ff-alert '+(compact?'ff-compact ':'')+(win?'win':item?.priority==='alta'?'urgent':'')} role="status" aria-live="polite">
    <button className="ff-open" onClick={()=>{set(undefined);if(item)open(item);else history()}}>
      {win?<CheckCircle2 size={20}/>:<Bell size={19}/>}
      <span><small>{item?.from??(win?'Marco da fábrica':'Aviso da fábrica')}</small>
      <strong>{item?.subject??notice.message}</strong><b>{item?.cta??'Ver histórico'} →</b></span>
    </button>
    <button className="ff-close" aria-label="Dispensar aviso" onClick={()=>set(undefined)}><X size={16}/></button>
  </div>;
}
