// UI Manager for handling all UI updates and interactions

let uiElements = {};
let eventHandlers = {};

// Initialize UI Manager with references to DOM elements
export function initUIManager(elements) {
  uiElements = elements;
  eventHandlers = {
    openPanel: elements.openPanelHandler,
    closePanel: elements.closePanelHandler,
    closeTutorial: elements.closeTutorialHandler,
    toggleSound: elements.toggleSoundHandler,
    getPanelContent: elements.getPanelContentHandler,
    bindPanelEvents: elements.bindPanelEventsHandler
  };
  
  // Attach event listeners to station buttons
  if (elements.stationButtons) {
    elements.stationButtons.forEach(button => {
      button.addEventListener('click', () => {
        const station = button.dataset.station;
        openPanel(station);
      });
    });
  }
  
  // Attach event listener to sound toggle
  if (elements.soundToggle) {
    elements.soundToggle.addEventListener('click', toggleSound);
  }
}

// Update all UI elements based on current game state
export function updateUI() {
  if (!uiElements) return;
  
  const { state } = require('./gameState.js');
  const { config } = require('./config.js');
  
  // Update money display
  if (uiElements.money) {
    uiElements.money.textContent = state.money.toFixed(2);
  }
  
  // Update day and shift
  if (uiElements.day) {
    uiElements.day.textContent = state.day;
  }
  
  if (uiElements.shift) {
    uiElements.shift.textContent = state.shift;
  }
  
  // Update production bar
  if (uiElements.productionBar && uiElements.productionValue) {
    const maxProduction = state.numMachines * config.gameplay.baseProductionPerMachinePerHour * 1.5;
    const percentage = Math.min(100, (state.productionRate / maxProduction) * 100);
    
    uiElements.productionBar.style.width = `${percentage}%`;
    uiElements.productionValue.textContent = `${state.productionRate.toFixed(1)} u/h`;
    
    // Color based on efficiency
    if (percentage > 80) {
      uiElements.productionBar.style.backgroundColor = config.ui.barColors.production;
    } else if (percentage > 40) {
      uiElements.productionBar.style.backgroundColor = '#f39c12'; // Orange
    } else {
      uiElements.productionBar.style.backgroundColor = '#e74c3c'; // Red
    }
  }
  
  // Update stock bar
  if (uiElements.stockBar && uiElements.stockValue) {
    const percentage = Math.min(100, (state.currentStock / state.storageCapacity) * 100);
    
    uiElements.stockBar.style.width = `${percentage}%`;
    uiElements.stockValue.textContent = `${state.currentStock.toFixed(0)} / ${state.storageCapacity} u`;
    
    // Color based on fullness
    if (percentage > 90) {
      uiElements.stockBar.style.backgroundColor = '#e74c3c'; // Red (almost full)
    } else if (percentage > 70) {
      uiElements.stockBar.style.backgroundColor = '#f39c12'; // Orange
    } else {
      uiElements.stockBar.style.backgroundColor = config.ui.barColors.stock;
    }
  }
  
  // Update quality bar
  if (uiElements.qualityBar && uiElements.qualityValue) {
    const percentage = state.qualityLevel;
    
    uiElements.qualityBar.style.width = `${percentage}%`;
    uiElements.qualityValue.textContent = `${percentage.toFixed(0)}%`;
    
    // Color based on quality
    if (percentage > 80) {
      uiElements.qualityBar.style.backgroundColor = config.ui.barColors.quality;
    } else if (percentage > 50) {
      uiElements.qualityBar.style.backgroundColor = '#f39c12'; // Orange
    } else {
      uiElements.qualityBar.style.backgroundColor = '#e74c3c'; // Red
    }
  }
  
  // Update morale bar
  if (uiElements.moraleBar && uiElements.moraleValue) {
    const percentage = state.morale;
    
    uiElements.moraleBar.style.width = `${percentage}%`;
    uiElements.moraleValue.textContent = `${percentage.toFixed(0)}%`;
    
    // Color based on morale
    if (percentage > 80) {
      uiElements.moraleBar.style.backgroundColor = config.ui.barColors.morale;
    } else if (percentage > 50) {
      uiElements.moraleBar.style.backgroundColor = '#f39c12'; // Orange
    } else {
      uiElements.moraleBar.style.backgroundColor = '#e74c3c'; // Red
    }
  }
  
  // Update delivery speed value
  if (uiElements.deliverySpeedValue) {
    uiElements.deliverySpeedValue.textContent = state.deliveryPriority;
  }
  
  // Update raw material value
  if (uiElements.rawMaterialValue) {
    uiElements.rawMaterialValue.textContent = `${state.rawMaterialStock.toFixed(0)} un.`;
  }
  
  // Update employee value
  if (uiElements.employeeValue) {
    const maxEmployees = Math.floor(state.numMachines * config.gameplay.maxEmployeesPerMachine);
    uiElements.employeeValue.textContent = `${state.numEmployees} / ${maxEmployees}`;
  }
  
  // Update panel content if open
  updatePanelContent();
}

// Log an event to the event log
export function logEvent(message, type = 'info') {
  if (!uiElements.eventLog) return;
  
  const li = document.createElement('li');
  li.textContent = message;
  
  // Apply styling based on event type
  switch (type) {
    case 'error':
      li.style.backgroundColor = '#e74c3c';
      break;
    case 'warning':
      li.style.backgroundColor = '#f39c12';
      break;
    case 'success':
      li.style.backgroundColor = '#2ecc71';
      break;
    default:
      // Default styling
      break;
  }
  
  // Add to the top of the list
  if (uiElements.eventLog.firstChild) {
    uiElements.eventLog.insertBefore(li, uiElements.eventLog.firstChild);
  } else {
    uiElements.eventLog.appendChild(li);
  }
  
  // Limit the number of events shown
  while (uiElements.eventLog.children.length > 10) {
    uiElements.eventLog.removeChild(uiElements.eventLog.lastChild);
  }
}

// Open a control panel
export function openPanel(station) {
  if (!uiElements.controlPanel || !uiElements.panelTitle || !uiElements.panelContent) return;
  
  // Set panel title based on station
  const titles = {
    producao: '🏭 Controle de Produção',
    estoque: '📦 Gerenciamento de Estoque',
    rh: '👷‍♂️ Recursos Humanos',
    logistica: '🚚 Logística',
    financas: '📊 Finanças',
    vendas: '📈 Vendas'
  };
  
  uiElements.panelTitle.textContent = titles[station] || station;
  
  // Get panel content from handler
  if (eventHandlers.getPanelContent) {
    uiElements.panelContent.innerHTML = eventHandlers.getPanelContent(station);
  }
  
  // Bind events for the panel
  if (eventHandlers.bindPanelEvents) {
    eventHandlers.bindPanelEvents(station);
  }
  
  // Show the panel
  uiElements.controlPanel.style.display = 'flex';
}

// Close the control panel
export function closePanel() {
  if (!uiElements.controlPanel) return;
  uiElements.controlPanel.style.display = 'none';
}

// Update the content of the currently open panel
export function updatePanelContent() {
  if (!uiElements.controlPanel || uiElements.controlPanel.style.display === 'none') return;
  
  const panelTitle = uiElements.panelTitle.textContent;
  
  // Extract station from title
  const stationMap = {
    '🏭 Controle de Produção': 'producao',
    '📦 Gerenciamento de Estoque': 'estoque',
    '👷‍♂️ Recursos Humanos': 'rh',
    '🚚 Logística': 'logistica',
    '📊 Finanças': 'financas',
    '📈 Vendas': 'vendas'
  };
  
  const station = Object.keys(stationMap).find(key => panelTitle.includes(key));
  
  if (station && eventHandlers.getPanelContent) {
    uiElements.panelContent.innerHTML = eventHandlers.getPanelContent(stationMap[station]);
    
    if (eventHandlers.bindPanelEvents) {
      eventHandlers.bindPanelEvents(stationMap[station]);
    }
  }
}

// Show the tutorial overlay
export function showTutorial() {
  if (!uiElements.tutorialOverlay) return;
  uiElements.tutorialOverlay.style.display = 'flex';
}

// Close the tutorial overlay
export function closeTutorial() {
  if (!uiElements.tutorialOverlay) return;
  uiElements.tutorialOverlay.style.display = 'none';
  
  const { state } = require('./gameState.js');
  state.tutorialCompleted = true;
}