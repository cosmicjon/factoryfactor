// Game state management

// Initial game state
const initialState = {
  // Basic resources
  money: 10000,
  day: 1,
  shift: 'Dia',
  
  // Production
  numMachines: 2,
  machineSpeedMultiplier: 1.0,
  machineQuality: 90,
  rawMaterialStock: 100,
  
  // Storage
  currentStock: 0,
  storageCapacity: 500,
  
  // HR
  numEmployees: 2,
  morale: 70,
  
  // Logistics
  fleetSize: 1,
  deliveryPriority: 'Média',
  
  // Costs
  costs: {
    rawMaterialCostPerUnit: 2.0,
    machineOperationPerUnit: 1.5,
    employeeWagesPerHour: 12.0,
    employeeBenefitCostPerHour: 2.0,
    storageCostPerUnitPerHour: 0.05,
    fleetMaintenancePerHour: 10.0,
  },
  
  // Game mechanics
  productionRate: 0,
  qualityLevel: 90,
  tutorialCompleted: false,
  gameSpeed: 1,
  paused: false,
  
  // New features
  researchPoints: 0,
  researchRate: 5,
  laboratories: 1,
  technologies: [],
  activeTechnologies: [],
  
  marketingBudget: 0,
  activeCampaigns: [],
  marketingImpact: 0,
  
  internationalMarkets: [
    { id: 'brazil', name: 'Brasil', active: true, sales: 45000, margin: 22, growth: 5 }
  ],
  
  sustainabilityIndex: 42,
  companyReputation: 65,
  activeInitiatives: []
};

// Create a copy of the initial state that we can modify
let state = { ...initialState };

// Reset the game state to initial values
function resetState() {
  state = { ...initialState };
  return state;
}

// Export the state and reset function
export { state, resetState };