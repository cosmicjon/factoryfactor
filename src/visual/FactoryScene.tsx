import { useEffect, useRef, useState } from 'react';
import type { GameState, ViewId } from '../game/types';
import type { Frame } from './model';
import { FactoryWorld, type WorldCommand } from './world';
import type { ChartId } from './metrics-model';

export function FactoryScene({clock,state,frame,labels,onInspect,onSelect,onChart,command}:{clock?:import('../game/hour-clock').HourClock;state:GameState;frame:Frame;labels:boolean;onInspect?:(id:string)=>void;onSelect:(id:ViewId)=>void;onChart:(id:ChartId)=>void;command:{id:number;type:WorldCommand}}){
 const host=useRef<HTMLDivElement>(null);
 const world=useRef<FactoryWorld|null>(null);
 const latest=useRef({state,frame,labels,onInspect,onSelect,onChart});latest.current={state,frame,labels,onInspect,onSelect,onChart};
 const [mode,setMode]=useState('3D');
 const [error,setError]=useState(false);
 useEffect(()=>{
  if(!host.current)return;
  let instance:FactoryWorld;
  try{instance=new FactoryWorld(host.current,id=>latest.current.onSelect(id),id=>latest.current.onChart(id),id=>latest.current.onInspect?.(id));instance.clock=clock;world.current=instance;instance.update(latest.current.state,latest.current.frame,latest.current.labels);setMode(instance.mode);}
  catch(e){console.error('Falha ao inicializar a vista da fábrica',e);setError(true);return;}
  return ()=>{instance.dispose();world.current=null;};
 },[clock]);
 useEffect(()=>{world.current?.update(state,frame,labels);},[state,frame,labels]);
 useEffect(()=>{world.current?.command(command.type);},[command]);
 return <><div ref={host} className="world-canvas" aria-label="Fábrica interativa: arraste para girar, use a roda para aproximar e selecione um setor." role="img" />
 {mode!=='3D'&&<div className="renderer-note">Vista isométrica · modo de compatibilidade</div>}
 {error&&<div className="scene-error"><strong>Não foi possível abrir a cena.</strong><p>Os setores e controles do jogo continuam acessíveis no menu.</p><button onClick={()=>location.reload()}>Tentar novamente</button></div>}</>;
}
