// Parâmetros econômicos das contrapartes institucionais do servidor.
//
// ATENÇÃO — SINCRONIA MANUAL
// Estes números espelham `referencePrice` (produtos) e `unitCost` (itens) de
// `src/game/content.ts`. O servidor é Node puro e não passa pelo build do
// TypeScript, então não há import direto do catálogo do cliente. Ao mexer nos
// preços de referência lá, ajuste aqui também — caso contrário o servidor vai
// cotar em um patamar diferente do que o cliente exibe como referência.
//
// Unificar isso é o próximo passo natural: mover estes campos para um módulo
// .js em src/shared/ e fazer content.ts lê-los de lá.

export const TRADABLE_PRODUCTS = [
  { id: 'sup-100', sku: 'SUP-100', referencePrice: 42, baseDemand: 90 },
  { id: 'gab-200', sku: 'GAB-200', referencePrice: 96, baseDemand: 46 },
  { id: 'red-300', sku: 'RED-300', referencePrice: 265, baseDemand: 22 },
];

export const TRADABLE_ITEMS = [
  { itemId: 'aco-1020', unitCost: 11.5 },
  { itemId: 'polimero', unitCost: 7.8 },
  { itemId: 'eixo', unitCost: 26 },
  { itemId: 'rolamento', unitCost: 18 },
  { itemId: 'embalagem', unitCost: 2.1 },
  { itemId: 'lubrificante', unitCost: 34 },
  { itemId: 'epi', unitCost: 95 },
];

export const SUPPLIER = { playerId: 'npc-fornecedor', company: 'Fornecedor Industrial' };
export const CONSUMER = { playerId: 'npc-consumidor', company: 'Mercado Consumidor' };

/** Intervalo de recotação institucional, em ms. */
export const REFRESH_MS = 6000;

/** Todos os símbolos negociáveis no servidor. */
export function allSymbols() {
  return [
    ...TRADABLE_PRODUCTS.map((p) => `bem:${p.id}`),
    ...TRADABLE_ITEMS.map((i) => `item:${i.itemId}`),
  ];
}
