import {plannedState} from '../game/properties'
import { useEffect, useRef, useState } from 'react';
import type { GameState, ViewId } from '../game/types';
import type { Frame } from './model';
import { FactoryWorld, type WorldCommand } from './world';
import type { ChartId } from './metrics-model';

export function FactoryScene({guideJob,onGuideMove,follow,followFlows,onManual,onShot,clock,state,frame,labels,onInspect,onSelect,onChart,command}:{guideJob?:string;onGuideMove?:(job:string,hour:number)=>void;follow?:boolean;followFlows?:Frame['flows'];onManual?:()=>void;onShot?:(title:string)=>void;clock?:import('../game/hour-clock').HourClock;state:GameState;frame:Frame;labels:boolean;onInspect?:(id:string)=>void;onSelect:(id:ViewId)=>void;onChart:(id:ChartId)=>void;command:{id:number;type:WorldCommand}}){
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
 const [preview,previewSet]=useState<{cells:import('../game/modular').Cell[],id:string}|null>(null)
 useEffect(()=>{
   const listen=(e:Event)=>previewSet((e as CustomEvent).detail)
   window.addEventListener('ff:preview',listen)
   return ()=>window.removeEventListener('ff:preview',listen)
 },[])
 useEffect(()=>{world.current?.update(preview?plannedState(state,preview.cells):state,frame,labels);},[state,frame,labels,preview])
 useEffect(()=>{if(preview)world.current?.command(('plant:'+preview.id) as WorldCommand)},[preview?.id])

 useEffect(()=>{world.current?.command(command.type);},[command]);
 useEffect(()=>{
   const scene=world.current;if(!scene)return;
   scene.follow=!!follow;
   scene.resetTracking();
 },[clock,follow,frame.focus?.id]);
 useEffect(()=>{
   const scene=world.current;if(!scene)return;
   scene.guideJob=guideJob;
   scene.onGuideMove=(job,hour)=>onGuideMove?.(job,hour);
   scene.followIds=followFlows?new Set(followFlows.map(flow=>flow.id)):undefined;
   scene.onManual=()=>onManual?.();
   scene.onShot=title=>onShot?.(title);
 },[clock,followFlows,onShot,onManual,guideJob,onGuideMove]);
 return <><div ref={host} className="world-canvas" aria-label="Fábrica interativa: arraste para girar, use a roda para aproximar e selecione um setor." role="img" />
 {mode!=='3D'&&<div className="renderer-note">Vista isométrica · modo de compatibilidade</div>}
 {error&&<div className="scene-error"><strong>Não foi possível abrir a cena.</strong><p>Os setores e controles do jogo continuam acessíveis no menu.</p><button onClick={()=>location.reload()}>Tentar novamente</button></div>}</>;
}
