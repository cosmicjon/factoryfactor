import {annexEdges,solidEdges} from './annex'
import type {plots} from '../game/modular'
import type * as THREE from 'three'
type Draw=(g:THREE.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,c:string)=>THREE.Mesh

// All distances share the factory floor coordinates. The three centre lines
// at z = 3, -6 and 5 remain clear between the dock thresholds and public road.
export function exterior(g:THREE.Group,north:number,box:Draw,links:Set<string>){
 const dark='#36474c',steel='#798b8d',white='#eef0e9',yellow='#efba48',glass='#486575'
 const b=(x:number,y:number,z:number,w:number,h:number,d:number,c:string)=>box(g,x,y,z,w,h,d,c)
 const slab=(x:number,z:number,w:number,d:number,c:string)=>b(x,-.18,z,w,.22,d,c)
 const paint=(x:number,z:number,w:number,d:number,c=white)=>b(x,-.054,z,w,.018,d,c)
 const rear=north-2,mid=(rear+28)/2
 b(0,-.69,mid,105,.86,28-rear+.6,'#9ba6a5')
 // Leave the floor and painted aisles inside the building exposed.
 for(const x of [-36.5,36.5])slab(x,mid,19,28-rear,'#929b99')
 slab(0,north-1,54,2,'#929b99')
 slab(0,19.62,54,1.24,'#929b99')
 slab(0,27.4,54,1.2,'#929b99')
 for(const sign of [-1,1]){
   slab(sign*49,mid,5.9,28-rear,'#656e72')
   for(let z=rear+1;z<27;z+=3)paint(sign*49,z,.09,1.45)
   for(const x of [46.2,51.8])paint(sign*x,mid,.08,28-rear)
   b(sign*45.5,-.11,mid,1.1,.11,28-rear,'#c5cbc7')
 }
 // Paved side street, crosswalks and gates.
 slab(0,23.4,54,6.5,'#727c7e')
 for(let x=-26;x<27;x+=3)paint(x,23.4,1.6,.1)
 for(const z of [20.35,26.45])paint(0,z,54,.09)
 for(const x of [-26,26])for(let j=0;j<9;j++)paint(x,20.8+j*.65,1.6,.32)
 for(const x of [-39,-16,16,39])for(const side of [-1,1]){
   const z=23.4+side*1.45
   paint(x,z,1.35,.13)
   for(const a of [-1,1])paint(x+side*.48,z+a*.19,.6,.13).rotation.y=side*a*.7
 }
 const fence=(x:number,z:number,dx:number,dz:number)=>{
   const count=Math.ceil(Math.hypot(dx,dz)/3.6)
   const bar=(y:number,h:number,c:string)=>b(x+dx/2,y,z+dz/2,Math.abs(dx)||.08,h,Math.abs(dz)||.08,c)
   bar(.08,.23,'#c5c9c5');bar(1.54,.08,dark);bar(.34,.07,steel);bar(.96,.04,steel)
   for(let i=0;i<=count*9;i++){
     const t=i/(count*9),post=i%9===0,w=post?.19:.038
     b(x+t*dx,.81,z+t*dz,w,post?1.82:1.43,w,post?'#a8b2b0':dark)
   }
 }
 for(const z of [rear,27.5])fence(-45,z,90,0)
 for(const side of [-1,1]){
   const breaks=side<0?[3]:[-6,5]
   for(const sign of [-1,1])if(links.has(side+':'+sign))breaks.push(sign*16)
   let start=rear
   for(const z of breaks.sort((a,b)=>a-b)){
     fence(side*45,start,0,z-2.25-start)
     start=z+2.25
     for(let i=-3;i<=3;i++)b(side*45.5,-.033,z+i*.6,1.1,.025,.33,white)
     for(const sign of [-1,1]){
       const gate=z+sign*2.24
       b(side*45,.98,gate,.31,2.08,.31,steel)
       b(side*45,2.08,gate,.32,.15,.32,yellow)
     }
   }
   fence(side*45,start,0,27.5-start)
 }
 function lamp(x:number,z:number){
   b(x,.23,z,.34,.58,.34,steel);b(x,2.12,z,.095,4.3,.095,dark)
   b(x,4.3,z,.64,.14,.46,dark);b(x,4.19,z,.63,.13,.44,'#ffefb4')
 }
 for(let x=-40;x<=40;x+=10){lamp(x,27.2);lamp(x,rear+.3)}
 for(const x of [-44.8,44.8])for(const z of [-12.7,12.6,21])lamp(x,z)
 function cabin(x:number,z:number,w:number,d:number){
   b(x,1.18,z,w,2.45,d,'#e1e6e1')
   b(x,1.63,z,w+.05,.97,d+.05,glass)
   for(const a of [-1,1])for(const k of [-1,0,1]){
     b(x+a*w/2,1.64,z+k*d/2,.1,1.1,.1,white)
     b(x+k*w/2,1.64,z+a*d/2,.1,1.1,.1,white)
   }
   b(x,2.46,z,w+.38,.21,d+.38,'#586f7c')
   for(let i=-w/2;i<=w/2;i+=.31)b(x+i,2.58,z,.05,.05,d+.32,steel)
   b(x,.12,z,w+.16,.29,d+.16,steel)
 }
 cabin(44,-.5,1.9,2.54)
 cabin(41.5,18.3,4.2,2.7)
 cabin(29.6,-12.8,3.3,2.2)
 for(const z of [-6,5,3]){
   const side=z===3?-1:1
   b(44*side,.51,z-1.87,.42,1.16,.42,yellow)
   b(44*side,1.12,z-1.87,.44,.26,.45,dark)
 }
 function pallet(x:number,z:number,layers:number){
   for(let i=0;i<layers;i++){
     const y=i*.24
     for(let j=-1;j<=1;j++)b(x+j*.6,y+.06,z,.16,.15,1.32,'#99724c')
     b(x,y+.17,z,1.58,.09,1.36,'#caa271')
   }
 }
 function container(x:number,z:number,y:number,color:string){
   b(x,y+1.19,z,5.45,2.39,2.42,color)
   for(let i=-8;i<=8;i++)b(x+i*.3,y+1.2,z,.07,2.34,2.49,color)
   for(const side of [-1,1]){
     b(x,y+2.4,z+side*1.2,5.5,.08,.1,dark)
     for(let j=-1;j<=1;j++)b(x+side*2.75,y+1.2,z+j*.8,.055,2.28,.06,steel)
   }
 }
 const colors=['#537f99','#a55444','#60836b','#b86752','#416888']
 for(let i=0;i<5;i++)container(-40+(i%2)*5.78,-12.7+Math.floor(i/2)%2*2.8,i===4?2.47:0,colors[i])
 container(39,-12.95,0,'#aa6457')
 for(let i=0;i<3;i++){
   pallet(-30.7,-12.6+i*1.55,5+i)
   pallet(28.45+i*1.77,-18,4+i)
   if(!links.has('1:1'))pallet(28.6,17.5-i*1.48,6)
 }
 // Transformer yard with sealed switch cabinets, cooling fins and insulators.
 b(-37,.035,12,11,.18,5.7,'#cbd0c8')
 for(const x of [-40,-37]){
   b(x,1.02,12,2.2,1.78,2.12,steel)
   for(let j=-4;j<=4;j++)b(x+j*.23,.97,12,.1,1.45,2.56,'#566869')
   b(x,1.96,12,2.42,.14,2.22,'#afbfbb')
   for(const a of [-1,0,1]){
     b(x+a*.7,2.35,12,.13,.72,.13,dark)
     for(let j=0;j<3;j++)b(x+a*.7,2.18+j*.14,12,.28,.06,.28,'#7d6552')
   }
 }
 for(let j=0;j<3;j++){b(-33.4,1.22,10.6+j*1.3,1.64,2.42,1.24,'#a7b6af');b(-32.55,1.5,10.6+j*1.3,.07,.43,.64,dark)}
 for(const z of [9.2,14.8])fence(-42.45,z,10.9,0)
 for(const x of [-42.45,-31.55])fence(x,9.2,0,5.6)
 for(let i=0;i<2;i++){
   const x=-39+4*i,c=i?'#48715d':'#b4803f'
   b(x,.1,18.4,3.5,.25,1.82,dark)
   for(const a of [-1,1]){
     b(x,.74,18.4+a*.88,3.55,1.17,.12,c)
     b(x+a*1.73,.74,18.4,.12,1.17,1.8,c)
   }
 }
 for(let i=0;i<5;i++)paint(30.2+i*2.9,13.05,.085,4.5)
 // Staff parking, separate from the operational fleet.
 for(let i=0;i<4;i++)paint(-27.8-i*2.38,-5.4,.08,4.4)
 for(const x of [-29,-33.75]){
   b(x,.54,-5.4,1.64,.69,3.48,white)
   b(x,.96,-5.54,1.47,.56,2.13,glass)
   b(x,1.28,-5.58,1.47,.12,1.96,white)
   for(const sign of [-1,1]){
     b(x+sign*.74,1,-5.5,.07,.52,.13,white)
     for(const end of [-1,1])b(x+sign*.78,.28,-5.4+end*1.08,.21,.5,.57,dark)
     b(x+.52*sign,.61,-3.63,.38,.15,.06,'#ffe9a7')
   }
 }
 for(const side of [-1,1])for(let i=0;i<8;i++)paint(side*(28.2+i*.51),-14.53,.18,1.15,yellow).rotation.y=.6
}

const steel='#43535b',edge='#85959a',panel='#e0e4df',glass='#9fbabb',teal='#286768',H=6.6
function facade(g:THREE.Group,box:Draw){
 const b=(x:number,y:number,z:number,w:number,h:number,d:number,c:string)=>box(g,x,y,z,w,h,d,c)
 // A continuous strip of high windows above the door headers.
 function wall(x:number,z:number,len:number,end:boolean,openings:number[][]){
  const part=(u:number,y:number,l:number,h:number,d:number,c:string,out=0)=>
    end?b(x+u,y,z+out,l,h,d,c):b(x+Math.sign(x)*out,y,z+u,d,h,l,c)
  const bays=Math.ceil(len/9),width=len/bays
  for(let i=0;i<bays;i++){
   const u=(i+.5)*width-len/2
   part(u,4.3,width,1.12,.36,panel)
   part(u,6.3,width,.6,.36,panel)
   for(const t of [-1,1]){
    part(u+t*width*.4475,5.43,width*.105,1.14,.36,panel)
    part(u,5.43+t*.51,width*.79,.12,.44,steel)
   }
   for(let j=-2;j<=2;j++)part(u+j*width*.158,5.43,width*.158-.075,.9,.38,glass)
   for(let j=0;j<=5;j++)part(u+(j-2.5)*width*.158,5.43,.075,.9,.44,steel)
   part(u-width/2,5.17,.32,2.9,.53,steel)
  }
  part(0,H,len+.36,.18,.54,edge)
  let start=-len/2
  for(const [a,r] of [...openings,[len/2,len/2]]){
   if(a>start){
    const n=Math.ceil((a-start)/5),w=(a-start)/n
    for(let i=0;i<n;i++){
     const u=start+(i+.5)*w
     part(u,2.21,w-.015,3.06,.36,panel)
     part(u,.34,w,.68,.46,steel)
    }
    for(let i=0;i<bays;i++){
     const u=i*width-len/2
     if(u>=start&&u<=a)part(u,1.87,.32,3.76,.53,steel)
    }
   }
   if(r>a){
    for(const side of [a,r])part(side,1.9,.23,3.8,.52,steel)
    part((a+r)/2,3.82,r-a+.45,.39,.85,teal)
    part((a+r)/2,4.42,.86,.23,.55,steel)
    part((a+r)/2,4.42,.64,.12,.58,'#fff3c9')
   }
   start=r
  }
 }
 return wall
}

// Removable architectural layer. Local X runs from receiving to dispatch.
export function shell(g:THREE.Group,north:number,box:Draw,links:Set<string>){
 const b=(x:number,y:number,z:number,w:number,h:number,d:number,c:string)=>box(g,x,y,z,w,h,d,c)
 const mid=(north+18.7)/2,half=18.7-mid
 const wall=facade(g,box)
 for(const s of [-1,1]){
  const holes=s<0?[[.2,5.8]]:[[-8.8,-3.2],[2.2,7.8]]
  for(const t of [-1,1])if(links.has(s+':'+t))holes.push([16*t-1.25,16*t+1.25])
  wall(s*26.96,mid,half*2,false,holes.sort((a,b)=>a[0]-b[0]).map(([a,r])=>[a-mid,r-mid]))
 }
 wall(0,18.84,54,true,[])
 // Back wall already has a window strip at ground level.
 b(0,4.7,north,54,3.8,.32,panel)
 for(let x=-27;x<=27;x+=9)b(x,3.3,north, .36,H,.54,steel)
 for(const z of [-11,11]){
  b(27.18,2.1,z,.56,1.14,1.52,edge)
  for(let i=0;i<6;i++)b(27.48,1.73+i*.145,z,.055,.08,1.28,steel)
 }
 b(27.18,1.35,9.4,.16,2.7,1.5,teal)
 b(27.28,1.94,9.4,.05,.63,1,glass)
 // Open gable with a triangulated truss, standing seams and flush roof lights.
 const span=half+.65, rise=.17, ridge=H+span*rise, angle=Math.atan(rise)
 b(-12,H,mid,.33,.34,2*span,steel)
 b(-20,ridge+.08,mid,16.9,.22,.4,edge)
 for(const s of [-1,1]){
  const roof=(x:number,u:number,w:number,d:number,h:number,offset:number,c:string)=>
   b(x,ridge-rise*u+offset,mid+s*u,w,h,d/Math.cos(angle),c).rotation.x=s*angle
  for(let i=0;i<10;i++)roof(-20,span*(i+.5)/10,16.6,span/10,.23,0,'#bbc4c7')
  roof(-11.88,span/2,.28,span,.4,-.1,steel)
  for(let i=0;i<20;i++)roof(-28+i*.85,span/2,.046,span,.075,.14,edge)
  for(let i=0;i<6;i++){
   const u=i*span/6,run=span/6,h=(span-u)*rise
   b(-12,H+h/2,mid+s*u,.22,h,.19,steel)
   b(-12,H+h/2,mid+s*(u+run/2),.18,.16,Math.hypot(h,run),steel).rotation.x=s*Math.atan2(h,run)
  }
  for(const x of [-24,-17]){
   for(const t of [-1,1])roof(x+t*.87,span*.34,.13,span*.42,.16,.24,steel)
   for(let j=0;j<6;j++)roof(x,span*(.14+.08*j),1.61,span*.007,.16,.24,steel)
   for(let i=0;i<5;i++)roof(x,span*(.18+.08*i),1.59,span*.073,.08,.35,'#cee2e3')
  }
  if(s<0)for(let i=0;i<4;i++)for(let j=0;j<3;j++){
   const u=span*(.67+j*.09),x=-19+i*1.75
   roof(x,u,1.73,span*.089,.13,.27,edge)
   roof(x,u,1.61,span*.081,.08,.38,'#344f69')
   roof(x,u,.035,span*.08,.02,.43,'#91aab9')
  }
  for(const x of [-25,-22]){
   const u=.78*span,y=ridge-u*rise,z=mid+s*u
   b(x,y+.54,z,2,1.25,1.9,edge)
   b(x,y+1.18,z,2.07,.11,1.97,panel)
   for(let i=-3;i<=3;i++)b(x+i*.21,y+1.25,z,.16,.05,1.45,steel)
  }
 }
}

// Keep the same cutaway direction as the main hall. Roof ends meet at the
// plot line so the two adjacent slopes form a valley without overlapping.
export function annexShell(g:THREE.Group,base:THREE.Group,box:Draw,lots:readonly (typeof plots)[number][]){
 const wall=facade(g,box)
 for(const e of annexEdges(lots)){
   wall(e.x,e.z,e.length,e.alongX,e.gate?[e.gate]:[])
   for(const r of solidEdges(e))box(base,r.x,.12,r.z,r.w,.45,r.d,steel)
 }
 for(const {x,z} of lots){
   const rear=x-12,front=x-2,center=x-7
   const pitch=.18,angle=Math.atan(pitch),ridge=H+1.8
   box(g,center,ridge+.09,z,10,.18,.34,edge)
   box(g,front,H,z,.24,.28,20,steel)
   for(const s of [-1,1]){
     const tile=(cx:number,u:number,w:number,d:number,h:number,dy:number,c:string)=>
       box(g,cx,ridge-u*pitch+dy,z+s*u,w,h,d/Math.cos(angle),c).rotation.x=s*angle
     for(let j=0;j<5;j++)for(let i=0;i<5;i++)
       tile(rear+1+i*2,1+2*j,2,2,.19,0,'#bbc4c7')
     for(let j=1;j<10;j++)tile(rear+j,5,.052,10,.07,.12,edge)
     tile(front,5,.25,10,.3,0,steel)
     for(let j=0;j<4;j++){
       const u=j*2.5,h=(10-u)*pitch
       if(j||s>0)box(g,front,H+h/2,z+s*u,.17,h,.16,steel)
       box(g,front,H+h/2,z+s*(u+1.25),.16,.14,Math.hypot(2.5,h),steel).rotation.x=s*Math.atan2(h,2.5)
     }
     for(const cx of [center-2.5,center+2.5]){
       for(const t of [-1,1])tile(cx+t*.88,4,.12,4.2,.14,.2,steel)
       for(let i=0;i<4;i++)tile(cx,2.5+i,1.64,.93,.12,.33,'#c6e1e4')
     }
     box(g,center,H+.38,z+s*7.7,1.85,1.08,1.6,edge)
     box(g,center,H+.95,z+s*7.7,2,.11,1.76,panel)
     for(let j=-2;j<=2;j++)box(g,center+j*.29,H+1.02,z+s*7.7,.2,.06,1.25,steel)
   }
 }
}
