import type {Point} from './model';

export const clamp01=(x:number)=>Math.max(0,Math.min(1,x));
export const ease=(x:number)=>{const t=clamp01(x);return t*t*(3-2*t);};

// Approach the rack from the front and take the west aisle to the machine.
export function supplyRoute([x,z]:Point,[mx,mz]:Point):Point[]{
  return [[x,z+1.28],[x,z+2.35],[-12,z+2.35],[-12,mz+2.25],
          [mx-1.65,mz+2.25],[mx-1.65,mz+1.25]];
}

export function assemblyPose(progress:number,quantity:number){
  // Geometry stays bounded even for unusually large modded orders.
  const samples=Math.max(1,Math.min(24,Math.floor(quantity)));
  const work=clamp01((progress-.08)/.84)*samples;
  const finished=Math.floor(work);
  const cycle=work-finished;
  const station=progress<.08?'Preparação':progress>=.92?'Embalagem':
    cycle<.3?'Alimentação':cycle<.58?'Usinagem':'Saída';
  return {samples,finished,cycle,station,
    feed:ease(cycle/.3),stroke:Math.sin(Math.PI*clamp01((cycle-.3)/.28)),
    exit:ease((cycle-.58)/.42),packed:ease((progress-.92)/.08),
    active:progress>=.08&&progress<.92};
}
