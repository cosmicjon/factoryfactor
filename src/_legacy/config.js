// Game configuration

export const config = {
  // Base costs
  costs: {
    // Raw materials
    rawMaterialPurchaseBatchSize: 100,
    rawMaterialPurchaseCost: (state) => 200 + (state.day * 2), // Increases slightly over time
    
    // Machines
    machinePurchaseCost: 5000,
    machineSpeedCostMultiplier: 20, // Extra cost per machine when running above 100% speed
    maintenanceActionCost: () => 500,
    maintenancePerTick: 10, // Base maintenance cost per hour
    
    // Storage
    storageExpansionCost: (currentCapacity) => 1000 + (currentCapacity * 0.5),
    
    // HR
    hireEmployeeCost: 1000,
    trainingActionCost: 800,
    nightShiftWageMultiplier: 1.5,
    
    // Logistics
    truckPurchaseCost: 3000,
    fleetMaintenanceCost: 200, // Per truck for maintenance action
    
    // Sales
    findContractCost: 500,
  },
  
  // Gameplay parameters
  gameplay: {
    // Production
    baseProductionPerMachinePerHour: 10,
    rawMaterialsPerUnitProduced: 2,
    qualityDegradationPerHour: 0.2,
    qualityPenaltyPerExcessSpeed: 5,
    nightShiftProductionMultiplier: 0.8,
    
    // Storage
    stockSpoilageRatePerHour: 0.001, // 0.1% chance per unit per hour
    
    // HR
    maxEmployeesPerMachine: 1.5,
    
    // Logistics
    deliveryCapacityPerTruck: 20, // Units per hour
    
    // Sales
    basePricePerUnit: 10,
  },
  
  // UI parameters
  ui: {
    barColors: {
      production: '#3498db',
      stock: '#f1c40f',
      quality: '#2ecc71',
      morale: '#9b59b6'
    }
  },
  
  // Limits
  minWage: 8.0,
  maxWage: 25.0,
  maxBenefits: 10.0,
  
  // Storage expansion
  storageExpansionAmount: 200,
  
  // Research & Development
  technologies: [
    {
      id: 'automation',
      name: 'Automação Avançada',
      description: 'Aumenta a eficiência da produção em 15% e reduz a necessidade de mão de obra.',
      cost: 200,
      level: 1,
      researchTime: 10, // days
      productionBonus: 0.15,
      employeeEfficiencyBonus: 0.1
    },
    {
      id: 'quality_control',
      name: 'Controle de Qualidade Aprimorado',
      description: 'Aumenta a qualidade média dos produtos em 10% e reduz o desperdício.',
      cost: 150,
      level: 1,
      researchTime: 8, // days
      qualityBonus: 0.1,
      wastageReduction: 0.08
    },
    {
      id: 'new_materials',
      name: 'Novos Materiais',
      description: 'Desbloqueia materiais alternativos que reduzem o custo de produção em 8%.',
      cost: 180,
      level: 1,
      researchTime: 9, // days
      materialCostReduction: 0.08
    },
    {
      id: 'energy_efficiency',
      name: 'Eficiência Energética',
      description: 'Reduz o consumo de energia em 20% e os custos operacionais.',
      cost: 220,
      level: 1,
      researchTime: 12, // days
      operationalCostReduction: 0.2,
      sustainabilityBonus: 10
    }
  ],
  
  // Marketing & Advertising
  marketingCampaigns: [
    {
      id: 'online',
      name: 'Campanha Online',
      description: 'Anúncios em redes sociais e sites. Alcance amplo com custo moderado.',
      type: 'Digital',
      cost: 2000,
      impact: 15, // % increase in sales
      duration: 7 // days
    },
    {
      id: 'traditional',
      name: 'Mídia Tradicional',
      description: 'Anúncios em TV e rádio. Alto impacto, mas custo elevado.',
      type: 'TV/Rádio',
      cost: 5000,
      impact: 25, // % increase in sales
      duration: 10 // days
    },
    {
      id: 'direct',
      name: 'Marketing Direto',
      description: 'Email marketing e mala direta. Baixo custo, mas alcance limitado.',
      type: 'Focado',
      cost: 1000,
      impact: 10, // % increase in sales
      duration: 5 // days
    },
    {
      id: 'seasonal',
      name: 'Promoção Sazonal',
      description: 'Campanha promocional temporária. Bom impulso de curto prazo.',
      type: 'Promocional',
      cost: 3000,
      impact: 20, // % increase in sales
      duration: 14 // days
    }
  ],
  
  // International Markets
  internationalMarkets: [
    {
      id: 'argentina',
      name: 'Argentina',
      description: 'Mercado próximo com baixos custos de entrada, mas economia instável.',
      entryCost: 50000,
      operationCost: 500, // per day
      potential: 'Médio',
      risk: 'Moderado',
      sales: 0,
      margin: 18,
      growth: 3
    },
    {
      id: 'usa',
      name: 'Estados Unidos',
      description: 'Mercado grande e estável, mas com alta competição e regulamentações.',
      entryCost: 200000,
      operationCost: 2000, // per day
      potential: 'Alto',
      risk: 'Alto',
      sales: 0,
      margin: 25,
      growth: 7
    },
    {
      id: 'china',
      name: 'China',
      description: 'Mercado enorme com custos de produção baixos, mas barreiras culturais e políticas.',
      entryCost: 150000,
      operationCost: 1500, // per day
      potential: 'Muito Alto',
      risk: 'Alto',
      sales: 0,
      margin: 30,
      growth: 10
    }
  ],
  
  // Sustainability Initiatives
  sustainabilityInitiatives: [
    {
      id: 'solar',
      name: 'Energia Renovável',
      description: 'Instalar painéis solares para reduzir a dependência de energia não renovável.',
      type: 'Ambiental',
      cost: 80000,
      implementationTime: 30, // days
      hourlyCost: 10,
      monthlySavings: 2000,
      sustainabilityContribution: 20,
      reputationBonus: 15
    },
    {
      id: 'recycling',
      name: 'Programa de Reciclagem',
      description: 'Implementar sistema de reciclagem de resíduos da produção.',
      type: 'Ambiental',
      cost: 25000,
      implementationTime: 15, // days
      hourlyCost: 5,
      monthlySavings: 500,
      sustainabilityContribution: 15,
      reputationBonus: 10
    },
    {
      id: 'community',
      name: 'Projeto Comunitário',
      description: 'Financiar projetos sociais na comunidade local.',
      type: 'Social',
      cost: 15000,
      implementationTime: 10, // days
      hourlyCost: 8,
      monthlySavings: 0,
      sustainabilityContribution: 10,
      reputationBonus: 12,
      moraleBonus: 15
    },
    {
      id: 'certification',
      name: 'Certificação Verde',
      description: 'Obter certificação de sustentabilidade reconhecida internacionalmente.',
      type: 'Certificação',
      cost: 50000,
      implementationTime: 45, // days
      hourlyCost: 0,
      monthlySavings: 0,
      sustainabilityContribution: 25,
      reputationBonus: 20,
      priceBonus: 0.05 // 5% increase in product price
    }
  ]
};