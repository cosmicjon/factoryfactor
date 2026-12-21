import type { PalletRack } from './plant-layout';
import { RACK_LEVELS } from '../game/storage-expansion';

export const PAD_TOP = .035 + .025 / 2;
export const supportY = (level: number) => level === 0 ? PAD_TOP : level * 1.5;
export const frameHeight = supportY(RACK_LEVELS - 1) + .42;
type Part = (x:number,y:number,z:number,w:number,h:number,d:number,color:string,angle?:number)=>void;

// One transverse frame at each end and one shared between adjacent bays.
// Both aisle faces remain open for the forks.
export function rackFrame(rack: PalletRack, part: Part) {
  const [x,z] = rack.point;
  const span = Math.abs(rack.bays[0][1] - rack.bays[1][1]);
  const steel = '#275470', brace = '#607e8b', beam = '#dc882d';
  for (const end of [z-span,z,z+span]) {
    for (const side of [x-.85,x+.85]) {
      part(side,frameHeight/2,end,.12,frameHeight,.12,steel);
      part(side,.16,end,.19,.36,.19,'#edb546');
    }
    for (const y of [.32,frameHeight-.08]) part(x,y,end,1.7,.08,.08,steel);
    const rise = (frameHeight-.4)/2;
    for (const sign of [-1,1]) {
      part(x,.32+rise*(1+sign/2),end,Math.hypot(1.7,rise),.07,.07,brace,
        sign*Math.atan2(rise,1.7));
    }
  }
  for (const [,center] of rack.bays) {
    for (let level=1;level<RACK_LEVELS;level++) {
      const y = supportY(level);
      part(x,y-.035,center,1.58,.07,span-.12,'#bdad92');
      for (const side of [x-.85,x+.85]) part(side,y-.085,center,.14,.17,span-.12,beam);
    }
  }
}
