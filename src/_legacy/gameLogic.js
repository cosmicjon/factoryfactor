import { state } from './gameState.js';
import { config } from './config.js';
import { updateUI, logEvent } from './uiManager.js';
import { saveGame } from './storageManager.js';
import { playSound } from './audioManager.js';

// Game loop variables
let gameLoopInterval = null;
const TICK_INTERVAL = 1000; // 1 second per tick
let tickCounter = 0;

// Start the game loop
export function startGameLoop() {
  if (gameLoopInterval) return;
  
  gameLoopInterval = setInterval(() => {
    if (state.paused) return;
    
    tickCounter++;
    
    // Every 5 seconds = 1 game hour
    if (tickCounter % 5 === 0) {
      processHourlyTick();
    }
    
    // Every 60 seconds = 1 game day
    if (tickCounter % 60 === 0) {
      processDailyTick();
    }
    
    // Save game every 5 minutes
    if (tickCounter % 300 === 0) {
      saveGame();
    }
    
    // Update UI on every tick
    updateUI();
    
  }, TICK_INTERVAL / state.gameSpeed);
  
  logEvent("Simulação iniciada.");
}

// Stop the game loop
export function stopGameLoop() {
  if (gameLoopInterval) {
    clearInterval(gameLoopInterval);
    gameLoopInterval = null;
  }
}

// Process hourly game logic
function processHourlyTick() {
  // Update shift (day/night)
  updateShift();
  
  // Process production
  processProduction();
  
  // Process sales
  processSales();
  
  // Process costs
  processCosts();
  
  // Process research points
  processResearch();
  
  // Process random events (small chance per hour)
  if (Math.random() < 0.1) {
    processRandomEvent();
  }
}

// Process daily game logic
function processDailyTick() {
  state.day++;
  logEvent(`Dia ${state.day} começou.`);
  
  // Process marketing campaigns
  processMarketingCampaigns();
  
  // Process international markets
  processInternationalMarkets();
  
  // Process sustainability initiatives
  processSustainabilityInitiatives();
}

// Update shift (day/night)
function updateShift() {
  // 12 game hours per real day
  const gameHour = (tickCounter / 5) % 24;
  
  if (gameHour >= 6 && gameHour < 18) {
    if (state.shift !== 'Dia') {
      state.shift = 'Dia';
      logEvent("Turno do dia começou.");
    }
  } else {
    if (state.shift !== 'Noite') {
      state.shift = 'Noite';
      logEvent("Turno da noite começou.");
    }
  }
}

// Process production logic
function processProduction() {
  // Calculate base production rate
  let baseProduction = state.numMachines * config.gameplay.baseProductionPerMachinePerHour;
  
  // Apply machine speed multiplier
  baseProduction *= state.machineSpeedMultiplier;
  
  // Apply employee efficiency
  const optimalEmployees = state.numMachines;
  const employeeEfficiency = Math.min(state.numEmployees / optimalEmployees, 1.5);
  baseProduction *= employeeEfficiency;
  
  // Apply morale bonus
  baseProduction *= (0.5 + (state.morale / 200));
  
  // Apply night shift penalty if applicable
  if (state.shift === 'Noite') {
    baseProduction *= config.gameplay.nightShiftProductionMultiplier;
  }
  
  // Apply technology bonuses
  state.activeTechnologies.forEach(tech => {
    if (tech.productionBonus) {
      baseProduction *= (1 + tech.productionBonus);
    }
  });
  
  // Check if we have enough raw materials
  const requiredMaterials = baseProduction * config.gameplay.rawMaterialsPerUnitProduced;
  
  if (state.rawMaterialStock < requiredMaterials) {
    // Not enough materials, reduce production
    const reductionFactor = state.rawMaterialStock / requiredMaterials;
    baseProduction *= reductionFactor;
    
    if (state.rawMaterialStock <= 0) {
      logEvent("Produção parada: sem matéria-prima!", "error");
      playSound('error');
      baseProduction = 0;
    } else if (reductionFactor < 0.5) {
      logEvent("Matéria-prima baixa! Produção reduzida.", "warning");
    }
  }
  
  // Consume raw materials
  const materialsUsed = baseProduction * config.gameplay.rawMaterialsPerUnitProduced;
  state.rawMaterialStock = Math.max(0, state.rawMaterialStock - materialsUsed);
  
  // Calculate actual production (limited by storage capacity)
  const availableStorage = state.storageCapacity - state.currentStock;
  const actualProduction = Math.min(baseProduction, availableStorage);
  
  if (actualProduction < baseProduction && actualProduction > 0) {
    logEvent("Estoque quase cheio! Produção reduzida.", "warning");
  } else if (actualProduction === 0 && baseProduction > 0) {
    logEvent("Produção parada: estoque cheio!", "error");
    playSound('error');
  }
  
  // Update stock
  state.currentStock += actualProduction;
  
  // Update production rate for UI
  state.productionRate = baseProduction;
  
  // Calculate quality degradation from high speed
  if (state.machineSpeedMultiplier > 1.0) {
    const qualityPenalty = (state.machineSpeedMultiplier - 1.0) * config.gameplay.qualityPenaltyPerExcessSpeed;
    state.machineQuality = Math.max(50, state.machineQuality - qualityPenalty);
  }
  
  // Natural quality degradation over time
  state.machineQuality = Math.max(50, state.machineQuality - config.gameplay.qualityDegradationPerHour);
  
  // Update quality level for UI
  state.qualityLevel = state.machineQuality;
}

// Process sales logic
function processSales() {
  if (state.currentStock <= 0) return;
  
  // Base sales rate depends on fleet size
  let salesRate = state.fleetSize * config.gameplay.deliveryCapacityPerTruck;
  
  // Apply delivery priority multiplier
  switch (state.deliveryPriority) {
    case 'Baixa':
      salesRate *= 0.7;
      break;
    case 'Alta':
      salesRate *= 1.3;
      break;
    default: // Média
      break;
  }
  
  // Apply marketing impact
  salesRate *= (1 + (state.marketingImpact / 100));
  
  // Apply international markets boost
  const internationalBoost = state.internationalMarkets
    .filter(market => market.active)
    .reduce((total, market) => total + (market.growth / 100), 0);
  
  salesRate *= (1 + internationalBoost);
  
  // Apply reputation boost from sustainability
  const reputationBoost = state.companyReputation > 50 ? 
    (state.companyReputation - 50) / 500 : 0;
  
  salesRate *= (1 + reputationBoost);
  
  // Limit sales by available stock
  const actualSales = Math.min(salesRate, state.currentStock);
  
  // Calculate revenue based on quality
  const basePrice = config.gameplay.basePricePerUnit;
  const qualityMultiplier = 0.5 + (state.qualityLevel / 100);
  const pricePerUnit = basePrice * qualityMultiplier;
  
  const revenue = actualSales * pricePerUnit;
  
  // Update money and stock
  state.money += revenue;
  state.currentStock -= actualSales;
  
  // Log significant sales
  if (actualSales > 10) {
    logEvent(`Vendido ${actualSales.toFixed(0)} unidades por R$${revenue.toFixed(2)}.`);
  }
}

// Process costs logic
function processCosts() {
  let totalCosts = 0;
  
  // Machine operation costs
  const machineOperationCost = state.productionRate * state.costs.machineOperationPerUnit;
  totalCosts += machineOperationCost;
  
  // Extra cost for high speed
  if (state.machineSpeedMultiplier > 1.0) {
    const extraSpeedCost = (state.machineSpeedMultiplier - 1.0) * 
      state.costs.machineSpeedCostMultiplier * state.numMachines;
    totalCosts += extraSpeedCost;
  }
  
  // Employee wages
  let wageMultiplier = 1.0;
  if (state.shift === 'Noite') {
    wageMultiplier = config.costs.nightShiftWageMultiplier;
  }
  
  const wageCost = state.numEmployees * state.costs.employeeWagesPerHour * wageMultiplier;
  totalCosts += wageCost;
  
  // Employee benefits
  const benefitsCost = state.numEmployees * state.costs.employeeBenefitCostPerHour;
  totalCosts += benefitsCost;
  
  // Storage costs
  const storageCost = state.currentStock * state.costs.storageCostPerUnitPerHour;
  totalCosts += storageCost;
  
  // Fleet maintenance
  const fleetCost = state.fleetSize * state.costs.fleetMaintenancePerHour;
  totalCosts += fleetCost;
  
  // Base maintenance cost
  totalCosts += config.costs.maintenancePerTick;
  
  // Marketing costs (per hour)
  if (state.marketingBudget > 0) {
    totalCosts += state.marketingBudget / 24; // Daily budget divided by hours
  }
  
  // International markets costs
  const internationalCosts = state.internationalMarkets
    .filter(market => market.active && market.id !== 'brazil')
    .reduce((total, market) => total + (market.operationCost || 100), 0);
  
  totalCosts += internationalCosts;
  
  // Sustainability initiatives costs
  const sustainabilityCosts = state.activeInitiatives
    .reduce((total, initiative) => total + (initiative.hourlyCost || 0), 0);
  
  totalCosts += sustainabilityCosts;
  
  // Deduct costs from money
  state.money -= totalCosts;
  
  // Check for bankruptcy
  if (state.money < -5000) {
    window.game.gameOver("Falência! Você ficou sem dinheiro.");
  }
}

// Process research points
function processResearch() {
  // Generate research points based on laboratories and technologies
  let researchGeneration = state.researchRate * state.laboratories;
  
  // Apply technology bonuses
  state.activeTechnologies.forEach(tech => {
    if (tech.researchBonus) {
      researchGeneration *= (1 + tech.researchBonus);
    }
  });
  
  state.researchPoints += researchGeneration;
  
  // Process ongoing research projects
  state.technologies.forEach(tech => {
    if (tech.researching) {
      tech.progress += 1;
      if (tech.progress >= tech.researchTime) {
        tech.researching = false;
        tech.unlocked = true;
        state.activeTechnologies.push(tech);
        logEvent(`Tecnologia "${tech.name}" foi pesquisada com sucesso!`, "success");
        playSound('success');
      }
    }
  });
}

// Process marketing campaigns
function processMarketingCampaigns() {
  // Update active campaigns
  state.activeCampaigns.forEach(campaign => {
    campaign.daysRemaining--;
    if (campaign.daysRemaining <= 0) {
      logEvent(`Campanha "${campaign.name}" terminou.`);
      // Remove campaign effect
      state.marketingImpact -= campaign.impact;
    }
  });
  
  // Remove expired campaigns
  state.activeCampaigns = state.activeCampaigns.filter(c => c.daysRemaining > 0);
}

// Process international markets
function processInternationalMarkets() {
  // Update market conditions for active markets
  state.internationalMarkets.forEach(market => {
    if (market.active) {
      // Random market fluctuations
      const fluctuation = (Math.random() * 4) - 2; // -2% to +2%
      market.growth += fluctuation;
      
      // Limit growth range
      market.growth = Math.max(-10, Math.min(20, market.growth));
      
      // Adjust margins based on growth
      if (market.growth > 5) {
        market.margin += 0.2;
      } else if (market.growth < -5) {
        market.margin -= 0.3;
      }
      
      // Limit margin range
      market.margin = Math.max(5, Math.min(40, market.margin));
    }
  });
}

// Process sustainability initiatives
function processSustainabilityInitiatives() {
  // Update active initiatives
  state.activeInitiatives.forEach(initiative => {
    if (initiative.progress < 100) {
      initiative.progress += initiative.progressRate;
      
      // Cap progress at 100%
      if (initiative.progress > 100) {
        initiative.progress = 100;
        logEvent(`Iniciativa "${initiative.name}" foi totalmente implementada!`, "success");
        playSound('success');
      }
    }
  });
  
  // Apply sustainability effects
  calculateSustainabilityIndex();
}

// Calculate sustainability index based on active initiatives
function calculateSustainabilityIndex() {
  let totalIndex = 0;
  
  state.activeInitiatives.forEach(initiative => {
    const contributionAmount = (initiative.sustainabilityContribution || 0) * (initiative.progress / 100);
    totalIndex += contributionAmount;
  });
  
  // Base value plus initiatives
  state.sustainabilityIndex = Math.min(100, 30 + totalIndex);
  
  // Calculate reputation impact
  state.companyReputation = 50 + (state.sustainabilityIndex / 2);
}

// Process random events
function processRandomEvent() {
  const events = [
    {
      name: "Problema de Manutenção",
      probability: 0.3,
      condition: () => state.machineQuality < 70,
      effect: () => {
        const qualityDrop = Math.floor(Math.random() * 10) + 5;
        state.machineQuality = Math.max(30, state.machineQuality - qualityDrop);
        logEvent(`Problema de manutenção! Qualidade das máquinas caiu ${qualityDrop}%.`, "error");
        playSound('error');
      }
    },
    {
      name: "Greve de Funcionários",
      probability: 0.2,
      condition: () => state.morale < 50,
      effect: () => {
        state.morale -= 10;
        state.productionRate *= 0.5;
        logEvent("Funcionários insatisfeitos iniciaram uma greve! Produção reduzida.", "error");
        playSound('error');
      }
    },
    {
      name: "Aumento de Demanda",
      probability: 0.25,
      condition: () => true,
      effect: () => {
        const salesBoost = 1.5;
        logEvent("Aumento temporário na demanda! Vendas aceleradas.", "success");
        playSound('success');
        
        // Temporary boost for 2 hours
        setTimeout(() => {
          logEvent("Demanda voltou ao normal.");
        }, 10000); // 10 seconds real time = 2 game hours
      }
    },
    {
      name: "Desconto em Matéria-Prima",
      probability: 0.2,
      condition: () => state.rawMaterialStock < 100,
      effect: () => {
        const discount = 0.3;
        logEvent(`Fornecedor oferecendo desconto de ${(discount*100).toFixed(0)}% em matéria-prima!`, "success");
        playSound('success');
        
        // Temporary discount for 3 hours
        setTimeout(() => {
          logEvent("Oferta de desconto em matéria-prima expirou.");
        }, 15000); // 15 seconds real time = 3 game hours
      }
    }
  ];
  
  // Filter events by condition
  const possibleEvents = events.filter(event => event.condition());
  
  // Select random event weighted by probability
  const totalProbability = possibleEvents.reduce((sum, event) => sum + event.probability, 0);
  let randomValue = Math.random() * totalProbability;
  
  for (const event of possibleEvents) {
    randomValue -= event.probability;
    if (randomValue <= 0) {
      event.effect();
      break;
    }
  }
}

// Get financial estimates for the finance panel
export function getFinancialEstimates() {
  // Estimate production
  let estProduction = state.numMachines * config.gameplay.baseProductionPerMachinePerHour;
  estProduction *= state.machineSpeedMultiplier;
  
  const optimalEmployees = state.numMachines;
  const employeeEfficiency = Math.min(state.numEmployees / optimalEmployees, 1.5);
  estProduction *= employeeEfficiency;
  
  estProduction *= (0.5 + (state.morale / 200));
  
  // Estimate sales (limited by production and delivery capacity)
  let estSales = Math.min(
    estProduction,
    state.fleetSize * config.gameplay.deliveryCapacityPerTruck
  );
  
  // Apply marketing impact
  estSales *= (1 + (state.marketingImpact / 100));
  
  // Estimate price based on quality
  const basePrice = config.gameplay.basePricePerUnit;
  const qualityMultiplier = 0.5 + (state.qualityLevel / 100);
  const estPrice = basePrice * qualityMultiplier;
  
  // Estimate revenue
  const estRevenue = estSales * estPrice;
  
  // Estimate costs
  let estCosts = 0;
  
  // Machine operation costs
  estCosts += estProduction * state.costs.machineOperationPerUnit;
  
  // Extra cost for high speed
  if (state.machineSpeedMultiplier > 1.0) {
    estCosts += (state.machineSpeedMultiplier - 1.0) * 
      state.costs.machineSpeedCostMultiplier * state.numMachines;
  }
  
  // Employee wages (average of day/night)
  const avgWageMultiplier = (1 + config.costs.nightShiftWageMultiplier) / 2;
  estCosts += state.numEmployees * state.costs.employeeWagesPerHour * avgWageMultiplier;
  
  // Employee benefits
  estCosts += state.numEmployees * state.costs.employeeBenefitCostPerHour;
  
  // Storage costs (estimate based on half capacity)
  estCosts += (state.currentStock + estProduction/2) * state.costs.storageCostPerUnitPerHour;
  
  // Fleet maintenance
  estCosts += state.fleetSize * state.costs.fleetMaintenancePerHour;
  
  // Base maintenance
  estCosts += config.costs.maintenancePerTick;
  
  // Marketing costs
  if (state.marketingBudget > 0) {
    estCosts += state.marketingBudget / 24;
  }
  
  // Estimate profit
  const estProfit = estRevenue - estCosts;
  
  return {
    estimatedProduction: estProduction,
    estimatedSales: estSales,
    estimatedPrice: estPrice,
    estimatedRevenue: estRevenue,
    estimatedCosts: estCosts,
    estimatedProfit: estProfit
  };
}

// Action: Buy raw materials
export function buyRawMaterials() {
  const cost = config.costs.rawMaterialPurchaseCost(state);
  const amount = config.costs.rawMaterialPurchaseBatchSize;
  
  if (state.money >= cost) {
    state.money -= cost;
    state.rawMaterialStock += amount;
    logEvent(`Comprado ${amount} unidades de matéria-prima por R$${cost.toFixed(2)}.`, "success");
    playSound('success');
    updateUI();
  } else {
    logEvent("Dinheiro insuficiente para comprar matéria-prima.", "error");
    playSound('error');
  }
}

// Action: Perform maintenance
export function performMaintenance() {
  const cost = config.costs.maintenanceActionCost();
  
  if (state.money >= cost) {
    state.money -= cost;
    const qualityIncrease = Math.min(100 - state.machineQuality, 15);
    state.machineQuality += qualityIncrease;
    logEvent(`Manutenção realizada. Qualidade das máquinas aumentou ${qualityIncrease.toFixed(0)}%.`, "success");
    playSound('success');
    updateUI();
  } else {
    logEvent("Dinheiro insuficiente para realizar manutenção.", "error");
    playSound('error');
  }
}

// Action: Buy new machine
export function buyMachine() {
  const cost = config.costs.machinePurchaseCost;
  
  if (state.money >= cost) {
    state.money -= cost;
    state.numMachines += 1;
    logEvent(`Nova máquina adquirida! Total: ${state.numMachines} máquinas.`, "success");
    playSound('success');
    updateUI();
  } else {
    logEvent("Dinheiro insuficiente para comprar nova máquina.", "error");
    playSound('error');
  }
}

// Action: Expand storage
export function expandStorage() {
  const cost = config.costs.storageExpansionCost(state.storageCapacity);
  
  if (state.money >= cost) {
    state.money -= cost;
    state.storageCapacity += config.storageExpansionAmount;
    logEvent(`Armazém expandido! Nova capacidade: ${state.storageCapacity} unidades.`, "success");
    playSound('success');
    updateUI();
  } else {
    logEvent("Dinheiro insuficiente para expandir armazém.", "error");
    playSound('error');
  }
}

// Action: Conduct training
export function conductTraining() {
  const cost = config.costs.trainingActionCost;
  
  if (state.money >= cost) {
    state.money -= cost;
    const moraleIncrease = Math.min(100 - state.morale, 15);
    state.morale += moraleIncrease;
    logEvent(`Treinamento realizado. Moral da equipe aumentou ${moraleIncrease.toFixed(0)}%.`, "success");
    playSound('success');
    updateUI();
  } else {
    logEvent("Dinheiro insuficiente para realizar treinamento.", "error");
    playSound('error');
  }
}

// Action: Hire employee
export function hireEmployee() {
  const cost = config.costs.hireEmployeeCost;
  const maxEmployees = Math.floor(state.numMachines * config.gameplay.maxEmployeesPerMachine);
  
  if (state.numEmployees >= maxEmployees) {
    logEvent("Não é possível contratar mais funcionários com as máquinas atuais.", "error");
    playSound('error');
    return;
  }
  
  if (state.money >= cost) {
    state.money -= cost;
    state.numEmployees += 1;
    logEvent(`Novo funcionário contratado! Total: ${state.numEmployees} funcionários.`, "success");
    playSound('success');
    updateUI();
  } else {
    logEvent("Dinheiro insuficiente para contratar funcionário.", "error");
    playSound('error');
  }
}

// Action: Adjust benefits
export function adjustBenefits(newBenefitCost) {
  const oldBenefits = state.costs.employeeBenefitCostPerHour;
  state.costs.employeeBenefitCostPerHour = newBenefitCost;
  
  // Adjust morale based on benefit change
  if (newBenefitCost > oldBenefits) {
    const moraleIncrease = Math.min(100 - state.morale, (newBenefitCost - oldBenefits) * 5);
    state.morale += moraleIncrease;
    logEvent(`Benefícios aumentados. Moral da equipe melhorou.`);
  } else if (newBenefitCost < oldBenefits) {
    const moraleDecrease = Math.min(state.morale, (oldBenefits - newBenefitCost) * 5);
    state.morale -= moraleDecrease;
    logEvent(`Benefícios reduzidos. Moral da equipe diminuiu.`);
  }
  
  updateUI();
}

// Action: Buy truck
export function buyTruck() {
  const cost = config.costs.truckPurchaseCost;
  
  if (state.money >= cost) {
    state.money -= cost;
    state.fleetSize += 1;
    logEvent(`Novo caminhão adquirido! Frota total: ${state.fleetSize} caminhões.`, "success");
    playSound('success');
    updateUI();
  } else {
    logEvent("Dinheiro insuficiente para comprar caminhão.", "error");
    playSound('error');
  }
}

// Action: Perform fleet maintenance
export function performFleetMaintenance() {
  const cost = config.costs.fleetMaintenanceCost * state.fleetSize;
  
  if (state.money >= cost) {
    state.money -= cost;
    logEvent(`Manutenção da frota realizada por R$${cost.toFixed(2)}.`, "success");
    playSound('success');
    updateUI();
  } else {
    logEvent("Dinheiro insuficiente para manutenção da frota.", "error");
    playSound('error');
  }
}

// Action: Find new contract
export function findNewContract() {
  const cost = config.costs.findContractCost;
  
  if (state.money >= cost) {
    state.money -= cost;
    
    // Random contract value
    const contractValue = Math.floor(Math.random() * 5000) + 5000;
    state.money += contractValue;
    
    logEvent(`Novo contrato fechado! Recebido adiantamento de R$${contractValue.toFixed(2)}.`, "success");
    playSound('success');
    updateUI();
  } else {
    logEvent("Dinheiro insuficiente para buscar novos contratos.", "error");
    playSound('error');
  }
}

// Action: Research technology
export function researchTechnology(techId) {
  const tech = state.technologies.find(t => t.id === techId);
  
  if (!tech) {
    logEvent("Tecnologia não encontrada.", "error");
    return;
  }
  
  if (tech.unlocked) {
    logEvent("Esta tecnologia já foi pesquisada.", "error");
    return;
  }
  
  if (tech.researching) {
    logEvent("Esta tecnologia já está sendo pesquisada.", "error");
    return;
  }
  
  if (state.researchPoints < tech.cost) {
    logEvent("Pontos de pesquisa insuficientes.", "error");
    return;
  }
  
  state.researchPoints -= tech.cost;
  tech.researching = true;
  tech.progress = 0;
  
  logEvent(`Iniciada pesquisa de "${tech.name}".`, "success");
  playSound('success');
  updateUI();
}

// Action: Start marketing campaign
export function startMarketingCampaign(campaignId) {
  const campaign = config.marketingCampaigns.find(c => c.id === campaignId);
  
  if (!campaign) {
    logEvent("Campanha não encontrada.", "error");
    return;
  }
  
  if (state.money < campaign.cost) {
    logEvent("Dinheiro insuficiente para iniciar campanha.", "error");
    return;
  }
  
  state.money -= campaign.cost;
  
  const newCampaign = {
    ...campaign,
    daysRemaining: campaign.duration
  };
  
  state.activeCampaigns.push(newCampaign);
  state.marketingImpact += campaign.impact;
  
  logEvent(`Campanha "${campaign.name}" iniciada!`, "success");
  playSound('success');
  updateUI();
}

// Action: Expand to international market
export function expandToMarket(marketId) {
  const market = config.internationalMarkets.find(m => m.id === marketId);
  
  if (!market) {
    logEvent("Mercado não encontrado.", "error");
    return;
  }
  
  const existingMarket = state.internationalMarkets.find(m => m.id === marketId);
  
  if (existingMarket && existingMarket.active) {
    logEvent("Sua empresa já está presente neste mercado.", "error");
    return;
  }
  
  if (state.money < market.entryCost) {
    logEvent("Dinheiro insuficiente para expandir para este mercado.", "error");
    return;
  }
  
  state.money -= market.entryCost;
  
  if (existingMarket) {
    existingMarket.active = true;
  } else {
    state.internationalMarkets.push({
      ...market,
      active: true
    });
  }
  
  logEvent(`Expansão para ${market.name} concluída com sucesso!`, "success");
  playSound('success');
  updateUI();
}

// Action: Implement sustainability initiative
export function implementInitiative(initiativeId) {
  const initiative = config.sustainabilityInitiatives.find(i => i.id === initiativeId);
  
  if (!initiative) {
    logEvent("Iniciativa não encontrada.", "error");
    return;
  }
  
  const existingInitiative = state.activeInitiatives.find(i => i.id === initiativeId);
  
  if (existingInitiative) {
    logEvent("Esta iniciativa já está em implementação.", "error");
    return;
  }
  
  if (state.money < initiative.cost) {
    logEvent("Dinheiro insuficiente para implementar esta iniciativa.", "error");
    return;
  }
  
  state.money -= initiative.cost;
  
  state.activeInitiatives.push({
    ...initiative,
    progress: 0,
    progressRate: 100 / initiative.implementationTime // % per day
  });
  
  logEvent(`Iniciativa "${initiative.name}" começou a ser implementada!`, "success");
  playSound('success');
  updateUI();
}

// Export all functions
export {
  researchTechnology,
  startMarketingCampaign,
  expandToMarket,
  implementInitiative
};