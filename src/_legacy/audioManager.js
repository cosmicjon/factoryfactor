// Audio Manager for handling game sounds

let audioElements = {};
let soundEnabled = true;

// Initialize audio manager with references to audio elements
export function initAudioManager(elements) {
  audioElements = elements;
  
  // Set initial volume levels
  if (audioElements.backgroundMusic) {
    audioElements.backgroundMusic.volume = 0.3;
  }
  
  if (audioElements.clickSound) {
    audioElements.clickSound.volume = 0.5;
  }
  
  if (audioElements.eventSound) {
    audioElements.eventSound.volume = 0.5;
  }
  
  if (audioElements.errorSound) {
    audioElements.errorSound.volume = 0.5;
  }
  
  if (audioElements.successSound) {
    audioElements.successSound.volume = 0.5;
  }
  
  // Try to play background music (will be blocked until user interacts with page)
  document.addEventListener('click', () => {
    if (soundEnabled && audioElements.backgroundMusic && audioElements.backgroundMusic.paused) {
      audioElements.backgroundMusic.play().catch(e => console.log("Audio playback prevented:", e));
    }
  }, { once: true });
}

// Play a sound by type
export function playSound(type) {
  if (!soundEnabled) return;
  
  let sound;
  
  switch (type) {
    case 'click':
      sound = audioElements.clickSound;
      break;
    case 'event':
      sound = audioElements.eventSound;
      break;
    case 'error':
      sound = audioElements.errorSound;
      break;
    case 'success':
      sound = audioElements.successSound;
      break;
    default:
      return;
  }
  
  if (sound) {
    // Reset the sound to the beginning if it's already playing
    sound.currentTime = 0;
    sound.play().catch(e => console.log("Audio playback prevented:", e));
  }
}

// Toggle sound on/off
export function toggleSound() {
  soundEnabled = !soundEnabled;
  
  if (soundEnabled) {
    if (audioElements.backgroundMusic) {
      audioElements.backgroundMusic.play().catch(e => console.log("Audio playback prevented:", e));
    }
    
    if (audioElements.soundToggle) {
      audioElements.soundToggle.textContent = '🔊';
    }
  } else {
    if (audioElements.backgroundMusic) {
      audioElements.backgroundMusic.pause();
    }
    
    if (audioElements.soundToggle) {
      audioElements.soundToggle.textContent = '🔇';
    }
  }
  
  // Play click sound if turning sound on
  if (soundEnabled) {
    playSound('click');
  }
}