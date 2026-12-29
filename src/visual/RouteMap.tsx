import {clockLabel} from '../game/selectors'
import {shortDate} from '../game/calendar'
import {useEffect,useMemo,useState} from 'react';
import {Route,Minus,Plus,Pause,Play,RotateCcw,X} from 'lucide-react';
import type {GameState} from '../game/types';
import {createInitialState} from '../game/initialState';
import {emptyFrame,employeePlace,machinePoint,stockPoint,type Frame} from './model';
import {floorPlan} from './plant-layout';
import {DOCKS,alongDockPath} from './dock-layout';
import {expeditionPallets} from './expedition-model';
import {layers,routes} from './map-routes';
import './route-map.css';

export function MapPreview(){
 const [s]=useState(createInitialState);
 const [frame]=useState(()=>emptyFrame(s.hour));
 return <RouteMap s={s} frame={frame}/>;
}
export function RouteMap({s,frame,close}:{s:GameState;frame:Frame;close?:()=>void}){
 const [overview,setOverview]=useState(!close||!frame.flows.length);
 const [layer,select]=useState(-1),[zoom,setZoom]=useState(1);
 const [play,setPlay]=useState(!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
 const [time,seek]=useState(0);
 const plan=useMemo(()=>floorPlan(s),[s]);
 const paths=useMemo(()=>routes(s,frame,overview),[s,frame,overview]);
 const pallets=useMemo(()=>expeditionPallets(s,frame.pendingSales),[s,frame]);
 useEffect(()=>{
   if(!play)return;
   let last=performance.now();
   const timer=setInterval(()=>{const now=performance.now(),dt=Math.min(120,now-last);last=now;seek(p=>(p+dt/(layer<0?16000:6500))%1);},40);
   return ()=>clearInterval(timer);
 },[play,layer]);
 const visible=paths.filter(r=>layer<0||r.layer===layer).sort((a,b)=>Number(!!b.back)-Number(!!a.back));
 const lo=layer<0?0:Math.min(1,...visible.map(r=>r.start)),hi=layer<0?1:Math.max(0,...visible.map(r=>r.end));
 const cursor=lo+time*(hi-lo);
 const now=visible.filter(r=>cursor>=r.start&&cursor<r.end);
 const title=layer<0?'Ciclo completo':layers[layer][0];
 const change=(i:number)=>{select(i);seek(0);};
 const top=plan.north-2;
 return <section className="ffmap" role="dialog" aria-modal="true" aria-label="Mapa de movimentação">
 <header><Route size={25}/><div><small>FACTORYFACTOR &nbsp; / &nbsp; PLANTA BAIXA</small><h1>Mapa de movimentação</h1></div>
 {close?<button aria-label="Fechar mapa" onClick={close}><X/></button>:<a href="./">Abrir jogo ↗</a>}</header>
 <div className="fm-layout">
 <article>
 <div className="fm-top">{close?<div>{['Fluxo geral','Última hora'].map((v,i)=><button key={v} aria-pressed={overview===!i} onClick={()=>{setOverview(!i);change(-1)}}>{v}</button>)}</div>:<strong>Planta inicial · demonstração</strong>}
 <div><button aria-label="Reduzir" onClick={()=>setZoom(Math.max(1,zoom-.5))}><Minus size={16}/></button><button aria-label="Enquadrar" onClick={()=>setZoom(1)}>{Math.round(zoom*100)}%</button><button aria-label="Ampliar" onClick={()=>setZoom(Math.min(4,zoom+.5))}><Plus size={16}/></button></div></div>
 <div className="fm-scroll"><svg role="img" aria-label="Planta com trajetos entre estoque, produção, expedição e docas" style={{width:zoom*100+'%',height:zoom*100+'%'}} viewBox={[-35,top,70,22-top].join(' ')}>
 <defs><pattern id="fm-grid" width="2" height="2" patternUnits="userSpaceOnUse"><path d="M2 0H0V2" stroke="#cbd7d5" fill="none" strokeWidth=".06"/></pattern></defs>
 <rect x={-35} y={top} width={70} height={22-top} fill="url(#fm-grid)"/>
 <rect x={-26} y={plan.north} rx=".4" width="52" height={plan.depth} fill="#fffef9" stroke="#3b5059" strokeWidth=".34"/>
 {plan.sectors.map(({name,color,center:[x,z],size:[w,h]})=><rect key={name} x={x-w/2} y={z-h/2} width={w} height={h} fill={color} fillOpacity=".14" stroke={color} strokeWidth=".07" rx=".35"/>)}
 {Array.from({length:plan.rackCount},(_,i)=>{const [x,z]=stockPoint(i);return <g key={i}><rect x={x-1.8} y={z-.85} width="3.6" height="1.7" rx=".14" fill="#a57435"/>{[0,1,2].map(j=><rect key={j} x={x-1.56+j*1.08} y={z-.6} width=".94" height="1.2" fill={s.stock[i]?'#ffd68b':'#fff6de'}/>)}</g>})}
 {plan.mixedRacks.map(({id,point:[x,z]})=><g key={id}><rect x={x-1.45} y={z-.9} width="2.9" height="1.8" rx=".12" fill="#13877d"/><text x={x} y={z+1.92}>{id}</text></g>)}
 {plan.palletRacks.map(({id,point:[x,z]},i)=><g key={id}><rect x={x-1} y={z-2.35} width="2" height="4.7" fill="#48789b" rx=".15"/>{[-1.2,1.2].map(k=><rect key={k} x={x-.8} y={z+k-1} width="1.6" height="2" fill="#bad7e4"/>)}<text x={x} y={z-2.65}>P{i+1}</text></g>)}
 {s.equipment.map((eq,i)=>{const [x,z]=machinePoint(i,s);return <g key={eq.id}><rect x={x-1.7} y={z-1} width="3.4" height="2" fill="#16474d" rx=".3"/><text className="fm-white" x={x} y={z+.32}>M{i+1}</text></g>})}
 {pallets.map((p,i)=><rect key={i} x={p.point[0]-.71} y={p.point[1]-.71} width="1.42" height="1.42" stroke="white" strokeWidth=".1" fill={p.lot.zone==='contrato'?'#5284c9':'#da9562'}/>)}
 {[[-17,12],[-3,12],[11,12]].map(([x,z])=><g key={x}>{[-3,0,3].map(dx=><rect key={dx} x={x+dx-1} y={z} width="2" height="1.2" rx=".2" fill="#a2b8bc"/>)}</g>)}
 {plan.sectors.map(({name,center:[x,z],size:[,h]},i)=><text key={name} x={x} y={z-h/2+1.38} className="fm-zone">{['Insumos','Produção','Logística','Expedição','Equipe','Finanças','Vendas','Engenharia'][i]}</text>)}
 {Object.values(DOCKS).map(({number,point:[x,z]})=><g key={number}><rect x={x-1.25} y={z-2} width="2.5" height="4" fill="#203f4b" rx=".25"/><text x={x} y={z-2.6}>Doca {number}</text></g>)}
 {visible.map((r,i)=>{const pts=r.points.map(a=>a.join(',')).join(' '),c=layers[r.layer][2];return <g key={i} onClick={()=>change(r.layer)} style={{cursor:'pointer'}}>
 <title>{r.name}</title><polyline points={pts} fill="none" stroke="#fff" strokeWidth={r.back ? .25 : .57} strokeLinejoin="round"/>
 <polyline points={pts} fill="none" stroke={c} strokeWidth={r.back ? .14 : .32} strokeDasharray={r.back?'.42 .33':undefined} strokeLinejoin="round" opacity={r.back ? .78 : 1}/>
 {(!r.back||layer>=0)&&r.points.slice(1).map(([x,y],k)=>{const [a,b]=r.points[k];if(Math.hypot(x-a,y-b)<3)return null;return <path key={k} d="M-.44 -.37 L.45 0 L-.44 .37Z" fill={c} transform={'translate('+(a+x)/2+' '+(b+y)/2+') rotate('+Math.atan2(y-b,x-a)*180/Math.PI+')'}/>})}</g>})}
 {now.filter(r=>!r.back).map((r,i)=><polyline key={i} points={r.points.map(a=>a.join(',')).join(' ')} fill="none" stroke={layers[r.layer][2]} strokeWidth=".4" strokeLinejoin="round" pointerEvents="none"/>)}
 {s.employees.map((e,i)=>{const p=employeePlace(s,i);return p.working?<circle key={e.id} cx={p.point[0]} cy={p.point[1]} r=".38" fill="#21343e" stroke="white" strokeWidth=".13"><title>{e.name} · {p.task}</title></circle>:null})}
 {now.map((r,i)=>{const [x,y]=alongDockPath(r.points,(cursor-r.start)/(r.end-r.start));return <g key={i}><circle cx={x} cy={y} r="1" fill={layers[r.layer][2]} opacity=".17"/><circle cx={x} cy={y} r=".52" fill={layers[r.layer][2]} stroke="white" strokeWidth=".18"/></g>})}
 </svg></div>
 <div className="fm-control"><button onClick={()=>setPlay(!play)} aria-label={play?'Pausar traçado':'Reproduzir traçado'}>{play?<Pause size={18}/>:<Play size={18}/>}</button><button aria-label="Reiniciar traçado" onClick={()=>seek(0)}><RotateCcw size={17}/></button><input aria-label="Progresso do traçado" type="range" min="0" max="1000" value={Math.round(time*1000)} onChange={e=>{setPlay(false);seek(+e.target.value/1000)}}/><b>{Math.round(time*100)}%</b></div>
 <div className="fm-note">{!visible.length?'Sem trajetos registrados nesta hora.':now.length>3?now.slice(0,2).map(r=>r.name).join('  •  ')+' e mais '+(now.length-2)+' trajetos':now.map(r=>r.name).join('  •  ')||title}</div>
 </article>
 <aside><button aria-pressed={layer===-1} onClick={()=>change(-1)}>Todos os trajetos</button>
 {layers.map(([name,sub,c],i)=><button key={name} disabled={!paths.some(r=>r.layer===i)} aria-pressed={layer===i} onClick={()=>change(i)}><i style={{background:c}}/><span>{name}<small>{sub}</small></span></button>)}
 <p>{overview?'Exemplo de rotas possíveis. Os dois destinos da produção são alternativas.':shortDate(Math.floor(frame.hour/24)+1)+' · '+clockLabel(frame.hour)+'. Traçados aproximados da cena, com a partida pausada.'} Linhas tracejadas indicam acesso e retorno.</p></aside>
 </div></section>
}
