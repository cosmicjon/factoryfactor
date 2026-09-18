// Storage Manager for saving and loading game state

import { state, resetState } from './gameState.js';
import { logEvent } from './uiManager.js';

const SAVE_KEY = 'factoryFactor_saveData';

// Save the current game state to localStorage
export function saveGame() {
  try {
    const saveData = JSON.stringify(state);
    localStorage.setItem(SAVE_KEY, saveData);
    console.log("Game saved successfully.");
    return true;
  } catch (error) {
    console.error("Error saving game:", error);
    return false;
  }
}

// Load game state from localStorage
export function loadGame() {
  try {
    const saveData = localStorage.getItem(SAVE_KEY);
    
    if (saveData) {
      const loadedState = JSON.parse(saveData);
      
      // Copy all properties from loaded state to current state
      Object.keys(loadedState).forEach(key => {
        state[key] = loadedState[key];
      });
      
      logEvent("Jogo carregado com sucesso.");
      console.log("Game loaded successfully.");
      return true;
    } else {
      logEvent("Novo jogo iniciado.");
      console.log("No saved game found, starting new game.");
      return false;
    }
  } catch (error) {
    console.error("Error loading game:", error);
    resetState();
    return false;
  }
}

// Clear saved game data
export function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
    resetState();
    logEvent("Dados de jogo apagados. Novo jogo iniciado.");
    console.log("Save data cleared.");
    return true;
  } catch (error) {
    console.error("Error clearing save data:", error);
    return false;
  }
}