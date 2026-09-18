import type { GameState } from '../../game/types';
import type { PendingSale } from '../../visual/model';
import { expeditionLots, expeditionPallets, EXPEDITION_ZONES, lotName, type ExpeditionZone } from '../../visual/expedition-model';
import { productPackaging } from '../../game/finished-goods';
import { Card, Empty } from './kit';

export function ExpeditionInventory({state,pending=[]}:{state:GameState;pending?:readonly PendingSale[]}){
 const lots=expeditionLots(state,pending);
 const condensed=expeditionPallets(state,pending).filter(p=>p.overflowLots).reduce((n,p)=>n+p.pallets,0);
 return <div className="space-y-4">
  <p className="text-sm text-slate-300">Cada pallet guarda um produto de um lote. Azul: contratos. Ocre: disponível no balcão. Violeta: vendido, aguardando a doca 3.</p>
  {condensed>0&&<p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">A cena agrupa a representação de {condensed} pallets em marcadores de resumo. Todos os lotes e quantidades continuam separados na relação abaixo. O espaço do galpão não aumenta com o acúmulo.</p>}
  {(Object.keys(EXPEDITION_ZONES) as ExpeditionZone[]).map(zone=>{
   const selected=lots.filter(l=>l.zone===zone),units=selected.reduce((n,l)=>n+l.qty,0),pallets=selected.reduce((n,l)=>n+l.pallets,0);
   return <Card key={zone} title={EXPEDITION_ZONES[zone].label} hint={`${units.toLocaleString('pt-BR')} peças · ${pallets} ${pallets===1?'pallet':'pallets'}`}>
    {!selected.length?<Empty>{zone==='aguardo'?'Nenhuma venda aguardando saída.':'Nenhum lote nesta área.'}</Empty>:selected.map(l=>{
     const p=state.products.find(p=>p.id===l.productId),pack=productPackaging(l.productId);
     return <div key={`${zone}:${l.contractId??''}:${l.id}`} className="border-b border-slate-700 py-3 last:border-0">
      <div className="flex flex-wrap justify-between gap-2 text-sm"><strong>{p?.sku??l.productId} · {p?.name}</strong><b>{l.qty} peças</b></div>
      <p className="text-sm text-slate-300">{lotName(l)}{l.client?` · ${l.client}`:''}</p>
      <p className="text-sm text-slate-400">{l.pallets} {l.pallets===1?'pallet':'pallets'} · {l.packs} {l.packs===1?'embalagem':'embalagens'} · {pack.label.toLowerCase()} ({pack.unitsPerPack} {pack.unitsPerPack===1?'peça':'peças'}/embalagem){l.qty%pack.unitsPerPack?` · última com ${l.qty%pack.unitsPerPack} peças`:''}</p>
     </div>;
    })}
   </Card>;
  })}
  <p className="text-xs text-slate-400">Retirada pelos lotes mais antigos. Contratos usam suas reservas e o saldo livre; o balcão só vende o Estoque Balcão. Peças já vendidas não entram novamente no saldo. A última embalagem pode estar incompleta, sempre com peças inteiras.</p>
 </div>;
}
