// Contrato do mercado.
//
// A interface é o único ponto de contato entre o jogo e a rede. Existem duas
// implementações que a satisfazem, e o restante do código não sabe qual está
// em uso:
//
//   LocalMarketService  — livro em memória com fábricas rivais simuladas.
//                         Permite jogar sozinho e desenvolver sem servidor.
//   RemoteMarketService — cliente WebSocket do servidor autoritativo.
//
// Trocar de modo é trocar a instância; nenhum componente precisa mudar.

import type {
  AssetListing,
  ListAssetRequest,
  MarketEvent,
  MarketSnapshot,
  OrderOutcome,
  PlaceOrderRequest,
  PlayerIdentity,
} from './types';

export interface MarketService {
  /** Identificação do modo em uso, para exibir na interface. */
  readonly mode: 'local' | 'remoto';

  connect(identity: PlayerIdentity): Promise<MarketSnapshot>;
  disconnect(): void;

  placeOrder(request: PlaceOrderRequest): Promise<OrderOutcome>;
  cancelOrder(orderId: string): Promise<void>;

  listAsset(request: ListAssetRequest): Promise<AssetListing>;
  buyListing(listingId: string): Promise<AssetListing>;
  withdrawListing(listingId: string): Promise<void>;

  /** Assina o fluxo de eventos. Devolve a função de cancelamento. */
  subscribe(handler: (event: MarketEvent) => void): () => void;
}

/** Erro de negócio do mercado — a mensagem é exibida ao jogador. */
export class MarketError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MarketError';
  }
}
