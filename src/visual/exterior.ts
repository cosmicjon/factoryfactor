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
