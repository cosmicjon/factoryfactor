import type { GameState } from '../../game/types';
import { palletRackCount, RACK_BAYS, RACK_LEVELS, RACK_STREETS, storageExpansionQuote, type RackExpansion } from '../../game/storage-expansion';
import { formatMoney } from '../../game/selectors';
import { Button } from './kit';

export function PalletRackExpansion({state,onExpand}:{state:GameState;onExpand:(racks:RackExpansion)=>void}){
  const count=palletRackCount(state);
  return <div className="mt-4 space-y-3">
    <div><h4 className="text-sm font-semibold text-slate-100">Porta-pallets da produção</h4><p className="mt-1 text-xs text-slate-300">{count} racks instalados · {RACK_BAYS*RACK_LEVELS} posições de pallet por rack · quatro ruas atrás das máquinas.</p></div>
    <div className="grid grid-cols-4 gap-2" aria-label="Distribuição dos racks em quatro ruas">
      {Array.from({length:RACK_STREETS},(_,street)=>{const installed=Math.max(0,Math.ceil((count-street)/RACK_STREETS));return <div key={street} className="rounded border border-slate-600 bg-slate-900/60 p-2 text-center"><p className="text-xs text-slate-400">Rua {street+1}</p><p className="mt-1 text-sm font-semibold">{installed} {installed===1?'rack':'racks'}</p></div>;})}
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      {([1,2] as const).map(racks=>{const quote=storageExpansionQuote(state,racks);return <div key={racks} className="flex flex-col gap-2 rounded-lg border border-slate-600/70 p-3"><strong className="text-sm">{racks===1?'Crescer aos poucos':'Expansão completa'}</strong><p className="text-xs text-slate-300">+{racks} {racks===1?'rack':'racks'} · +{quote.capacity.toLocaleString('pt-BR',{maximumFractionDigits:1})} pontos de armazenagem</p><Button disabled={state.cash<quote.cost} onClick={()=>onExpand(racks)}>Instalar {racks} {racks===1?'rack':'racks'} · {formatMoney(quote.cost)}</Button>{state.cash<quote.cost&&<p className="text-xs text-amber-300">Faltam {formatMoney(quote.cost-state.cash)} no caixa.</p>}</div>;})}
    </div>
    <p className="text-xs text-slate-400">Cada compra instala os racks na cena, inclusive vazios. Novos módulos prolongam as mesmas quatro ruas. Capacidade compartilhada entre insumos e produtos; o ganho do almoxarife já entra nos valores acima.</p>
  </div>;
}
