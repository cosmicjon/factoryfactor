import { useState } from 'react';
import { useGame } from '../../game/context';
import { limits, pending, route, type Sample } from '../../game/engineering';
import { shortDate, clockTime } from '../../game/calendar';
import { dayOf } from '../../game/selectors';
import { allocateFinishedLots } from '../../game/finished-goods';
import { staged } from '../../game/movement';
import { itemModel } from '../../game/content';
import { Card } from '../ui/kit';
import { PanelActions } from '../ui/HorizontalPanels';

const percent = (n: number) => (100*n).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';

function ControlChart({history}: {history: Sample[]}) {
  const monitored = history.filter(s=>s.cep);
  const points = monitored.map((s,i)=>({rate:s.defects/s.count, bands:limits(monitored.slice(0,i),s)})).slice(-12);
  const last = points[points.length-1];
  const bands = last?.bands;
  const max = Math.max(.1,...points.map(p=>Math.max(p.rate,p.bands?.high ?? 0)));
  const x = (i:number) => 8 + 304*i/Math.max(1,points.length-1);
  const y = (v:number) => 88 - 78*v/max;
  return <Card title="Carta p · reprovação na primeira inspeção">
    <div className="text-xs text-slate-300">
      {!bands ? <p>Formando a referência · {monitored.length}/5 lotes. A comparação começa no sexto.</p> :
        <p className={bands.outside?'text-amber-300':'text-emerald-300'}>
          {bands.outside?'Fora dos limites · confira a linha':'Dentro dos limites'} · Último lote {percent(last.rate)}
        </p>}
      {!!points.length && <svg viewBox="0 0 320 98" role="img" aria-label="Reprovação por lote, do mais antigo ao mais recente" className="mt-2 w-full rounded bg-slate-950/60" style={{maxHeight:150}}>
        {[10,49,88].map(v=><path key={v} d={'M8 '+v+'h304'} stroke="#334155"/>)}
        {(['high','mean','low'] as const).map(k=><polyline key={k} fill="none" stroke={k==='mean'?'#34d399':'#fbbf24'} strokeDasharray="4 3"
          points={points.map((p,i)=>p.bands?x(i)+','+y(p.bands[k]):'').join(' ')}/>)}
        <polyline fill="none" stroke="#38bdf8" strokeWidth="2" points={points.map((p,i)=>x(i)+','+y(p.rate)).join(' ')}/>
        {points.map((p,i)=><circle key={i} cx={x(i)} cy={y(p.rate)} r="3" fill={p.bands?.outside?'#fb7185':'#7dd3fc'}><title>{percent(p.rate)}</title></circle>)}
      </svg>}
      {bands && <div className="mt-2 flex flex-wrap gap-3">
        <span className="text-sky-300">Reprovação</span>
        <span className="text-emerald-300">Média {percent(bands.mean)}</span>
        <span className="text-amber-300">Limites {percent(bands.low)} a {percent(bands.high)}</span>
      </div>}
      <p className="mt-2 text-slate-400">Referência de até 12 lotes anteriores com CEP. Limites de três desvios ajustados ao tamanho de cada lote.</p>
    </div>
  </Card>;
}

export function ProcessPanel() {
  const {state} = useGame();
  const [id,select] = useState('');
  const options = state.products.filter(p=>p.unlocked || state.engineering?.[p.id]);
  const product = options.find(p=>p.id===id) ?? options[0];
  if (!product) return <Card>Nenhum produto disponível.</Card>;
  const log = state.engineering?.[product.id];
  const inspected = log?.inspected ?? 0;
  const first = inspected - (log?.rejected ?? 0);
  const history = log?.history ?? [];
  const lots = allocateFinishedLots(state).filter(l=>l.productId===product.id);
  const reserved = lots.reduce((n,l)=>n+(l.contractId?l.qty:0),0);
  const dock = lots.reduce((n,l)=>n+(l.contractId && staged(state,l.contractId)?l.qty:0),0);
  const steps = route(product.sku);
  const progress = state.productionRemainders?.[product.id] ?? 0;
  const intermediate = progress > 0 ? steps[Math.min(2,Math.floor(progress*3))] : null;
  const active = Object.values(state.machineProducts??{}).some(ids=>ids.includes(product.id));
  return <div className="space-y-3">
    <Card title="Fluxo produtivo">
      <select aria-label="Produto acompanhado" value={product.id} onChange={e=>select(e.target.value)}
        className="mb-3 w-full rounded border border-slate-600 bg-slate-900 p-2 text-sm text-white">
        {options.map(p=><option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}
      </select>
      <div className="text-xs text-slate-400">Matéria-prima · {product.bom.filter(b=>b.itemId!=='embalagem').map(b=>itemModel(b.itemId).name).join(' · ')}</div>
      <div className="my-2 flex flex-wrap gap-2 text-xs">
        {[...steps,'Inspeção'].map((s,i)=><span key={s} className="rounded bg-sky-950 px-2 py-2 text-sky-200">{i+1} · {s}</span>)}
      </div>
      <p className="text-xs text-slate-400">{active?'Máquina em uso':'Sem operação neste ciclo'} · As três etapas compartilham o ciclo da máquina. </p>
      <p className="mt-1 text-xs text-slate-300">Progresso intermediário · {intermediate ? 'etapa estimada ('+intermediate+', '+percent(progress)+' do ciclo)' : 'sem peça parcial'}.</p>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {([['Inspecionadas',inspected],['Aprovadas de primeira',first],['Em retrabalho',pending(log)],['Refugo',log?.scrap??0]] as const).map(([label,n],i)=>
          <div key={label} className="rounded bg-slate-900 p-2"><b className={['text-white','text-emerald-300','text-amber-300','text-rose-300'][i]}>{n}</b><div className="text-slate-300">{label}</div></div>)}
      </div>
      <div className="my-3 space-y-2 text-xs text-slate-300">
        <p><b className="text-amber-300">Retrabalho → máquina</b> · {log?.recovered??0} recuperadas. Cada recuperação usa 35% do tempo de uma peça, sem novo consumo de material.</p>
        <p><b className="text-emerald-300">Liberadas → embalagem → estoque</b> · {first+(log?.recovered??0)} liberadas desde o início do registro.</p>
        <p>Estoque final → expedição · {state.finishedGoods[product.id]??0} un. no total. Reservas de contrato · {reserved-dock} em estoque e {dock} na doca.</p>
      </div>
      <PanelActions actions={[{tab:'Tecnologias',label:'Ver tecnologias'}]}/>
    </Card>
    {state.completedTech.includes('cep') ? <ControlChart history={history}/> :
      <Card title="Controle Estatístico do Processo"><p className="text-xs text-slate-300">A inspeção já funciona. Conclua a tecnologia para ativar a carta de controle e os alertas de desvio.</p></Card>}
    <Card title="Últimos lotes inspecionados">
      {!history.length && <p className="text-xs text-slate-400">A primeira produção deste item iniciará o histórico.</p>}
      {history.slice(-6).reverse().map((s,i)=><div key={i} className="flex flex-wrap justify-between gap-1 border-b border-slate-700 py-2 text-xs text-slate-300">
        <span>{shortDate(dayOf(s.hour))} · {clockTime(s.hour)}</span>
        <span>{s.count-s.defects}/{s.count} aprovadas · {s.defects-s.scrap} para retrabalho · {s.scrap} refugo</span>
      </div>)}
    </Card>
  </div>;
}
