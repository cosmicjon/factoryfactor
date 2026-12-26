import type {Point} from './model';

// Slow down around a waypoint without cutting through the obstacle at its corner.
export function cornerPace(points:Point[],length:number){
 const bends:{at:number;radius:number}[]=[];
 let at=0;
 for(let i=1;i<points.length-1;i++){
  const [x,z]=points[i],a=points[i-1],b=points[i+1];
  const left=Math.hypot(x-a[0],z-a[1]),right=Math.hypot(b[0]-x,b[1]-z);
  at+=left;
  if((x-a[0])*(b[0]-x)+(z-a[1])*(b[1]-z)>.98*left*right)continue;
  const radius=Math.min(.65,left/2,right/2);
  if(radius>1e-5)bends.push({at,radius});
 }
 return (q:number)=>{
  for(const bend of bends){
   const d=q*length-bend.at;
   if(Math.abs(d)<bend.radius)return q-.7*d*(1-Math.abs(d)/bend.radius)**2/length;
  }
  return q;
 };
}

export class Stride {
 phase=0;
 amplitude=0;
 step(distance:number,dt:number,walking:boolean){
  if(dt>0){
   const travel=walking?Math.min(distance,dt*5):0;
   this.phase+=travel*Math.PI/1.15;
   const target=Math.min(1,travel/(dt*1.6));
   this.amplitude+=(target-this.amplitude)*(1-Math.exp(-15*dt));
  }
  return Math.sin(this.phase)*this.amplitude;
 }
}
