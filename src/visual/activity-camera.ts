import type {Flow, Point} from './model';

export const activityNames:Record<Flow['kind'],string>={
  recebimento:'Recebimento', material:'Abastecimento', producao:'Armazenamento',
  reserva:'Separação', entrega:'Embarque', venda:'Balcão', expedicao_balcao:'Expedição'
};
export type Shot={id:string; point:Point; title:string; priority:number};
export class ActivityCamera {
  private current='';
  private held=0;
  private idle=0;
  private last?:Shot;
  // Preserve a continuous take during concurrent jobs. Brief gaps should not
  // cause a round trip to the overview between two consecutive movements.
  choose(shots:Shot[],dt:number,focus?:Point){
    this.held+=dt;
    let best:Shot|undefined;
    for(const shot of shots)if(!best||shot.priority>best.priority)best=shot;
    const current=shots.find(shot=>shot.id===this.current);
    if(current && (this.held<1.8||current.priority>=best!.priority))best=current;
    if(!best){
      this.idle+=dt;
      if(this.idle<.85 && this.last)return this.last;
      this.last=undefined;
      this.current='';
      return focus?{id:'station',point:focus,title:'Em observação',priority:0}:undefined;
    }
    this.idle=0;
    if(best.id!==this.current)this.held=0;
    this.current=best.id;
    this.last=best;
    return best;
  }
}

export function lens(width:number,height:number,span:number,speed:number){
  // Fit the shorter dimension, including portrait screens and open drawers.
  const distance=Math.max(15,Math.min(26,span+10+speed*2));
  return Math.min(6,Math.max(1,Math.min(width,height)/distance));
}
