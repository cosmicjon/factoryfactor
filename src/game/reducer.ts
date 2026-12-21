import {checkSupply} from './engine';
// Todas as decisões do jogador passam por aqui. Cada handler valida caixa,
// pré-requisitos e capacidade antes de alterar o estado; ações inválidas
// devolvem o estado com um evento explicando o motivo.

import {
  ITEM_MODELS,
  SHIFT_HOURS,
  equipmentModel,
  initiative as initiativeById,
  itemModel,
  market as marketById,
  campaign as campaignById,
  roleModel,
  technology,
  toolModel,
} from './content';
import {
  acceptInvestor,
  assignOperator,
  buyProperty,
  financePropertyPurchase,
  releaseProperty,
  rentProperty,
  hireCandidate,
  orderStock,
  post,
  pushEvent,
  replaceTool,
  serviceEquipment,
  settleLoan,
  signContract,
  startEquipment,
  takeLoan,
  tick,
} from './engine';
import { generateProposals } from './contracts';
import { storageExpansionQuote, type RackExpansion } from './storage-expansion';
import { blueprint, missingForBlueprint } from './blueprints';
import { channelCooldown, recruitmentChannel, searchCandidates } from './candidates';
import { canDelegate, delegationArea } from './delegation';
import { machineSlots } from './properties';
import { createInitialState } from './initialState';
import { uid } from './rng';
import { clamp, dayOf, equipmentReport, formatMoney, isUnlocked, storageCapacity } from './selectors';
import { TUTORIAL_STEPS } from './tutorial';
import { availableCash } from './selectors';
import { BANKRUPTCY_FLOOR } from './engine';
import { applyMarketAction, type MarketAction } from './market/marketReducer';
import type {
  DelegationAreaId,
  GameState,
  NegotiableTerms,
  Positioning,
  RecruitmentChannel,
  SalesStrategy,
} from './types';

import { applyWorkforce, type WorkforceAction } from './workforce';
export type GameAction = WorkforceAction
  | { type: 'TICK' }
  | { type: 'SET_CASH_RESERVE'; value: number }
  | { type: 'SKIP_TO_MORNING' }
  | { type:'SET_FORKLIFT'; kind:'gas'|'electric'; enabled:boolean }
  | { type:'SET_MOVEMENT_LEAD'; job:import('./movement').Job; employeeId:string }
  | { type: 'SET_AUTO_PAUSE'; enabled: boolean }
  | { type: 'TOGGLE_PAUSE' }
  | { type: 'SET_SPEED'; speed: 1 | 2 | 4 }
  | { type: 'TUTORIAL_ACK' }
  | { type: 'INTRO_ACK' }
  | { type: 'INSPECT_EQUIPMENT'; equipmentId: string }
  | { type: 'ORDER_STOCK'; itemId: string; qty: number }
  | { type: 'SET_REORDER_POINT'; itemId: string; value: number }
  | { type: 'SET_AUTO_REORDER'; itemId: string; enabled: boolean; qty?: number }
  | { type: 'EXPAND_STORAGE'; racks?: RackExpansion }
  | { type: 'SEARCH_CANDIDATES'; channel: RecruitmentChannel }
  | { type: 'HIRE'; candidateId: string }
  | { type: 'FIRE'; employeeId: string }
  | { type: 'ASSIGN_OPERATOR'; employeeId: string; equipmentId: string | null }
  | { type: 'SET_WAGE'; employeeId: string; wage: number }
  | { type: 'START_EQUIPMENT'; equipmentId: string }
  | { type: 'STOP_EQUIPMENT'; equipmentId: string }
  | { type: 'SET_EQUIPMENT_SPEED'; equipmentId: string; speed: number }
  | { type: 'SET_NIGHT_SHIFT'; equipmentId: string; enabled: boolean }
  | { type: 'MAINTAIN_EQUIPMENT'; equipmentId: string }
  | { type: 'BUY_EQUIPMENT'; modelId: string }
  | { type: 'BUY_TOOL'; modelId: string }
  | { type: 'INSTALL_TOOL'; toolId: string; equipmentId: string }
  | { type: 'UNINSTALL_TOOL'; toolId: string }
  | { type: 'REPLACE_TOOL'; toolId: string }
  | { type: 'SET_PRICE'; productId: string; price: number }
  | { type: 'TOGGLE_PRODUCT'; productId: string }
  | { type: 'SET_STRATEGY'; patch: Partial<SalesStrategy> }
  | { type: 'REFRESH_CONTRACTS' }
  | { type: 'ACCEPT_CONTRACT'; contractId: string; terms?: NegotiableTerms }
  | { type: 'SET_DELEGATION'; area: DelegationAreaId; enabled: boolean }
  | { type: 'BUY_VEHICLE' }
  | { type: 'SERVICE_VEHICLE'; vehicleId: string }
  | { type: 'BUILD_LAB' }
  | { type: 'START_RESEARCH'; techId: string }
  | { type: 'START_PRODUCT_PROJECT'; blueprintId: string }
  | { type: 'RENT_PROPERTY'; propertyId: string }
  | { type: 'BUY_PROPERTY'; propertyId: string }
  | { type: 'FINANCE_PROPERTY'; propertyId: string; termMonths: number }
  | { type: 'RELEASE_PROPERTY'; unitId: string }
  | { type: 'TAKE_LOAN'; lenderId: string; principal: number; termMonths: number }
  | { type: 'SETTLE_LOAN'; loanId: string }
  | { type: 'ACCEPT_INVESTOR'; investorId: string }
  | { type: 'SET_MARKETING_BUDGET'; value: number }
  | { type: 'START_CAMPAIGN'; campaignId: string }
  | { type: 'ENTER_MARKET'; marketId: string }
  | { type: 'START_INITIATIVE'; initiativeId: string }
  | { type: 'LOAD_STATE'; state: GameState }
  | { type: 'RESET_GAME' }
  | (MarketAction & { type: string });

import { LAB_COST } from './content';
const VEHICLE_PRICE = 38000;

function afford(state: GameState, amount: number, what: string): boolean {
  if (availableCash(state) >= amount) return true;
  pushEvent(
    state,
    `Caixa insuficiente para ${what}: faltam ${(amount - availableCash(state)).toFixed(2)}.`,
    'erro',
  );
  return false;
}

// -------------------------------------------------------------- Tutorial

function advanceTutorial(state: GameState, actionType: string): void {
  const step = TUTORIAL_STEPS[state.tutorialStep];
  if (!step || !step.completedBy.includes(actionType)) return;

  for (const feature of step.unlocks) {
    if (!state.unlocked.includes(feature)) state.unlocked.push(feature);
  }
  if (step.reward) pushEvent(state, step.reward, 'tutorial');

  state.tutorialStep += 1;
  if (state.tutorialStep >= TUTORIAL_STEPS.length) {
    state.tutorialCompleted = true;
    state.persistenceEnabled = true;
    pushEvent(
      state,
      'Roteiro de abertura concluído. A fábrica é sua e o progresso passa a ser salvo sozinho.',
      'sucesso',
    );
  } else {
    const next = TUTORIAL_STEPS[state.tutorialStep];
    pushEvent(state, `Próximo passo: ${next.title}.`, 'tutorial');
  }
}

// -------------------------------------------------------------- Handlers

function apply(state: GameState, action: GameAction): boolean {
  switch (action.type) {
    case 'SET_CASH_RESERVE':
      if (!Number.isFinite(action.value) || action.value < 0) return false;
      state.autoReorderCashFloor = Math.round(action.value); return true;
    case 'SET_FORKLIFT':
      state.forklifts={...(state.forklifts??{gas:true,electric:true}),[action.kind]:action.enabled};
      return true;
    case 'SET_MOVEMENT_LEAD': state.movementLeads={...state.movementLeads,[action.job]:action.employeeId};return true;
    case 'SET_AUTO_PAUSE': state.autoPauseImportant=action.enabled; return true;
    case 'SKIP_TO_MORNING': {
      const h=state.hour%24;
      if(h>=8&&h<18)return false;
      state.skipUntilHour=state.hour+(h<8?8-h:32-h);state.paused=false;return true;
    }
    case 'CREATE_MANUFACTURING_ORDER': case 'CANCEL_MANUFACTURING_ORDER': case 'SET_MANUFACTURING_MODE': case 'DECIDE_OVERTIME': case 'CHANGE_ROLE': case 'PROMOTE_EMPLOYEE':
      pushEvent(state,applyWorkforce(state,action),'info');return true;
    case 'TOGGLE_PAUSE':
      delete state.skipUntilHour;
      state.paused = !state.paused;
      return true;

    case 'SET_SPEED':
      state.speed = action.speed;
      return true;

    case 'TUTORIAL_ACK':
      return true;

    case 'INTRO_ACK':
      state.introSeen = true;
      return true;

    // ------------------------------------------------------ Produção
    case 'INSPECT_EQUIPMENT': {
      const eq = state.equipment.find((e) => e.id === action.equipmentId);
      if (!eq) return false;
      const report = equipmentReport(state, eq);
      pushEvent(
        state,
        `${report.model.name}: faz ${report.model.capacity} peças/h no papel, está em ` +
          `${eq.integrity.toFixed(0)}% de estado, entrega acabamento ${report.model.baseQuality} ` +
          `sozinha e a revisão custa ${report.model.maintenanceCost.toFixed(0)}.`,
        'tutorial',
      );
      return true;
    }

    case 'START_EQUIPMENT':
      return startEquipment(state, action.equipmentId);

    case 'STOP_EQUIPMENT': {
      const eq = state.equipment.find((e) => e.id === action.equipmentId);
      if (!eq || eq.status === 'manutencao') return false;
      eq.status = 'parado';
      pushEvent(state, `${equipmentModel(eq.modelId).name} foi parada.`, 'info');
      return true;
    }

    case 'SET_EQUIPMENT_SPEED': {
      const eq = state.equipment.find((e) => e.id === action.equipmentId);
      if (!eq) return false;
      eq.speed = clamp(action.speed, 0.6, 1.4);
      return true;
    }

    case 'SET_NIGHT_SHIFT': {
      const eq = state.equipment.find((e) => e.id === action.equipmentId);
      if (!eq) return false;
      eq.nightShift = action.enabled;
      const model = equipmentModel(eq.modelId);
      pushEvent(
        state,
        action.enabled
          ? `${model.name} passa a rodar 24h. Fora das 8h às 18h a hora do operador custa 60% a mais e cansa muito mais rápido.`
          : `${model.name} volta a rodar só das 8h às 18h. A equipe descansa à noite.`,
        action.enabled ? 'alerta' : 'info',
      );
      return true;
    }

    case 'MAINTAIN_EQUIPMENT':
      return serviceEquipment(state, action.equipmentId);

    case 'BUY_EQUIPMENT': {
      const model = equipmentModel(action.modelId);
      // Máquina ocupa chão. Antes cabiam vinte prensas num barracão de 900
      // pontos: o galpão não tinha tamanho, era só um número de armazenagem.
      const vagas = machineSlots(state);
      if (state.equipment.length >= vagas) {
        pushEvent(
          state,
          `Não há vaga no chão de fábrica: as unidades ocupadas comportam ${vagas} máquina(s) e ` +
            `você já tem ${state.equipment.length}. Alugue, financie ou compre outro imóvel no ` +
            'painel Imóveis.',
          'erro',
        );
        return false;
      }
      if (!afford(state, model.price, `comprar ${model.name}`)) return false;
      post(state, 'investimento', `Aquisição — ${model.name}`, -model.price);
      state.equipment.push({
        id: uid('eq'),
        modelId: model.modelId,
        integrity: 100,
        status: 'parado',
        operators: [],
        tools: [],
        hoursRun: 0,
        maintenanceUntil: null,
        speed: 1,
        nightShift: false,
        resumeAfterMaintenance: false,
      });
      pushEvent(state, `${model.name} instalada no galpão. Aloque operadores para ligar.`, 'sucesso');
      return true;
    }

    case 'BUY_TOOL': {
      const model = toolModel(action.modelId);
      if (!afford(state, model.price, `comprar ${model.name}`)) return false;
      post(state, 'investimento', `Ferramenta — ${model.name}`, -model.price);
      state.tools.push({ id: uid('tool'), modelId: model.modelId, durability: 100, installedOn: null });
      pushEvent(state, `${model.name} disponível no ferramental.`, 'sucesso');
      return true;
    }

    case 'INSTALL_TOOL': {
      const tool = state.tools.find((t) => t.id === action.toolId);
      const eq = state.equipment.find((e) => e.id === action.equipmentId);
      if (!tool || !eq) return false;
      const model = equipmentModel(eq.modelId);
      if (eq.tools.length >= model.toolSlots) {
        pushEvent(state, `${model.name} não tem slot livre para ferramenta.`, 'erro');
        return false;
      }
      if (tool.installedOn) {
        const old = state.equipment.find((e) => e.id === tool.installedOn);
        if (old) old.tools = old.tools.filter((id) => id !== tool.id);
      }
      tool.installedOn = eq.id;
      eq.tools.push(tool.id);
      const toolInfo = toolModel(tool.modelId);
      const synergy = toolInfo.worksWith.includes(model.tag);
      pushEvent(
        state,
        synergy
          ? `${toolInfo.name} instalada em ${model.name} — sinergia ativa.`
          : `${toolInfo.name} instalada em ${model.name}, mas sem sinergia com equipamento ${model.tag}.`,
        synergy ? 'sucesso' : 'alerta',
      );
      return true;
    }

    case 'REPLACE_TOOL':
      return replaceTool(state, action.toolId);

    case 'UNINSTALL_TOOL': {
      const tool = state.tools.find((t) => t.id === action.toolId);
      if (!tool || !tool.installedOn) return false;
      const eq = state.equipment.find((e) => e.id === tool.installedOn);
      if (eq) eq.tools = eq.tools.filter((id) => id !== tool.id);
      tool.installedOn = null;
      return true;
    }

    // ------------------------------------------------------ Estoque
    case 'ORDER_STOCK':
      return orderStock(state, action.itemId, action.qty);

    case 'SET_REORDER_POINT': {
      const line = state.stock.find((s) => s.itemId === action.itemId);
      if (line) line.reorderPoint = Math.max(0, action.value);
      else
        state.stock.push({
          itemId: action.itemId,
          qty: 0,
          avgCost: itemModel(action.itemId).unitCost,
          reorderPoint: Math.max(0, action.value),
          autoReorder: false,
          autoReorderQty: itemModel(action.itemId).suggestedOrder,
        });
      return true;
    }

    case 'SET_AUTO_REORDER': {
      const model = itemModel(action.itemId);
      let line = state.stock.find((s) => s.itemId === action.itemId);
      if (!line) {
        line = {
          itemId: action.itemId,
          qty: 0,
          avgCost: model.unitCost,
          reorderPoint: 0,
          autoReorder: false,
          autoReorderQty: model.suggestedOrder,
        };
        state.stock.push(line);
      }
      line.autoReorder = action.enabled;
      if (action.qty !== undefined) line.autoReorderQty = Math.max(1, Math.round(action.qty));
      // Ligar a reposição sem nível mínimo não faria nada: sugerimos um.
      if (action.enabled && line.reorderPoint <= 0) {
        line.reorderPoint = Math.max(1, Math.round(model.suggestedOrder * 0.35));
      }
      pushEvent(
        state,
        action.enabled
          ? `Reposição automática de ${model.name} ligada: ${line.autoReorderQty} ${model.unit} sempre que o saldo cair a ${line.reorderPoint.toFixed(0)}.`
          : `Reposição automática de ${model.name} desligada.`,
        'info',
      );
      return true;
    }

    case 'EXPAND_STORAGE': {
      // Obra interna: mezanino e porta-paletes dentro do que já existe. Fica
      // mais cara conforme o depósito cresce, e não cria vaga de máquina —
      // para isso é preciso outro imóvel.
      const racks=action.racks??2;
      if(racks!==1&&racks!==2)return false;
      const {cost,baseCapacity}=storageExpansionQuote(state,racks);
      if (!afford(state, cost, 'expandir o almoxarifado')) return false;
      post(state, 'investimento', `Expansão interna do almoxarifado · ${racks} ${racks===1?'rack':'racks'} porta-pallets`, -cost);
      state.storageExpansion = (state.storageExpansion??0)+baseCapacity;
      pushEvent(
        state,
        `${racks===1?'Instalado 1 rack':'Instalados 2 racks'} porta-pallets. Depósito ampliado: agora cabem ${storageCapacity(state).toFixed(0)} pontos de espaço.`,
        'sucesso',
      );
      return true;
    }

    // ------------------------------------------------------ Imóveis
    case 'RENT_PROPERTY':
      return rentProperty(state, action.propertyId);

    case 'BUY_PROPERTY':
      return buyProperty(state, action.propertyId);

    case 'FINANCE_PROPERTY':
      return financePropertyPurchase(state, action.propertyId, action.termMonths);

    case 'RELEASE_PROPERTY':
      return releaseProperty(state, action.unitId);

    // ------------------------------------------------------ RH
    case 'SEARCH_CANDIDATES': {
      const model = recruitmentChannel(action.channel);
      const day = dayOf(state.hour);
      const espera = channelCooldown(state, action.channel, day);
      if (espera > 0) {
        pushEvent(
          state,
          `${model.name}: a busca anterior ainda está em andamento. Faltam ${espera} dia(s) ` +
            'para acionar este canal de novo.',
          'erro',
        );
        return false;
      }
      if (model.cost > 0 && !afford(state, model.cost, `acionar ${model.name.toLowerCase()}`)) {
        return false;
      }
      if (model.cost > 0) {
        post(state, 'recrutamento', `Recrutamento — ${model.name}`, -model.cost);
      }

      const found = searchCandidates(state, action.channel);
      state.candidates = found;
      state.recruitment = {
        lastChannel: action.channel,
        lastSearchDay: { ...state.recruitment.lastSearchDay, [action.channel]: day },
      };

      pushEvent(
        state,
        found.length === 0
          ? `${model.name} não encontrou ninguém: a praça já não tem profissional nessa faixa de ` +
            'experiência que aceite trabalhar com a reputação de hoje.'
          : `${model.name}: ${found.length} currículo(s) na mesa` +
            (model.cost > 0 ? ` por ${formatMoney(model.cost)}.` : ', sem custo.'),
        found.length === 0 ? 'alerta' : 'sucesso',
      );
      return true;
    }

    case 'HIRE':
      return hireCandidate(state, action.candidateId);

    case 'FIRE': {
      const employee = state.employees.find((e) => e.id === action.employeeId);
      if (!employee) return false;
      // Rescisão: 40% de 30 dias de trabalho, na jornada real do turno.
      const severance = employee.wage * SHIFT_HOURS * 30 * 0.4;
      post(state, 'salario', `Rescisão — ${employee.name}`, -severance);
      state.employees = state.employees.filter((e) => e.id !== employee.id);
      // Quem foi desligado não volta ao funil — o id da pessoa na base já entrou
      // em `hiredCandidateIds` na contratação e continua lá.
      for (const eq of state.equipment) {
        eq.operators = eq.operators.filter((id) => id !== employee.id);
        if (eq.operators.length === 0 && eq.status === 'operando') eq.status = 'parado';
      }
      pushEvent(state, `${employee.name} desligado(a). Rescisão de ${severance.toFixed(2)}.`, 'alerta');
      return true;
    }

    case 'ASSIGN_OPERATOR':
      return assignOperator(state, action.employeeId, action.equipmentId);

    case 'SET_WAGE': {
      const employee = state.employees.find((e) => e.id === action.employeeId);
      if (!employee) return false;
      const base = roleModel(employee.role).baseWage;
      employee.wage = clamp(action.wage, base * 0.6, base * 3);
      return true;
    }

    // ------------------------------------------------------ Vendas
    case 'SET_PRICE': {
      const product = state.products.find((p) => p.id === action.productId);
      if (!product) return false;
      product.price = Math.max(1, Math.round(action.price * 100) / 100);
      pushEvent(state, `${product.sku} precificado a ${product.price.toFixed(2)}.`, 'info');
      return true;
    }

    case 'TOGGLE_PRODUCT': {
      const product = state.products.find((p) => p.id === action.productId);
      if (!product || !product.unlocked) return false;
      product.active = !product.active;
      return true;
    }

    case 'SET_STRATEGY': {
      state.strategy = { ...state.strategy, ...action.patch };
      state.strategy.discount = clamp(state.strategy.discount, 0, 0.3);
      state.strategy.contractShare = clamp(state.strategy.contractShare, 0, 1);
      // O posicionamento reajusta o preço de tabela em relação à referência.
      const factor: Record<Positioning, number> = { custo: 0.9, equilibrado: 1, premium: 1.22 };
      if (action.patch.positioning) {
        for (const product of state.products) {
          product.price = Math.round(product.referencePrice * factor[action.patch.positioning] * 100) / 100;
        }
        pushEvent(state, `Posicionamento global alterado para "${action.patch.positioning}".`, 'info');
      }
      return true;
    }

    // ------------------------------------------------------ Logística
    case 'REFRESH_CONTRACTS':
      generateProposals(state);
      return true;

    case 'ACCEPT_CONTRACT':
      // A assinatura vive no motor porque o representante comercial delegado usa
      // exatamente a mesma porta — mesma conta de preço, mesma multa, mesmo
      // poder de barganha. Ver `signContract` em engine.ts.
      return signContract(state, action.contractId, action.terms);

    case 'SET_DELEGATION': {
      const area = delegationArea(action.area);
      if (action.enabled && !canDelegate(state, action.area)) {
        pushEvent(
          state,
          `Para delegar ${area.name.toLowerCase()} é preciso ter um ${roleModel(area.role).name} na equipe.`,
          'erro',
        );
        return false;
      }
      state.delegation = { ...state.delegation, [action.area]: action.enabled };
      pushEvent(
        state,
        action.enabled
          ? `${area.name} agora roda no automático. ${area.limit}`
          : `${area.name} voltou para as suas mãos.`,
        'info',
      );
      return true;
    }

    case 'BUY_VEHICLE': {
      if (!afford(state, VEHICLE_PRICE, 'comprar um caminhão')) return false;
      post(state, 'investimento', 'Aquisição de veículo', -VEHICLE_PRICE);
      state.vehicles.push({
        id: uid('veh'),
        name: `Caminhão ${String.fromCharCode(65 + state.vehicles.length)}`,
        capacity: 180,
        condition: 100,
        costPerDay: 120,
        status: 'disponivel',
      });
      pushEvent(state, 'Novo caminhão na frota. O frete spot deixa de ser cobrado.', 'sucesso');
      return true;
    }

    case 'SERVICE_VEHICLE': {
      const vehicle = state.vehicles.find((v) => v.id === action.vehicleId);
      if (!vehicle) return false;
      const cost = 900 + (100 - vehicle.condition) * 26;
      if (!afford(state, cost, `revisar ${vehicle.name}`)) return false;
      post(state, 'manutencao', `Revisão — ${vehicle.name}`, -cost);
      vehicle.condition = 100;
      pushEvent(state, `${vehicle.name} revisado. Conservação em 100%.`, 'sucesso');
      return true;
    }

    // ------------------------------------------------------ P&D
    case 'BUILD_LAB': {
      if (!afford(state, LAB_COST, 'montar um laboratório')) return false;
      post(state, 'pesquisa', 'Montagem de laboratório', -LAB_COST);
      state.laboratories += 1;
      pushEvent(state, `Laboratório ${state.laboratories} em funcionamento: +3 pontos de pesquisa por dia.`, 'sucesso');
      return true;
    }

    case 'START_RESEARCH': {
      const tech = technology(action.techId);
      if (!tech) return false;
      if (state.research) {
        pushEvent(state, 'Já existe um projeto em andamento no laboratório.', 'erro');
        return false;
      }
      if (state.laboratories === 0) {
        pushEvent(state, 'Sem laboratório não há pesquisa. Monte um primeiro.', 'erro');
        return false;
      }
      if (state.researchPoints < tech.cost) {
        pushEvent(
          state,
          `Pontos de pesquisa insuficientes: ${state.researchPoints.toFixed(0)} de ${tech.cost}.`,
          'erro',
        );
        return false;
      }
      state.researchPoints -= tech.cost;
      state.research = { kind: 'tecnologia', techId: tech.techId, daysDone: 0 };
      pushEvent(state, `Projeto "${tech.name}" iniciado (${tech.researchDays} dias).`, 'sucesso');
      return true;
    }

    case 'START_PRODUCT_PROJECT': {
      const bp = blueprint(action.blueprintId);
      if (!bp) return false;
      if (state.completedBlueprints.includes(bp.blueprintId)) {
        pushEvent(state, `O projeto do ${bp.name} já foi desenvolvido.`, 'erro');
        return false;
      }
      if (state.research) {
        pushEvent(state, 'Já existe um projeto em andamento no laboratório.', 'erro');
        return false;
      }
      if (state.laboratories === 0) {
        pushEvent(state, 'Sem laboratório não há projeto de produto. Monte um primeiro.', 'erro');
        return false;
      }

      const missing = missingForBlueprint(state, bp);
      if (missing.length > 0) {
        pushEvent(
          state,
          `O projeto do ${bp.name} ainda não é viável: falta ${missing.join(' · ')}.`,
          'erro',
        );
        return false;
      }
      if (state.researchPoints < bp.cost) {
        pushEvent(
          state,
          `Pontos de pesquisa insuficientes para projetar o ${bp.name}: ` +
            `${state.researchPoints.toFixed(0)} de ${bp.cost}.`,
          'erro',
        );
        return false;
      }

      state.researchPoints -= bp.cost;
      state.research = { kind: 'produto', techId: bp.blueprintId, daysDone: 0 };
      pushEvent(
        state,
        `Projeto do ${bp.name} (${bp.sku}) iniciado: ${bp.researchDays} dias de prancheta. ` +
          `${bp.pitch}`,
        'sucesso',
      );
      return true;
    }

    // ------------------------------------------------------ Capital
    case 'TAKE_LOAN':
      if (!isUnlocked(state, 'financiamento')) {
        pushEvent(
          state,
          'Nenhum banco atende esta fábrica ainda: a mesa de crédito abre com 90 dias de operação.',
          'erro',
        );
        return false;
      }
      return takeLoan(state, action.lenderId, action.principal, action.termMonths);

    case 'SETTLE_LOAN':
      return settleLoan(state, action.loanId);

    case 'ACCEPT_INVESTOR':
      if (!isUnlocked(state, 'acionistas')) {
        pushEvent(
          state,
          'Fundo de participação só olha empresa com um ano de operação. Ainda não é a hora.',
          'erro',
        );
        return false;
      }
      return acceptInvestor(state, action.investorId);

    // ------------------------------------------------------ Marketing
    case 'SET_MARKETING_BUDGET':
      state.marketingBudget = clamp(action.value, 0, 30000);
      return true;

    case 'START_CAMPAIGN': {
      const model = campaignById(action.campaignId);
      if (!model) return false;
      if (state.activeCampaigns.some((c) => c.campaignId === model.campaignId)) {
        pushEvent(state, `"${model.name}" já está no ar.`, 'erro');
        return false;
      }
      if (!afford(state, model.cost, `veicular ${model.name}`)) return false;
      post(state, 'marketing', `Campanha — ${model.name}`, -model.cost);
      state.activeCampaigns.push({ campaignId: model.campaignId, daysRemaining: model.durationDays });
      pushEvent(state, `"${model.name}" no ar por ${model.durationDays} dias.`, 'sucesso');
      return true;
    }

    // ------------------------------------------------------ Internacional
    case 'ENTER_MARKET': {
      const model = marketById(action.marketId);
      if (!model) return false;
      if (state.activeMarkets.some((m) => m.marketId === model.marketId)) return false;

      const dailyOutput =
        state.history.length > 0
          ? state.history.slice(-3).reduce((s, h) => s + h.produced, 0) / Math.min(3, state.history.length)
          : 0;

      if (state.reputation < model.requiresReputation) {
        pushEvent(
          state,
          `${model.name} exige reputação ${model.requiresReputation}; a sua é ${state.reputation.toFixed(0)}.`,
          'erro',
        );
        return false;
      }
      if (dailyOutput < model.requiresDailyOutput) {
        pushEvent(
          state,
          `${model.name} exige produção média de ${model.requiresDailyOutput} un./dia; a sua é ${dailyOutput.toFixed(0)}.`,
          'erro',
        );
        return false;
      }
      if (!afford(state, model.entryCost, `entrar no mercado ${model.name}`)) return false;

      post(state, 'investimento', `Entrada no mercado — ${model.name}`, -model.entryCost);
      state.activeMarkets.push({ marketId: model.marketId, enteredDay: dayOf(state.hour), unitsSold: 0 });
      pushEvent(state, `Operação aberta na ${model.name}.`, 'sucesso');
      return true;
    }

    // ------------------------------------------------------ Sustentabilidade
    case 'START_INITIATIVE': {
      const model = initiativeById(action.initiativeId);
      if (!model) return false;
      if (state.activeInitiatives.some((i) => i.initiativeId === model.initiativeId)) {
        pushEvent(state, `"${model.name}" já está em implantação.`, 'erro');
        return false;
      }
      if (!afford(state, model.cost, `implantar ${model.name}`)) return false;
      post(state, 'investimento', `Iniciativa — ${model.name}`, -model.cost);
      state.activeInitiatives.push({ initiativeId: model.initiativeId, progress: 0 });
      pushEvent(
        state,
        `"${model.name}" iniciada. Implantação em ${model.implementationDays} dias.`,
        'sucesso',
      );
      return true;
    }

    default:
      return false;
  }
}

export function reducer(state: GameState, action: GameAction): GameState {
  if (state.cash < BANKRUPTCY_FLOOR && action.type!=='RESET_GAME' && action.type!=='LOAD_STATE')
    return state.paused ? state : {...state,paused:true,skipUntilHour:undefined};
  if (action.type === 'TICK') return state.paused ? state : tick(state);
  if (action.type === 'RESET_GAME') return createInitialState();
  if (action.type === 'LOAD_STATE') return action.state.cash<BANKRUPTCY_FLOOR ? {...action.state,paused:true,skipUntilHour:undefined} : action.state;

  const draft: GameState = structuredClone(state);

  // Ações de mercado (MP_*, SET_AUTO_SELL) têm o próprio reducer.
  if (action.type.startsWith('MP_') || action.type === 'SET_AUTO_SELL') {
    applyMarketAction(draft, action as unknown as MarketAction);
    return draft;
  }

  const ok = apply(draft, action);
  if (ok) checkSupply(draft);
  if (ok && !draft.tutorialCompleted) advanceTutorial(draft, action.type);
  // Mesmo em falha o draft volta: `apply` registrou o evento explicando o motivo.
  return draft;
}

/** Itens que a estação Estoque oferece para pedido, na ordem do catálogo. */
export const ORDERABLE_ITEMS = ITEM_MODELS;
