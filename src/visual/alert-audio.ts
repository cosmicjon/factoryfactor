export const soundKey='factoryfactor:alert-sound';
let audio: AudioContext | undefined;
export function unlock(){
  try {
    audio ??= new AudioContext();
    if(audio.state==='suspended') void audio.resume().catch(()=>{});
  } catch { /* O aviso visual continua ativo sem Web Audio. */ }
}
export function prepareAlertAudio(){
  try{if(localStorage.getItem(soundKey)!=='off')unlock()}catch{ /* Sem armazenamento. */ }
}
export function play(urgent:boolean,success:boolean){
  if(!audio || audio.state==='closed' || document.hidden) return;
  const ctx=audio;
  const notes=success?[523,659,784]:urgent?[740,554]:[659,880];
  notes.forEach((hz,i)=>{
    const t=ctx.currentTime+i*.115;
    const osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.frequency.value=hz;
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(.055,t+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.24);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);osc.stop(t+.26);
  });
}
