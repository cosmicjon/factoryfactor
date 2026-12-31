import {useState,type CSSProperties} from 'react'
import {Compass,ShieldCheck,Siren,KeyRound,Network,HeartHandshake,Factory,ChartNoAxesCombined,Expand,Landmark,Lightbulb,Handshake,Target,TriangleAlert,ChevronDown,type LucideIcon} from 'lucide-react'
import type {GameState} from '../game/types'
import {profile,styles,type Style} from '../game/management'
import './management-radar.css'

const badges:Record<Style,[string,LucideIcon,string,string]>={
 estrategico:['Estratégico',Compass,'#64dbef','Planeja recursos e coordena a produção.'],
 preventivo:['Preventivo',ShieldCheck,'#5bdfb7','Antecipa necessidades de manutenção e abastecimento.'],
 reativo:['Reativo',Siren,'#ffad77','Intervém depois de falhas ou solicitações.'],
 centralizador:['Centralizador',KeyRound,'#c4afff','Retoma o controle direto das rotinas.'],
 delegador:['Delegador',Network,'#75c2ff','Distribui responsabilidades e automatiza rotinas.'],
 humanista:['Humanista',HeartHandshake,'#ff9bbd','Investe no desenvolvimento e nas condições de trabalho.'],
 produtivista:['Produtivista',Factory,'#f5cb71','Prioriza ritmo e volume de produção.'],
 financeiro:['Financeiro',ChartNoAxesCombined,'#76e3ba','Administra reservas, crédito e capital.'],
 expansionista:['Expansionista',Expand,'#94baff','Amplia a capacidade ou entra em novos mercados.'],
 conservador:['Conservador',Landmark,'#dec7a2','Busca previsibilidade e preserva recursos.'],
 inovador:['Inovador',Lightbulb,'#cda6ff','Investe em tecnologia e novos produtos.'],
 comercial:['Comercial',Handshake,'#72d7f9','Ajusta preços, negocia e promove vendas.'],
 oportunista:['Oportunista',Target,'#ffcd63','Aproveita oportunidades pontuais de venda.'],
 negligente:['Negligente',TriangleAlert,'#ff938b','Deixa riscos operacionais conhecidos sem intervenção.']
}
function point(i:number,r:number){
 const angle=2*Math.PI*i/styles.length
 return [160+r*Math.sin(angle),160-r*Math.cos(angle)]
}
const polygon=(values:number[])=>values.map((v,i)=>point(i,v).join(',')).join(' ')
function Emblem({kind}:{kind:Style}){
 const [,Icon,color]=badges[kind]
 return <svg viewBox="0 0 40 44" width="34" height="38" aria-hidden="true" style={{color}}>
  <path d="M20 1 38 9v17L32 35 20 43 8 35 2 26V9Z" fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="1.5"/>
  <path d="M8 29 20 37 32 29" stroke="currentColor" fill="none" strokeOpacity=".65"/>
  <Icon x="9" y="8" width="22" height="22" strokeWidth="1.9"/>
 </svg>
}
export function ManagementRadar({state}:{state:GameState}){
 const [period,setPeriod]=useState<7|30|90>(90)
 const [selected,select]=useState<Style>()
 const {values,leaders,decisions,good,bad}=profile(state,period)
 const focus=selected??leaders[0]??styles[values.indexOf(Math.max(...values))]
 const [name,,color,description]=badges[focus]
 const title=leaders.length===0?'Perfil em formação':leaders.length===1?badges[leaders[0]][0]:'Perfil misto'
 const hasData=values.some(Boolean)
 return <details className="ff-radar" style={{'--accent':color} as CSSProperties}>
  <summary><Compass size={20}/>Classificação do jogador<ChevronDown size={17}/></summary>
  <div className="mr-body">
   <div className="mr-period" role="group" aria-label="Período da partida">
    {([7,30,90] as const).map(n=><button type="button" key={n} aria-pressed={period===n} onClick={()=>{setPeriod(n);select(undefined)}}>{n} dias</button>)}
   </div>
   <div className="mr-title" aria-live="polite">{title}</div>
   <div className="mr-note">{leaders.length>1?leaders.map(k=>badges[k][0]).join(' · '):!decisions?'Tome decisões na fábrica para formar seu perfil.':'Tendências desta partida · intensidade relativa'}</div>
   <div className="mr-chart">
    <svg viewBox="0 0 320 320" role="img" aria-label="Intensidade relativa dos 14 estilos de gestão. Valores na lista de emblemas.">
     {[25,50,75,100].map(r=><polygon key={r} points={polygon(styles.map(()=>r))} fill="#244957" fillOpacity=".13" stroke="#395768"/>)}
     {styles.map((k,i)=>{const [x,y]=point(i,100);return <line key={k} x1="160" y1="160" x2={x} y2={y} stroke={focus===k?color:'#355162'}/>})}
     {hasData&&<polygon points={polygon(values)} stroke="#63e6cf" strokeWidth="2.4" strokeLinejoin="round" fill="#41d2c0" fillOpacity=".24"/>}
     {values.map((v,i)=>v>0&&<circle key={i} cx={point(i,v)[0]} cy={point(i,v)[1]} r={styles[i]===focus?5:3} fill={styles[i]===focus?color:'#92fce6'}/>)}
    </svg>
    {styles.map((k,i)=>{
     const [x,y]=point(i,135)
     return <button type="button" key={k} title={badges[k][0]} aria-label={badges[k][0]} aria-pressed={focus===k} style={{left:x/3.2+'%',top:y/3.2+'%'}} onClick={()=>select(k)}><Emblem kind={k}/></button>
    })}
   </div>
   <div className="mr-focus" aria-live="polite"><Emblem kind={focus}/><div><strong>{name}</strong><div>{description}</div></div></div>
   <div className="mr-list">{styles.map((k,i)=><button type="button" key={k} onClick={()=>select(k)} aria-pressed={focus===k}>
    <Emblem kind={k}/>{badges[k][0]}<b>{values[i]||'—'}</b>
   </button>)}</div>
   <div className="mr-note">Escala de 0 a 100 · Traço indica ausência de sinal.</div>
   <div className="mr-results">Desfechos observados<br/>{good} favoráveis · {bad} adversos</div>
   <div className="mr-note">Ordens, entregas e falhas acompanhadas no período. O perfil é local e não altera os pontos do ranking.</div>
  </div>
 </details>
}
