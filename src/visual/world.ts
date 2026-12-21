import {replayClock,floorObstacles,itinerary,loadRoute,tripPhase,withApproaches} from './walking';
import {assemblyPose,ease,supplyRoute} from './production-animation';
import {tripCount,sceneSchedule,receivingPath,sampleReceiving,parking} from './receiving';
import {createForkliftRig,updateForkliftRig} from './models/forklift';
import {machineStatus} from './inspection';
import { pieces } from './model';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameState, ViewId } from '../game/types';
import { equipmentModel, itemModel, TICK_MS } from '../game/content';
import { equipmentReport, isDayShift } from '../game/selectors';
import { ROLE_COLORS, machinePoint, stockPoint, employeePlace, sectorSummary, amount, type Frame, type Point, type Flow } from './model';
import { CanvasSceneRenderer } from './canvas-renderer';
import { DOCKS, shipmentPosition, type CargoStyle } from './dock-layout';
import { productPackaging } from '../game/finished-goods';
import { rackFrame, frameHeight, supportY } from './rack-frame';
import { expeditionPallets, EXPEDITION_ZONES, lotName, type PalletPosition } from './expedition-model';
import { FinanceScene } from './finance-scene';
import { MetricsScene } from './metrics-scene';
import type { ChartId } from './metrics-model';
import { floorPlan, plantAreas, productionSlotPoint, laboratoryPoint, RACK_STREET_X } from './plant-layout';
import { getCachedModel, preloadModels } from './models/loader';
import { recolorModel } from './models/recolor';
import { buildDockVisual, buildEnvironmentProp } from './models/world-integration';
import { ForkliftFleetManager } from './models/forklift';
export type WorldCommand='home'|'zoomIn'|'zoomOut'|'rotate'|'top'|`plant:${string}`;
const WHITE='#edf1ee', NAVY='#33454c', SAFETY='#e4b344';
const boxes=new THREE.BoxGeometry(1,1,1);
const cylinders=new THREE.CylinderGeometry(1,1,1,10);
const spheres=new THREE.SphereGeometry(1,10,6);
const materials=new Map<string,THREE.MeshLambertMaterial>();
function mat(color:string){let m=materials.get(color);if(!m){m=new THREE.MeshLambertMaterial({color});materials.set(color,m);}return m;}
function box(g:THREE.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,c:string){const m=new THREE.Mesh(boxes,mat(c));m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;}
function cylinder(g:THREE.Object3D,x:number,y:number,z:number,r:number,h:number,c:string){const m=new THREE.Mesh(cylinders,mat(c));m.position.set(x,y,z);m.scale.set(r,h,r);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;}
function sphere(g:THREE.Object3D,x:number,y:number,z:number,r:number,c:string){const m=new THREE.Mesh(spheres,mat(c));m.position.set(x,y,z);m.scale.setScalar(r);m.castShadow=true;g.add(m);return m;}
function label(g:THREE.Object3D,text:string,x:number,y:number,z:number,color='#f6f9fc',bg='#173545',size=3.8){
 const width=Math.min(290,Math.max(82,text.length*6.5+30));
 const c=document.createElement('canvas');c.width=Math.ceil(width*2);c.height=56;const ctx=c.getContext('2d')!;ctx.scale(2,2);
 ctx.shadowColor='rgba(35,47,47,.22)';ctx.shadowBlur=4;ctx.shadowOffsetY=2;
 ctx.fillStyle='#fafcf9';ctx.beginPath();ctx.roundRect(3,2,width-6,22,5);ctx.fill();
 ctx.shadowColor='transparent';ctx.fillStyle=bg;ctx.beginPath();ctx.roundRect(8,7,5,12,2);ctx.fill();
 ctx.font='650 11.5px system-ui,sans-serif';ctx.fillStyle='#293b3c';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,(width+10)/2,13,width-25);
 const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;
 const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false,depthWrite:false}));
 sprite.position.set(x,y,z);sprite.scale.set(size,size*28/width,1);sprite.renderOrder=5;
 sprite.userData={label:text,labelColor:color,labelBg:bg,pixelWidth:width,pixelHeight:28,spriteCanvas:c,detail:true};g.add(sprite);return sprite;
}
function floorLabel(g:THREE.Object3D,text:string,x:number,z:number,w:number,c:string){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=140;const ctx=canvas.getContext('2d')!;
 ctx.font='700 74px sans-serif';ctx.fillStyle=c;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,512,72,1000);
 const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;
 const m=new THREE.Mesh(new THREE.PlaneGeometry(w,w*140/1024),new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.set(x,.055,z);m.userData={surfaceCanvas:canvas,surfaceWidth:w,surfaceHeight:w*140/1024};g.add(m);
}
function desk(g:THREE.Object3D,x:number,z:number,color:string){
 const asset=getCachedModel('desk');if(asset){asset.position.set(x,0,z);g.add(asset);return;}
 box(g,x,.83,z,2.25,.16,1.28,'#d2b58d');
 for(const side of [-1,1])box(g,x+side*.94,.41,z,.12,.82,1.05,'#87989a');
 box(g,x+.67,.4,z-.16,.55,.67,.77,'#d9dfdb');
 for(const yy of [.22,.43,.64]){box(g,x+.67,yy,z+.25,.49,.024,.022,'#8a9999');box(g,x+.67,yy+.05,z+.27,.15,.035,.035,NAVY);}
 box(g,x-.18,1.32,z-.34,.88,.62,.13,'#344b54');box(g,x-.18,1.32,z-.265,.75,.48,.035,color);
 box(g,x-.18,1.03,z-.34,.13,.25,.15,NAVY);box(g,x-.18,.925,z-.3,.46,.045,.31,NAVY);
 box(g,x-.18,.95,z+.18,.67,.04,.25,'#e9ece8');
 box(g,x+.62,.95,z+.16,.31,.045,.36,'#f6f0d9');box(g,x+.85,.99,z-.48,.24,.12,.25,'#496269');
 cylinder(g,x,.26,z+1.02,.27,.08,'#405258');cylinder(g,x,.39,z+1.02,.075,.38,'#576b70');
 box(g,x,.59,z+1.02,.67,.14,.65,NAVY);box(g,x,.96,z+1.28,.67,.7,.12,NAVY);
}
function cabinet(g:THREE.Object3D,x:number,z:number,color='#c3ceca'){
 box(g,x,1.05,z,.84,2.1,.65,color);box(g,x,2.12,z,.88,.07,.68,WHITE);
 for(const y of [.35,.95,1.55]){box(g,x,y,z+.335,.77,.02,.025,'#829392');box(g,x+.19,y+.15,z+.36,.22,.05,.045,NAVY);}
}
function partition(g:THREE.Object3D,x:number,z:number,w:number,d:number,h=1.6){
 box(g,x,h/2,z,w,h,d,'#dce6e4');box(g,x,h+.035,z,w+.05,.07,d+.05,'#f5f7f0');
 box(g,x,.12,z,w+.025,.22,d+.025,'#8faaa9');
}
function workstation(g:THREE.Object3D,x:number,z:number,accent:string){
 box(g,x,.42,z,2.1,.84,1.12,'#e0e9e6');box(g,x,.15,z,2.13,.24,1.16,accent);
 box(g,x,.91,z,2.18,.18,1.2,'#f6f8f4');
 for(let i=0;i<3;i++)box(g,x-.68+i*.68,.55,z+.574,.6,.42,.026,'#b9d2cd');
 // Instruments are decorative parts of the purchased laboratory, not separate assets.
 box(g,x-.49,1.39,z-.15,.66,.76,.55,accent);box(g,x-.49,1.44,z+.15,.50,.4,.035,'#3c7379');box(g,x-.49,1.44,z+.18,.39,.25,.022,'#b6eddf');
 for(let i=0;i<3;i++){cylinder(g,x+.14+i*.25,1.16,z+.06,.075,.34,['#7bbfbd','#ddb870','#87a3c3'][i]);cylinder(g,x+.14+i*.25,1.34,z+.06,.09,.045,'#eaf9f5');}
}
function panel(g:THREE.Object3D,x:number,y:number,z:number,color:string){
 box(g,x,y,z,.52,.66,.17,NAVY);box(g,x,y+.12,z+.096,.39,.28,.025,'#99d6c9');
 for(let i=0;i<3;i++)box(g,x-.13+i*.13,y-.16,z+.10,.065,.065,.035,i===2?'#d99b48':'#9db5b2');
 box(g,x,y-.4,z,.1,.2,.1,color);
}
function machineConveyor(g:THREE.Object3D,z:number,accent:string){
 // Integrated output bed, inside the automated line's purchased slot.
 box(g,0,.58,z,3.44,.2,.62,'#4e6065');
 for(let i=0;i<11;i++){const roller=cylinder(g,-1.48+i*.296,.70,z,.075,.58,'#87999a');roller.rotation.x=Math.PI/2;}
 for(const zz of [z-.35,z+.35])box(g,0,.68,zz,3.52,.14,.09,accent);
 for(const x of [-1.35,1.35])for(const zz of [z-.24,z+.24])box(g,x,.25,zz,.12,.5,.12,'#647b7e');
}
function pallet(g:THREE.Object3D,x:number,z:number){const asset=getCachedModel('pallet');if(asset){asset.position.set(x,0,z);g.add(asset);return;}for(let i=0;i<4;i++)box(g,x-.45+i*.3,.16,z,.22,.12,1.2,'#a58355');box(g,x,.06,z-.4,1.2,.12,.15,'#886b48');box(g,x,.06,z+.4,1.2,.12,.15,'#886b48');}
/** Package silhouettes identify the product; straps identify its destination. */
function cargoFigure(g:THREE.Object3D,style:CargoStyle,productId?:string){
 if(style==='insumo'){box(g,0,.36,0,.78,.7,.78,'#dda63e');box(g,0,.73,0,.83,.08,.83,'#ecd4a0');return;}
 const p=productPackaging(productId??'sup-100');
 if(p.shape==='cabinet'){
  box(g,0,.65,0,.66,1.2,.58,p.color);box(g,0,.65,.305,.54,.95,.04,'#c0d2d9');
  for(const x of [-.34,.34])box(g,x,.65,0,.09,1.3,.68,'#ddc09b');
  box(g,.16,.66,.34,.05,.22,.04,'#476170');
 }else if(p.shape==='crate'){
  box(g,0,.4,0,.83,.73,.8,p.color);
  for(const x of [-.34,0,.34]){box(g,x,.4,.415,.08,.8,.035,'#b6c6b2');box(g,x,.79,0,.08,.04,.87,'#cad4bd');}
  box(g,0,.28,.44,.88,.06,.04,'#4c6862');
 }else{
  box(g,0,.36,0,.72,.68,.72,p.color);box(g,0,.72,0,.76,.05,.76,'#e0c398');
  box(g,0,.75,0,.12,.018,.76,'#9e805b');box(g,0,.75,0,.76,.018,.1,'#9e805b');
 }
 const strap=style==='contrato'?'#387cd4':'#af783b';
 box(g,0,.4,.45,.8,.12,.035,strap);box(g,.19,.57,.47,.28,.18,.018,'#f1f5ef');
}
function materialCart(group:THREE.Group,figure:THREE.Group){
  figure.position.y=.32;
  for(const x of [-.31,.31]){
    box(group,x,.19,0,.12,.12,1.24,'#f5ad33');
    for(const z of [-.47,.47])cylinder(group,x,.115,z,.108,.11,NAVY).rotation.z=Math.PI/2;
  }
  box(group,0,.31,-.56,.78,.21,.24,'#e89528');
  box(group,0,.72,-.69,.075,.87,.075,NAVY).rotation.x=-.24;
  box(group,0,1.14,-.79,.5,.08,.1,NAVY);
  box(figure,0,0,0,1.13,.1,1.08,'#ad7542');
}

function assembly(group:THREE.Group,flow:Flow){
  const root=new THREE.Group();
  root.position.set(flow.from[0],0,flow.from[1]);group.add(root);
  const [px,pz]=[2.1,1.14];
  pallet(root,px,pz);
  const color=productPackaging(flow.itemId).color;
  const blank=box(root,0,0,0,.48,.07,.33,'#a3b8c4');
  const output=new THREE.Group();root.add(output);
  box(output,0,0,0,.37,.08,.29,'#b3c8d3');
  if(flow.itemId==='red-300')cylinder(output,0,.1,0,.13,.15,'#577283');
  else box(output,-.15,.1,0,.065,.24,.29,flow.itemId==='gab-200'?color:'#477992');
  const pile=new THREE.Group();root.add(pile);
  const count=assemblyPose(0,flow.qty).samples;
  for(let i=0;i<count;i++){
    box(pile,px-.38+i%3*.38,.29+Math.floor(i/9)*.14,pz-.36+Math.floor(i/3)%3*.36,
      .34,.125,.32,i%2?'#7498a6':'#acc4ca');
  }
  const wrapped=new THREE.Group();cargoFigure(wrapped,flow.cargo??'balcao',flow.itemId);
  wrapped.position.set(px,.22,pz);root.add(wrapped);
  return {root,blank,output,pile,wrapped,px,pz};
}

function stockedPallet(g:THREE.Object3D,position:PalletPosition){
 const {lot,qty,level,point:[x,z]}=position,pack=productPackaging(lot.productId);
 const group=new THREE.Group();group.position.set(x,supportY(level),z);g.add(group);
 if(position.overflowLots){
  // A visibly different rack marker summarizes excessive fragments. It is never
  // presented as a physical pallet containing several products or lots.
  box(group,0,.6,0,1.25,1.05,1.15,'#819bab');
  for(const y of [.3,.65,1])box(group,0,y,.59,1.3,.06,.05,EXPEDITION_ZONES[lot.zone].color);
  box(group,0,.65,.63,.7,.45,.04,'#eef4f6');
  return;
 }
 pallet(group,0,0);
 const count=Math.min(pack.packsPerPallet,Math.ceil(qty/pack.unitsPerPack));
 for(let i=0;i<count;i++){
  const figure=new THREE.Group();figure.position.set(-.33+(i%2)*.66,.22,-.33+Math.floor(i/2)*.66);figure.scale.setScalar(.65);
  cargoFigure(figure,lot.zone==='contrato'?'contrato':'balcao',lot.productId);group.add(figure);
 }
 box(group,0,.25,.67,1.15,.14,.06,EXPEDITION_ZONES[lot.zone].color);
}
function truck(g:THREE.Object3D,color:string){
 const asset=getCachedModel('truck');if(asset){g.add(asset);return;}
 box(g,0,.55,0,1.72,.24,3.68,NAVY);
 box(g,0,1.38,-.62,1.93,1.45,2.48,'#e3e8e6');box(g,0,2.13,-.62,1.98,.09,2.53,WHITE);
 for(const x of [-.98,.98])for(let i=0;i<8;i++)box(g,x,1.38,-1.69+i*.3,.024,1.3,.021,'#bfcac8');
 box(g,0,1.24,1.30,1.87,1.36,1.3,color);box(g,0,1.94,1.28,1.79,.12,1.2,color);
 box(g,0,1.50,1.966,1.48,.53,.035,'#365660');
 for(const x of [-.946,.946]){box(g,x,1.48,1.29,.035,.48,.71,'#4b6972');box(g,x,1.0,1.47,.06,.05,.25,NAVY);box(g,x*1.23,1.34,1.74,.14,.24,.15,NAVY);}
 box(g,0,.74,2.0,1.9,.21,.1,'#839293');box(g,0,1.05,1.995,.76,.26,.025,NAVY);
 for(const x of [-.98,.98])for(const z of [-1.12,1.25]){const tire=cylinder(g,x,.43,z,.37,.22,'#303a3b');tire.rotation.z=Math.PI/2;const hub=cylinder(g,x*1.13,.43,z,.16,.035,'#a7b3b2');hub.rotation.z=Math.PI/2;}
 for(const x of [-.62,.62]){box(g,x,.99,2.01,.37,.13,.035,'#fff1b2');box(g,x,.84,-1.88,.27,.12,.035,'#d25f53');}
}
function worker(g:THREE.Object3D,color:string){
 const body=new THREE.Group();g.add(body);
 box(body,0,.87,0,.42,.55,.28,color);box(body,0,.98,.151,.42,.06,.016,'#f4e4a4');box(body,0,.68,.152,.42,.05,.016,'#f4e4a4');
 sphere(body,0,1.33,0,.2,'#c9946e');const cap=sphere(body,0,1.47,0,.23,'#eab83f');cap.scale.y=.14;cylinder(body,0,1.43,0,.28,.05,'#f1c24c');box(body,0,1.00,-.15,.27,.14,.025,'#d4e9de');
 const arms=[box(body,-.3,.88,0,.14,.48,.15,color),box(body,.3,.88,0,.14,.48,.15,color)];
 const legs=[box(body,-.12,.37,0,.16,.49,.19,NAVY),box(body,.12,.37,0,.16,.49,.19,NAVY)];
 for(const x of [-.12,.12])box(body,x,.1,.06,.2,.16,.31,'#29343a');for(const x of [-.3,.3])sphere(body,x,.63,.015,.078,'#c9946e');
 return {body,arms,legs};
}
function clearGroup(group:THREE.Group){group.traverse(o=>{if(o instanceof THREE.Sprite){o.material.map?.dispose();o.material.dispose();}else if(o instanceof THREE.Mesh&&o.userData.ownedGeometry){o.geometry.dispose();}});group.clear();}
function mergeStatic(group:THREE.Group){
 group.updateMatrixWorld(true);const batches=new Map<THREE.Material,THREE.BufferGeometry[]>();const originals:THREE.Mesh[]=[];
 group.traverse(o=>{if(o instanceof THREE.Mesh&&!Array.isArray(o.material)&&!o.material.transparent){const geo=o.geometry.clone().applyMatrix4(o.matrixWorld);const a=batches.get(o.material)??[];a.push(geo);batches.set(o.material,a);originals.push(o);}});
 originals.forEach(o=>o.removeFromParent());for(const [m,geos]of batches){const geo=mergeGeometries(geos);geos.forEach(g=>g.dispose());if(geo){const mesh=new THREE.Mesh(geo,m);mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.ownedGeometry=true;group.add(mesh);}}
}
export class FactoryWorld {
 clock?:import('../game/hour-clock').HourClock;
 mode='3D';scene=new THREE.Scene();camera:THREE.OrthographicCamera;renderer:THREE.WebGLRenderer|CanvasSceneRenderer;controls:OrbitControls;
 financial=new FinanceScene({box,cylinder,label,clear:clearGroup});
 metrics=new MetricsScene();
 root=new THREE.Group();fixed=new THREE.Group();dynamic=new THREE.Group();tags=new THREE.Group();cargo=new THREE.Group();
 focusedUnit='';layoutKey='';visualKey='';state:GameState|null=null;frame:Frame|null=null;labels=true;elapsed=0;lastTime=0;raf=0;resizeObserver:ResizeObserver;disposed=false;
 routeVehicles:{group:THREE.Group;start:THREE.Vector3;end:THREE.Vector3}[]=[];
 forkliftLayer=new THREE.Group();forklifts=new ForkliftFleetManager(this.forkliftLayer);
 arrivals:{group:THREE.Group;time:number}[]=[];
 unloading?:ReturnType<typeof createForkliftRig>;
 receivingTruck?:THREE.Group;
 moving:{fabrication:number;line?:ReturnType<typeof assembly>;figure:THREE.Group;partial:boolean;path?:ReturnType<typeof receivingPath>;trips:number;group:THREE.Group;flow:Flow;delay:number;duration:number;tag:THREE.Sprite}[]=[];
 actors:{paper:THREE.Group;stripe:THREE.Mesh;group:THREE.Group;arms:THREE.Mesh[];legs:THREE.Mesh[];track:ReturnType<typeof itinerary>;station:Point;role:string;task:string;index:number}[]=[];
 machines:{part?:THREE.Mesh;base?:number;id:string;rotor?:THREE.Object3D}[]=[];
 motionTime=(p:number)=>p;
 positions=new Map<string,Point>();pickables:THREE.Mesh[]=[];pointerStart={x:0,y:0};sun:THREE.DirectionalLight;hemisphere:THREE.HemisphereLight;
 constructor(public host:HTMLDivElement,public onSelect:(id:ViewId)=>void,public onChart:(id:ChartId)=>void=()=>{},public onInspect:(id:string)=>void=()=>{}){
  this.scene.background=new THREE.Color('#e5e8e4');
  this.camera=new THREE.OrthographicCamera(-40,40,30,-30,.1,1500);this.camera.position.set(48,48,48);this.camera.lookAt(0,0,0);
  try{this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.setClearColor('#e5e8e4');this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.13;}
  catch{this.renderer=new CanvasSceneRenderer();this.mode='isometric';}
  host.appendChild(this.renderer.domElement);this.renderer.domElement.style.touchAction='none';
  this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=true;this.controls.dampingFactor=.09;this.controls.minPolarAngle=.12;this.controls.maxPolarAngle=Math.PI/2.35;this.controls.minZoom=.55;this.controls.maxZoom=8;this.controls.maxDistance=120;this.controls.target.set(0,0,1);this.controls.rotateSpeed=.65;this.controls.zoomSpeed=.8;
  this.scene.add(this.root);this.root.add(this.fixed,this.dynamic,this.tags,this.cargo,this.forkliftLayer,this.financial.root,this.metrics.root);
  this.hemisphere=new THREE.HemisphereLight('#f8fcff','#9aa4a0',1.65);this.scene.add(this.hemisphere);
  this.sun=new THREE.DirectionalLight('#fff4dc',2.2);this.sun.position.set(-28,48,-22);this.sun.castShadow=true;this.sun.shadow.mapSize.set(2048,2048);Object.assign(this.sun.shadow.camera,{left:-45,right:45,top:45,bottom:-45,near:.5,far:100});this.sun.shadow.bias=-.001;this.sun.shadow.normalBias=.035;this.sun.shadow.radius=3;this.scene.add(this.sun,this.sun.target);
  this.buildFixed();mergeStatic(this.fixed);
  // Load optimized GLBs in the background. The current procedural scene remains
  // immediately available and is rebuilt only after assets have resolved.
  void preloadModels(['env:wall','env:pillar','dock:bay','vehicle:forklift']).then(()=>{if(!this.disposed&&this.state&&this.frame){this.layoutKey='';this.visualKey='';this.update(this.state,this.frame,this.labels);}});
  this.renderer.domElement.addEventListener('pointerdown',this.pointerDown);this.renderer.domElement.addEventListener('pointerup',this.pointerUp);
  this.renderer.domElement.addEventListener('webglcontextlost',this.contextLost);
  this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(host);this.resize();this.animate(0);
 }
 contextLost=(e:Event)=>{e.preventDefault();if(this.renderer instanceof CanvasSceneRenderer)return;const old=this.renderer;const canvas=old.domElement;canvas.removeEventListener('pointerdown',this.pointerDown);canvas.removeEventListener('pointerup',this.pointerUp);canvas.removeEventListener('webglcontextlost',this.contextLost);this.controls.dispose();old.dispose();canvas.remove();this.renderer=new CanvasSceneRenderer();this.mode='isometric';this.host.appendChild(this.renderer.domElement);this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.target.set(0,0,1);this.renderer.domElement.addEventListener('pointerdown',this.pointerDown);this.renderer.domElement.addEventListener('pointerup',this.pointerUp);this.resize();};
 centerZ(){return this.state?floorPlan(this.state,this.frame?.pendingSales).centerZ:1;}
 resize(){const w=this.host.clientWidth,h=this.host.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h);const aspect=w/h;const plan=this.state?floorPlan(this.state,this.frame?.pendingSales):null;const depth=plan?.depth??38;const extent=Math.max(43,0.53*(depth+64));const height=Math.max(extent,(.72*(70+depth))/aspect);this.camera.left=-height*aspect/2;this.camera.right=height*aspect/2;this.camera.top=height/2;this.camera.bottom=-height/2;this.camera.updateProjectionMatrix();const center=plan?.centerZ??1;this.sun.target.position.set(0,0,center);this.sun.position.set(-28,48,center-22);const shadowSize=Math.max(45,depth*.72);Object.assign(this.sun.shadow.camera,{left:-shadowSize,right:shadowSize,top:shadowSize,bottom:-shadowSize,far:Math.max(100,depth+60)});this.sun.shadow.camera.updateProjectionMatrix();}
 pointerDown=(e:PointerEvent)=>{this.pointerStart={x:e.clientX,y:e.clientY};};
 pointerUp=(e:PointerEvent)=>{if(Math.hypot(e.clientX-this.pointerStart.x,e.clientY-this.pointerStart.y)>7)return;const r=this.renderer.domElement.getBoundingClientRect();const ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),this.camera);const chart=ray.intersectObjects(this.metrics.chartMeshes,false)[0];if(chart){this.onChart(chart.object.userData.chartId);return;}const hit=ray.intersectObjects(this.pickables,false)[0];if(hit?.object.userData.inspect)this.onInspect(hit.object.userData.inspect);else if(hit)this.onSelect(hit.object.userData.sector);};
 command(type:WorldCommand){
  if(type==='zoomIn')this.camera.zoom=Math.min(8,this.camera.zoom*1.2);
  if(type==='zoomOut')this.camera.zoom=Math.max(.55,this.camera.zoom/1.2);
  if(type==='home'){this.focusedUnit='';this.camera.position.set(48,48,this.centerZ()+48);this.camera.zoom=1;this.controls.target.set(0,0,this.centerZ());this.resize();}
  if(type==='top'){const z=this.controls.target.z;this.camera.position.set(this.controls.target.x,100,z+.1);}
  if(type==='rotate'){const p=this.camera.position.clone().sub(this.controls.target);p.applyAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2);this.camera.position.copy(p.add(this.controls.target));}
  if(type.startsWith('plant:')&&this.state){const area=plantAreas(this.state).find(unit=>unit.id===type.slice(6));if(area){this.focusedUnit=area.id;this.controls.target.set(0,0,area.center[1]);this.camera.position.set(24,28,area.center[1]+30);this.camera.zoom=Math.max(1,Math.min(8,(this.camera.top-this.camera.bottom)/Math.max(26,area.south-area.north+12)));}}
  this.camera.updateProjectionMatrix();this.controls.update();
 }
 clearFixed(){
  this.fixed.traverse(o=>{if(o instanceof THREE.Mesh){if(o.userData.ownedGeometry||o.geometry instanceof THREE.PlaneGeometry)o.geometry.dispose();const material=o.material as THREE.MeshBasicMaterial;if(material.map){material.map.dispose();material.dispose();}}});this.fixed.clear();
  this.pickables.forEach(p=>{this.scene.remove(p);p.geometry.dispose();(p.material as THREE.Material).dispose();});this.pickables=[];
 }
 buildFixed(){if(!this.state)return;const g=this.fixed,layout=floorPlan(this.state,this.frame?.pendingSales);const {north,depth,centerZ}=layout;
  box(g,0,-.88,centerZ,58,.4,depth+5,'#9da7a5');box(g,0,-.53,centerZ,56,.32,depth+3,'#f1f2eb');box(g,0,-.26,centerZ,54,.22,depth,'#d5d9d3');
  // A modular concrete slab with fine joints: geometry instead of a flat image.
  for(let x=-26;x<=26;x+=2.8)box(g,x,-.135,centerZ,.027,.014,depth,'#aeb8b4');
  for(let z=north+1.4;z<19;z+=2.8)box(g,0,-.135,z,54,.014,.027,'#aeb8b4');
  box(g,0,-.25,20,68,.12,6,'#777f7d');for(let x=-30;x<31;x+=4)box(g,x,-.17,20,2,.02,.12,'#f7f6ee');for(const zz of [17.2,22.8])box(g,0,-.17,zz,68,.02,.075,'#d6d8cc');
  box(g,0,.05,north,54,.32,.35,NAVY);box(g,-27,.05,centerZ,.35,.32,depth,NAVY);box(g,27,.05,centerZ,.35,.32,depth,NAVY);
  // The shell encloses the whole occupied plan, including capacity reserved
  // for acquired properties, extra racks, finished goods and laboratories.
  const wallModels=Array.from({length:53},(_,i)=>buildEnvironmentProp('env:wall',{x:-26+i,z:north+.3}));
  if(wallModels.every(Boolean)){wallModels.forEach(model=>g.add(model!));}
  else{box(g,0,1.35,north+.3,53,2.7,.3,'#b0c5cd');box(g,0,2.7,north+.3,53,.14,.4,'#829ca8');
   for(let x=-25;x<=25;x+=5){box(g,x,2,north+.51,3.7,.9,.035,'#668f9f');box(g,x,2,north+.57,.07,.9,.06,WHITE);box(g,x,1.5,north+.57,3.7,.08,.06,WHITE);}}
  // Window band and wall trim turn the structure into a recognizable cutaway shell.
  for(let x=-23;x<=23;x+=6){box(g,x,2.05,north+.49,2.6,.68,.10,'#a3b9b9');box(g,x,2.05,north+.56,2.36,.49,.04,'#cde3e2');for(const xx of [x-.4,x+.4])box(g,xx,2.05,north+.60,.045,.53,.045,WHITE);}
  box(g,0,2.8,north+.3,54,.12,.42,'#f2f4ed');
  const sideWall=(x:number,start:number,end:number,h:number)=>{if(end>start)partition(g,x,(start+end)/2,.33,end-start,h);};
  sideWall(-26.8,north,0.2,2.65);sideWall(-26.8,5.8,18.4,2.65);
  sideWall(26.8,north,-8.8,.68);sideWall(26.8,-3.2,2.2,.68);sideWall(26.8,7.8,18.4,.68);
  partition(g,0,18.7,53.6,.37,.54);
  for(const x of [-26,26])for(let z=north+1;z<17;z+=10){const pillar=buildEnvironmentProp('env:pillar',{x,z});if(pillar)g.add(pillar);else{box(g,x,2,z,.36,4,.36,'#7f9bab');box(g,x,.4,z,.52,.8,.52,'#e4b246');}}
  for(const sector of layout.sectors){const [x,z]=sector.center,[w,d]=sector.size;box(g,x,-.06,z,w,.08,d,sector.id==='producao'?'#d2d9d4':sector.id==='estoque'?'#d9dad0':sector.id==='logistica'?'#d6ddda':sector.id==='pd'?'#d2e7e7':'#e5e5db');
   for(let xx=x-w/2+2.8;xx<x+w/2;xx+=2.8)box(g,xx,.013,z,.026,.016,d,'#b8c4be');
   for(let zz=z-d/2+2.8;zz<z+d/2;zz+=2.8)box(g,x,.013,zz,w,.016,.026,'#b8c4be');
   const border=sector.id==='pd'?'#84b7b7':sector.id==='rh'||sector.id==='financas'||sector.id==='vendas'?'#9eb2aa':SAFETY;
   for(const zz of [z-d/2,z+d/2])box(g,x,.028,zz,w,.026,.10,border);for(const xx of [x-w/2,x+w/2])box(g,xx,.028,z,.10,.026,d,border);
   if(sector.id!=='financas'&&sector.id!=='vendas'&&!(sector.id==='logistica'&&x===0))floorLabel(g,sector.name.toUpperCase(),x,z+d/2-.8,Math.min(w-2,8),sector.color);
   const picker=new THREE.Mesh(new THREE.BoxGeometry(w,.12,d),new THREE.MeshBasicMaterial({visible:false}));picker.position.set(x,.08,z);picker.userData.sector=sector.id;this.pickables.push(picker);this.scene.add(picker);
  }
  // Shared pedestrian aisles, shown as markings rather than transport machinery.
  for(let x=-24;x<25;x+=1.2)box(g,x,.025,7,.63,.018,.07,'#e5b839');
  for(const x of [-10,10,24])for(let z=north+1;z<17;z+=1.2)box(g,x,.025,z,.07,.018,.63,'#e5b839');
  const inspectBox=(id:string,[x,z]:Point,w:number,d:number)=>{
    const pick=new THREE.Mesh(new THREE.BoxGeometry(w,3,d),new THREE.MeshBasicMaterial({visible:false}));
    pick.position.set(x,1.5,z);pick.userData.inspect=id;this.pickables.push(pick);this.scene.add(pick);
  };
  const state=this.state;
  state.equipment.forEach((e,i)=>inspectBox(e.id,machinePoint(i,state),3.3,2.1));
  for(let i=0;i<layout.rackCount;i++)inspectBox('stock-'+i,stockPoint(i),3.6,1.6);
  // One item per live rack; empty rack bays reserve purchased capacity.
  for(let i=0;i<layout.rackCount;i++){const [x,z]=stockPoint(i);
   for(const xx of [x-1.65,x+1.65])for(const zz of [z-.68,z+.68]){box(g,xx,1.55,zz,.13,3.1,.13,'#466b7d');box(g,xx,.2,zz,.24,.4,.24,SAFETY);}
   for(const y of [.35,1.55,2.8]){box(g,x,y,z,3.32,.1,1.3,'#c6af8d');for(const zz of [z-.69,z+.69])box(g,x,y,zz,3.48,.17,.12,'#cf934c');}
   for(const xx of [x-1.6,x+1.6]){const brace=box(g,xx,1.56,z,.09,2.52,.08,'#77929a');brace.rotation.x=.54;}
  }
  // Purchased pallet racks remain in the scene even when empty. Four streets
  // receive successive two-bay modules, with three levels and clear side access.
  for(const [street,x] of RACK_STREET_X.entries()){
   floorLabel(g,`RUA ${street+1}`,x,layout.productionNorth-.5,3,'#4e758a');
   for(let z=north+1.5;z<layout.productionNorth-1;z+=1.2)box(g,x+2.1,.04,z,.065,.025,.5,'#e5b839');
  }
  for(const rack of layout.palletRacks){
   const [x,z]=rack.point,height=frameHeight;
   rackFrame(rack,(px,py,pz,w,h,d,color,angle=0)=>{
    box(g,px,py,pz,w,h,d,color).rotation.z=angle;
   });
   floorLabel(g,rack.id.replace('rack-','PP-'),x,z+2.65,1.6,'#54778a');
   const picker=new THREE.Mesh(new THREE.BoxGeometry(1.9,height,4.92),new THREE.MeshBasicMaterial({visible:false}));picker.position.set(x,height/2,z);picker.userData.inspect=rack.id;this.pickables.push(picker);this.scene.add(picker);
  }
  for(const [index,area] of layout.areas.entries()){
   box(g,0,-.001,area.center[1],18.8,.022,area.south-area.north-.18,index%2?'#cbd6d1':'#d8dfda');
   box(g,0,.02,area.north,19,.035,.13,'#558d89');
   for(let slot=0;slot<area.slots;slot++){const [x,z]=productionSlotPoint(area.firstSlot+slot);for(const zz of [z-1.35,z+1.35])box(g,x,.045,zz,3.8,.02,.06,'#e3b84b');for(const xx of [x-1.9,x+1.9])box(g,xx,.045,z,.06,.02,2.7,'#e3b84b');}
  }
  // Offices are work areas, not extra purchased machines or fictitious staff.
  for(const [x,w] of [[-17,12],[-3,12],[11,12]]){partition(g,x-1.3,8.1,w-2.6,.20,1.53);partition(g,x-w/2,10.0,.20,3.75,1.18);}
  for(const x of [-12.1,2.1,16.1])cabinet(g,x,9.0,'#a4b6b6');
  desk(g,-20,10,'#88b4d5');desk(g,-3,10,'#80c4ad');desk(g,11,10,'#e9b899');
  box(g,-17,.7,14,4,.5,.85,'#79979f');box(g,-17,1.05,14.4,4,.65,.16,'#6c8993');
  for(let i=0;i<4;i++)box(g,-12.2,1.1,10+i*.85,.7,2.2,.75,'#8b9fa8');
  box(g,-7,1.1,9.5,.9,2.2,.75,NAVY);box(g,-7,1.35,9.89,.5,.8,.025,'#608ea3');
  // Three physical, numbered docks on the side walls. Their colors and paths
  // match receiving, contract shipment and counter shipment respectively.
  box(g,-29.5,-.17,10,7,.12,23,'#909995');box(g,29.5,-.17,4.5,7,.12,31,'#909995');
  for(const d of Object.values(DOCKS)){const [x,z]=d.point,side=d.number===1?-1:1;for(const zz of [z-2.65,z+2.65])box(g,x+side*3.1,.015,zz,5.7,.025,.10,SAFETY);
  for(let i=0;i<7;i++){const stripe=box(g,x-side*.8+i*side*.32,.047,z+2.38,.15,.023,.4,'#3d5054');stripe.rotation.y=-.55;}}
  for(const d of Object.values(DOCKS)){
   const [x,z]=d.point;const side=d.number===1?-1:1;
   const dockModel=buildDockVisual(d);if(dockModel){if(d.number===1)dockModel.position.x-=1.1;g.add(dockModel);}
   else{box(g,x,.025,z,3.4,.06,5.2,'#aabfc9');box(g,x+side*.45,.25,z,1.3,.45,4.4,'#708b99');
    box(g,x-side*.4,.075,z-2.6,3.5,.05,.16,d.color);box(g,x-side*.4,.075,z+2.6,3.5,.05,.16,d.color);
    for(const zz of [z-2.2,z+2.2]){box(g,x,1.3,zz,.22,2.6,.22,NAVY);for(let i=0;i<5;i++)box(g,x+side*.12,.25+i*.45,zz,.04,.2,.23,d.color);}
    for(let i=0;i<6;i++)box(g,x-side*.8+i*side*.5,.08,z, .24,.03,.14,d.color);}
   floorLabel(g,`DOCA ${d.number}`,x-side*1.7,z,3.5,d.color);
   const picker=new THREE.Mesh(new THREE.BoxGeometry(5,.3,6),new THREE.MeshBasicMaterial({visible:false}));picker.position.set(x,.1,z);picker.userData.inspect='dock-'+d.number;this.pickables.push(picker);this.scene.add(picker);
  }
  // Sold goods use their own colored pallet bays beside dock 3; the side aisle
  // stays clear as the queue grows into the shared expedition floor.
  // Workshop station, used by real maintenance employees only.
  box(g,-7,1,2,2,.16,1,NAVY);for(const x of [-7.7,-6.3])box(g,x,.5,2,.12,1,.7,NAVY);box(g,-7,1.7,1.6,2,1.2,.12,'#7e9ca6');
  for(let i=0;i<6;i++)box(g,-7.75+i*.3,1.7,1.69,.08,.5,.08,'#d4e0e3');
 }
 update(s:GameState,f:Frame,labels:boolean){
  this.financial.update(this.state,s);
  this.metrics.update(s,f);
  const key=JSON.stringify([f.focus,s.hour,s.equipment,s.employees,s.stock,s.vehicles,s.shipments,s.finishedGoods,s.finishedLots,s.laboratories,s.research,s.cash,s.candidates,s.contracts,s.activeCampaigns,s.activeMarkets,s.activeInitiatives,s.properties,s.storageExpansion,f.pendingSales,f.dispatchOpen,labels]);
  if(key===this.visualKey){this.state=s;this.frame=f;this.labels=labels;this.tags.visible=labels;return;}this.visualKey=key;
  const oldActors=new Map(this.actors.map(a=>[this.state?.employees[a.index]?.id,a]));
  const priorState=this.state,priorFrame=this.frame;const newHour=!this.frame||this.frame.hour!==f.hour;this.state=s;this.frame=f;this.labels=labels;
  const layout=floorPlan(s,f.pendingSales);const layoutKey=JSON.stringify([s.equipment.map(e=>e.id),layout.north,layout.rackCount,layout.researchZ,layout.areas,layout.sectors,layout.palletRacks]);
  if(layoutKey!==this.layoutKey){this.layoutKey=layoutKey;this.clearFixed();this.buildFixed();mergeStatic(this.fixed);this.resize();if(this.focusedUnit&&layout.areas.some(area=>area.id===this.focusedUnit))this.command(`plant:${this.focusedUnit}`);else if(!priorState)this.command('home');else{const shift=layout.centerZ-floorPlan(priorState,priorFrame?.pendingSales).centerZ;this.camera.position.z+=shift;this.controls.target.z+=shift;}}
  // Keep the same character and limbs across ticks, even when roster order changes.
  for(const [id,actor] of oldActors){
    const i=s.employees.findIndex(e=>e.id===id);
    if(i>=0&&s.employees[i].role===actor.role&&employeePlace(s,i).working)
      actor.group.removeFromParent();
  }
  clearGroup(this.dynamic);clearGroup(this.tags);this.actors=[];this.machines=[];this.routeVehicles=[];
  const g=this.dynamic;
  if(f.focus){
    const [x,z]=f.focus.point;
    for(const side of [-2,2]){
      box(g,x+side,.14,z,.14,.09,4.12,'#00aa96');
      box(g,x,.14,z+side,4.12,.09,.14,'#00aa96');
    }
    for(const flow of f.flows){
      const path=flow.waypoints??[flow.from,flow.to];
      path.slice(1).forEach(([xx,zz],i)=>{
        const [a,b]=path[i],len=Math.hypot(xx-a,zz-b);
        if(len>.01)box(g,(a+xx)/2,.12,(b+zz)/2,len,.08,.13,flow.color).rotation.y=-Math.atan2(zz-b,xx-a);
      });
    }
  }
  for(const d of Object.values(DOCKS)){const tag=label(this.tags,d.label,d.point[0],3.3,d.point[1],'#f4f8fa',d.number===1?'#8a662b':d.number===2?'#355e90':'#8a623a');tag.userData.detail=false;tag.userData.dock=true;}
  for(const sec of layout.sectors){const tag=label(this.tags,sec.name.toUpperCase(),sec.center[0],4.9,sec.center[1]-sec.size[1]/2+.5,'#f4f8fa',sec.id==='producao'?'#11665f':'#263f50',sec.id==='producao'?10:8.4);tag.visible=labels;tag.userData.detail=false;}
  for(const area of layout.areas){if(labels){const tag=label(this.tags,`${area.name} · ${area.equipmentCount}/${area.slots} máquinas`,0,3.9,area.north+.4,'#effaf8','#29645f',9);tag.userData.detail=false;}}
  if(labels)for(const rack of layout.palletRacks)label(this.tags,`${rack.id.replace('rack-','PP-')} · Rua ${rack.street}`,rack.point[0],frameHeight+.4,rack.point[1],'#f4f8fa','#416d88',3.5);
  s.equipment.forEach((eq,i)=>{const [x,z]=machinePoint(i,s);const model=equipmentModel(eq.modelId);const sub=new THREE.Group();sub.position.set(x,0,z);g.add(sub);
   const color=eq.status==='quebrado'?'#b96c65':eq.status==='manutencao'?'#ce9a4c':eq.modelId==='prensa-pm100'?'#d29555':model.tag==='manual'?'#559f9b':model.tag==='usinagem'?'#438b8d':'#c9756c';
   const machineAsset=getCachedModel('production-machine');
   if(machineAsset){
    sub.add(machineAsset);
    const rotor=machineAsset.getObjectByName('rotor');
    this.machines.push({id:eq.id,rotor});
   } else if(eq.modelId==='prensa-pm100'){
    box(sub,0,.22,0,3,.38,1.95,NAVY);box(sub,0,.49,0,2.8,.29,1.78,color);
    for(const xx of [-1.14,1.14]){box(sub,xx,1.55,-.15,.45,2.65,1.33,color);box(sub,xx,1.6,.55,.30,1.9,.05,'#9d6d43');}
    box(sub,0,2.85,-.15,2.87,.54,1.58,color);box(sub,0,3.15,-.15,2.74,.11,1.43,'#e2b77e');
    box(sub,0,1.01,.12,2.48,.20,1.62,'#c7d0cc');box(sub,0,1.16,.15,1.65,.12,.92,'#5f7173');
    cylinder(sub,0,2.52,0,.33,.56,'#b6cdca');const part=box(sub,0,1.88,.10,1.25,.34,1.13,'#dce3e1');this.machines.push({part,base:1.88,id:eq.id});
    panel(sub,1.49,1.64,.48,color);
   } else if(model.tag==='manual'){
    for(const xx of [-1.25,1.25])for(const zz of [-.6,.6])box(sub,xx,.52,zz,.18,1.04,.18,NAVY);
    box(sub,0,1.12,0,3.15,.2,1.62,color);box(sub,0,1.25,0,3.2,.075,1.66,'#d6dfd9');
    box(sub,0,.56,-.22,2.72,.16,.99,'#758b88');box(sub,-.5,1.3,.13,.85,.15,.52,'#839a98');
    box(sub,.73,1.54,-.33,.44,.58,.42,NAVY);box(sub,0,1.78,-.73,2.82,.90,.12,color);
    for(let k=0;k<5;k++)box(sub,-.96+k*.4,1.84,-.64,.08,.38,.065,'#e3ddd0');
    const part=box(sub,.73,1.56,.1,.55,.15,.4,'#bbc9c4');this.machines.push({part,base:1.56,id:eq.id});panel(sub,-1.37,1.65,.34,color);
   } else {
    box(sub,0,.24,-.18,3.12,.48,1.86,NAVY);box(sub,0,1.31,-.26,3.02,2.23,1.60,color);
    box(sub,0,2.48,-.26,2.84,.14,1.44,'#c1d9d3');box(sub,-.36,1.58,.56,1.86,1.15,.14,'#31484e');box(sub,-.36,1.61,.64,1.62,.91,.04,'#58787b');
    box(sub,-.36,1.61,.68,.08,.92,.052,'#8aa7a6');
    box(sub,-.35,.93,.65,1.92,.20,.25,'#7c9394');box(sub,-.36,1.4,.725,.14,.29,.05,'#c9d3d0');
    const part=box(sub,.05,1.6,.72,.42,.35,.10,'#c5d2d1');this.machines.push({part,base:1.6,id:eq.id});
    panel(sub,1.12,1.65,.68,color);for(let i=0;i<5;i++)box(sub,1.52,.67+i*.14,-.32,.024,.046,.61,NAVY);
    if(model.tag==='automatizado')machineConveyor(sub,1.05,color);else{box(sub,0,.61,.81,2.4,.18,.46,'#8b9d9a');}
   }
   const running=machineStatus(s,eq)==='Produzindo';
   sphere(sub,1.3,model.tag==='manual'?1.5:2.65,-.5,.12,eq.status==='quebrado'?'#f47573':running?'#53e0af':eq.status==='manutencao'?'#ffd16a':'#879aa5');
   const status=machineStatus(s,eq);
   if(labels){label(this.tags,model.name,x,3.7,z,'#f5f8fa','#263f50',5.3);label(this.tags,`${Math.round(eq.integrity)}% · ${status}`,x,3.12,z,'#263f50','#edf3f4',5.3);}
  });
  const replay=withApproaches(sceneSchedule(s,f.flows),s);
  const blocks=floorObstacles(s);
  const activeIds=new Set(s.employees.map(e=>e.id));for(const id of this.positions.keys())if(!activeIds.has(id))this.positions.delete(id);
  s.employees.forEach((e,i)=>{const place=employeePlace(s,i);if(!place.working){this.positions.delete(e.id);return;}
   const old=oldActors.get(e.id);
   const origin:Point=this.positions.get(e.id)??(priorState?[-23,16]:place.point);
   const same=old&&old.station[0]===place.point[0]&&old.station[1]===place.point[1];
   const track=!newHour&&old&&(same||old.track.legs.some(leg=>leg.end>this.motionTime(this.elapsed)))?old.track:itinerary(s,replay,i,origin,blocks,newHour?0:this.motionTime(this.elapsed));
   if(old&&old.role===e.role){
     g.add(old.group);
     this.actors.push({...old,track,station:place.point,task:place.task,index:i});
     return;
   }
   const sub=new THREE.Group();
   sub.position.set(origin[0],0,origin[1]);
   sub.rotation.y=old?.group.rotation.y??0;
   g.add(sub);const character=getCachedModel('worker');
   const animatedMeshes=(names:string[])=>names.map(name=>character?.getObjectByName(name)).filter((part):part is THREE.Mesh=>part instanceof THREE.Mesh);
   const parts=character?{arms:animatedMeshes(['arm','arm_1']),legs:animatedMeshes(['leg','leg_1'])} : worker(sub,ROLE_COLORS[e.role]);
   if(character){sub.add(character);recolorModel(character,{role:e.role});}
   const paper=new THREE.Group();
   paper.position.set(0,1.02,.48);paper.rotation.x=-.86;paper.visible=false;sub.add(paper);
   box(paper,0,0,0,.56,.68,.045,'#fcf8df');
   const stripe=box(paper,0,.19,0,.57,.19,.058,'#087f76');
   for(const y of [0,-.1,-.2])box(paper,0,y,0,.36,.025,.05,'#405367');
   this.actors.push({paper,stripe,group:sub,arms:parts.arms,legs:parts.legs,track,station:place.point,role:e.role,task:place.task,index:i});const tag=label(sub,`${e.name} · ${roleModelName(e.role)}`,0,2,0);tag.userData.detail=true;tag.userData.crew=true;});

  this.arrivals=[];
  // Each bin is an explicitly aggregated lot; its count/height scales with stock.
  s.stock.forEach((line,i)=>{const [x,z]=stockPoint(i);const item=itemModel(line.itemId);const n=Math.min(12,Math.ceil(line.qty/(item.unit==='kg'?25:item.unit==='L'?10:20)));
   const incoming=replay.filter(e=>e.flow.kind==='recebimento'&&e.flow.itemId===line.itemId&&!e.partial).reverse();
   for(let j=0;j<n;j++){const bin=new THREE.Group();g.add(bin);
    const unitSize=item.unit==='kg'?25:item.unit==='L'?10:20;
    let threshold=line.qty;
    for(const entry of incoming){
      threshold-=entry.flow.qty;
      if(j*unitSize<threshold)break;
      const trips=tripCount(entry.flow,entry.partial);
      const trip=Math.min(trips-1,Math.floor((j*unitSize-threshold)*trips/entry.flow.qty));
      const fraction=trips===1 ? .75 : .12+(.81*trip+.63)/trips;
      this.arrivals.push({group:bin,time:entry.delay+fraction*entry.duration});
      break;
    }
    const xx=x-1.1+(j%3)*1.1,zz=z+(Math.floor(j/3)%2)*.6-.3,y=.77+Math.floor(j/6)*1.25;box(bin,xx,y,zz,.92,.69,.5,line.itemId==='aco-1020'?'#819bab':item.category==='suprimento'?'#7fa999':'#c39b67');if(line.itemId==='aco-1020'){for(let k=0;k<3;k++)box(bin,xx,y-.22+k*.2,zz+.26,.89,.02,.02,'#c2d1d7');}else{box(bin,xx,y+.35,zz,.10,.022,.51,'#e2cba3');box(bin,xx,y+.07,zz+.255,.22,.14,.025,'#f1eddb');}}
   if(labels)label(this.tags,`${item.name} · ${amount(line.qty)} ${item.unit}`,x,3.8,z,'#263f50','#fff3d8',7);
  });
  const pallets=expeditionPallets(s,f.pendingSales);
  const palletGroup=new THREE.Group();g.add(palletGroup);
  const bays=new Map<string,PalletPosition[]>();
  for(const p of pallets){const key=p.point.join(',');bays.set(key,[...(bays.get(key)??[]),p]);}
  for(const occupants of bays.values()){
   const {lot,point:[x,z]}=occupants[0],color=EXPEDITION_ZONES[lot.zone].color;
   box(palletGroup,x,.035,z,1.85,.025,1.85,'#c4d2d8');
   for(const xx of [x-.93,x+.93])box(palletGroup,xx,.06,z,.055,.025,1.85,color);
   for(const zz of [z-.93,z+.93])box(palletGroup,x,.06,zz,1.85,.025,.055,color);
  }
  for(const [zone,info] of Object.entries(EXPEDITION_ZONES)){
   const group=pallets.filter(p=>p.lot.zone===zone);if(!group.length)continue;
   const count=group.reduce((n,p)=>n+p.pallets,0);
   const front=Math.max(...group.map(p=>p.point[1])),row=group.filter(p=>p.point[1]===front);
   const x=row.reduce((n,p)=>n+p.point[0],0)/row.length;
   if(labels){const tag=label(this.tags,`${info.label} · ${count} ${count===1?'pallet':'pallets'}`,x,3.8,front+1.05,'#f6f8fa',info.color,6);tag.userData.detail=false;}
  }
  for(const position of pallets){
   stockedPallet(palletGroup,position);
   const {lot,point:[x,z],qty,pallets:count,level,overflowLots}=position;
   if(labels){
    const sku=s.products.find(p=>p.id===lot.productId)?.sku??lot.productId;
    label(this.tags,overflowLots?`Resumo · ${count} pallets · ${pieces(qty)} peças`:`${sku} · ${pieces(qty)} peças`,x,2.1+supportY(level),z,'#263f50','#edf3f4',3.6);
    label(this.tags,overflowLots?'Lotes separados · detalhes em Logística':`${lotName(lot)}${lot.client?` · ${lot.client}`:''}`,x,1.73+supportY(level),z,'#eef4f6','#35505e',3.6);
   }
  }
  mergeStatic(palletGroup);
  for(let i=0;i<s.laboratories;i++){const [x,z]=laboratoryPoint(s,i);workstation(g,x,z,'#68a5a5');}
  for(let i=0;i<Math.min(10,s.candidates.length);i++)box(g,-20.65,1.0+i*.025,10.3,.55,.02,.42,'#f1edda');

  const liveContracts=s.contracts.filter(c=>c.status==='ativo');for(let i=0;i<Math.min(10,liveContracts.length);i++)box(g,10.3,1+i*.025,10.3,.55,.02,.42,'#e7e3cf');
  if(labels){label(this.tags,`${s.candidates.length} currículos · ${s.employees.length} funcionários`,-17,2.7,11);label(this.tags,`${liveContracts.length} contratos · ${pieces(s.today.sold)} un. vendidas`,11,2.7,11);if(s.research)label(this.tags,`Pesquisa · ${s.research.daysDone} dias concluídos`,layout.researchX,2.2,layout.researchZ);}
  const transits=s.shipments.filter(sh=>sh.status==='em_transito'&&
    !s.movement?.partial?.some(t=>t.job==='recebimento'&&t.key===sh.id));
  for(const sh of transits){
   const span=Math.max(1,sh.arrivesAtHour-sh.departedAtHour);const progress=Math.max(0,Math.min(1,(s.hour-sh.departedAtHour)/span));const previous=Math.max(0,Math.min(1,(s.hour-1-sh.departedAtHour)/span));
   const sub=new THREE.Group();const lane=transits.indexOf(sh)%3;const route=(p:number)=>{const [x,z]=shipmentPosition(sh.kind,p,lane);return new THREE.Vector3(x,0,z);};
   const start=route(previous),end=route(progress);sub.position.copy(start);sub.rotation.y=Math.atan2(end.x-start.x,end.z-start.z);truck(sub,sh.kind==='recebimento'?'#d5a554':'#5c95c6');g.add(sub);this.routeVehicles.push({group:sub,start,end});
   if(labels)label(sub,`${amount(sh.qty)} ${sh.kind==='recebimento'&&!sh.itemId.startsWith('bem:')?itemModel(sh.itemId).unit:'un.'} · ${sh.arrivesAtHour<=s.hour?'Descarga pendente':(sh.arrivesAtHour-s.hour)+'h'}`,0,3.3,0,'#f4f8fb','#365268',7);
  }
  s.vehicles.filter(v=>v.status!=='em_rota').forEach((v,i)=>{const sub=new THREE.Group();sub.position.set(28.4+(i%2)*2.8,0,13+Math.floor(i/2)*4.8);truck(sub,v.status==='manutencao'?'#cf9b59':'#5c95c6');g.add(sub);});
  const night=!isDayShift(s.hour);this.hemisphere.intensity=night?1.15:1.65;this.sun.intensity=night?.85:2.2;this.sun.color.set(night?'#c3d9f5':'#fff4dc');
  this.scene.background=new THREE.Color(night?'#9caeb7':'#e5e8e4');
  if(newHour){this.motionTime=replayClock(this.actors.map(a=>a.track),replay);this.elapsed=0;clearGroup(this.cargo);this.moving=[];
   this.receivingTruck=undefined;
   for(const {flow,partial,delay,duration,fabrication} of replay){
     const sub=new THREE.Group(),figure=new THREE.Group();
     const receiving=flow.kind==='recebimento';
     const scale=receiving?1:.65+Math.min(1,Math.log10(1+flow.qty)/4);
     figure.scale.setScalar(scale);
     cargoFigure(figure,flow.cargo??(flow.kind==='material'||receiving?'insumo':'balcao'),flow.itemId);
     sub.add(figure);
     if(flow.kind==='material')materialCart(sub,figure);
     const line=flow.kind==='producao'&&fabrication>0?assembly(this.cargo,flow):undefined;
     if(line){pallet(sub,0,0);figure.position.y=.22;figure.scale.setScalar(1);}
     const trips=tripCount(flow,partial);
     const description=partial?'Descarga parcial':amount(flow.qty)+' '+flow.unit+(trips>1?' · '+trips+' viagens':'');
     const tag=label(sub,(flow.worker?flow.worker+' · ':'')+description,0,1.3,0,'#f6f9fa','#273f4f',3.5);
     tag.visible=labels;this.cargo.add(sub);
     let path;
     if(receiving){
       if(!this.receivingTruck){
         this.receivingTruck=new THREE.Group();truck(this.receivingTruck,'#d5a554');
         this.receivingTruck.rotation.y=-Math.PI/2;this.cargo.add(this.receivingTruck);
       }
       figure.position.y=.13;
       for(const z of [-.34,0,.34])box(sub,0,.07,z,1,.11,.21,'#b98550');
       const stock=s.stock.find(l=>l.itemId===flow.itemId);
       const upper=!!stock&&stock.qty>6*(flow.unit==='kg'?25:flow.unit==='L'?10:20);
       path=receivingPath(flow.to,upper,partial);
     }
     this.moving.push({group:sub,flow,delay,duration,tag,path,trips,partial,line,fabrication,figure});
   }
  }
  if(!this.unloading||!this.unloading.root.getObjectByName('cargo_slot')&&getCachedModel('vehicle:forklift')){
    this.unloading?.root.removeFromParent();
    this.unloading=createForkliftRig();this.forkliftLayer.add(this.unloading.root);
  }
  this.unloading.root.visible=s.forklifts?.gas!==false;
  this.tags.visible=labels;this.moving.forEach(m=>m.tag.visible=labels);
 }
 animate=(time:number)=>{
  if(this.disposed)return;this.raf=requestAnimationFrame(this.animate);const dt=this.lastTime?Math.min(.1,(time-this.lastTime)/1000):0;this.lastTime=time;
  const s=this.state;if(this.clock)this.elapsed=this.clock.progress(s?.hour??0);else if(s&&!s.paused&&!document.hidden)this.elapsed+=dt*s.speed*1000/TICK_MS;
  const p=this.motionTime(Math.min(1,this.elapsed));
  if(s){
   this.financial.animate(dt,s.paused,s.speed,document.hidden);
   for(const a of this.actors){
    const body=a.track.at(p),id=s.employees[a.index].id;
    a.group.position.set(body.point[0],body.height,body.point[1]);
    const turn=body.heading-a.group.rotation.y;
    a.group.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-22*dt));
    const step=Math.sin((s.hour+p)*96+a.index);
    const walking=body.mode==='walk'||body.mode==='cart'||body.mode==='lift';
    a.paper.visible=!!body.paper;
    if(body.paper)a.stripe.material=mat(({material:'#087f76',reserva:'#3458bf',recebimento:'#dc8323',venda:'#c63b60'})[body.paper]);
    const holding=!!body.paper||body.mode==='work'||body.mode==='cart'||body.mode==='lift'||body.mode==='drive';
    a.legs.forEach((leg,i)=>leg.rotation.x=body.mode==='drive'?-1.15:walking?step*.36*(i?1:-1):0);
    a.arms.forEach((arm,i)=>arm.rotation.x=holding?-.95:walking?step*.32*(i?-1:1):0);
    this.positions.set(id,body.point);
   }
   for(const machine of this.machines){
     if(machine.part&&machine.base!==undefined)machine.part.position.y=machine.base;
     if(machine.rotor&&this.frame?.runningIds.includes(machine.id))machine.rotor.rotation.y=p*Math.PI*8;
   }
   if(!s.paused)for(const vehicle of this.routeVehicles)vehicle.group.position.copy(vehicle.start).lerp(vehicle.end,p);
   for(const bin of this.arrivals)bin.group.visible=p>=bin.time;
   if(this.receivingTruck){
     this.receivingTruck.visible=this.moving.some(m=>m.partial&&p>=m.delay+m.duration);
     this.receivingTruck.position.set(-28.2,0,3);
   }
   if(this.unloading)updateForkliftRig(this.unloading,...parking,-Math.PI/2,.5,0);
   const activeLifts=new Set<string>();
   for(const m of this.moving){
    const phase=(p-m.delay)/m.duration;
    m.group.visible=false;
    if(m.line){
      const line=m.line;
      const progress=1+(p-m.delay)/m.fabrication;
      line.root.visible=progress>=0&&progress<1;
      if(line.root.visible){
        const a=assemblyPose(progress,m.flow.qty);
        const index=s.equipment.findIndex((eq,i)=>{
          const [x,z]=machinePoint(i,s);return x===m.flow.from[0]&&z===m.flow.from[1];
        });
        const eq=s.equipment[index];
        const machine=this.machines.find(v=>v.id===eq?.id);
        for(const actor of this.actors){
          if(!eq?.operators.includes(s.employees[actor.index]?.id)||actor.track.at(p).mode!=='work')continue;
          actor.group.rotation.y=Math.PI;
          actor.arms.forEach((arm,i)=>arm.rotation.x=-.9-.42*Math.sin(2*Math.PI*a.cycle+i*Math.PI));
        }
        const manual=eq&&equipmentModel(eq.modelId).tag==='manual';
        const press=eq?.modelId==='prensa-pm100';
        const height=manual?1.36:press?1.28:.88;
        const front=(manual||press) ? .45 : 1.08;
        if(machine?.part&&machine.base!==undefined)machine.part.position.y=machine.base-a.stroke*(press ? .34 : .12);
        line.blank.visible=a.active&&a.cycle<.58;
        line.blank.position.set(-1.58*(1-a.feed),height,front);
        line.output.visible=a.active&&a.cycle>=.58;
        const slot=a.finished;
        const y=.29+Math.floor(slot/9)*.14;
        line.output.position.set((line.px-.38+slot%3*.38)*a.exit,
          height+(y-height)*a.exit+.32*Math.sin(Math.PI*a.exit),
          front+(line.pz-.36+Math.floor(slot/3)%3*.36-front)*a.exit);
        line.pile.children.forEach((piece,i)=>piece.visible=i<a.finished&&a.packed<.55);
        line.wrapped.visible=a.packed>0;
        line.wrapped.scale.set(1,a.packed,1);
      }
    }
    if(phase<0||phase>=1)continue;
    const handler=this.actors.find(a=>s.employees[a.index]?.id===m.flow.employeeId);
    if(!handler)continue;
    if(m.path&&this.unloading&&this.receivingTruck){
      // Board once, stay seated between trips, then return to the post.
      const u=tripPhase(phase,m.trips);
      const pose=sampleReceiving(m.path,u);
      const lift=this.unloading;
      updateForkliftRig(lift,pose.x,pose.z,pose.yaw,.5,pose.distance);
      if(lift.mast)lift.mast.position.y=pose.lift-.06;
      const arrival=Math.max(0,1-phase/.09);
      const departure=m.partial?0:Math.max(0,(phase-.91)/.09);
      this.receivingTruck.visible=true;
      this.receivingTruck.position.set(-28.2-5*(arrival+departure),0,3);
      m.group.visible=pose.visible;
      m.group.position.set(pose.load[0]-5*arrival,pose.load[1],pose.load[2]);
      m.group.rotation.y=u<.24?-Math.PI/2:pose.yaw;
      continue;
    }

    if(m.flow.kind==='material'){
      const path=supplyRoute(m.flow.from,m.flow.to).map(([a,b])=>new THREE.Vector3(a,0,b));
      const returning=phase>.73;
      const q=returning?1-ease((phase-.73)/.21):ease((phase-.17)/.38);
      const point=along(path,q);
      const dir=along(path,Math.min(1,q+.01)).sub(along(path,Math.max(0,q-.01))).normalize();
      const yaw=Math.atan2(dir.x,dir.z);
      m.group.visible=true;m.group.position.copy(point);m.group.rotation.y=yaw;
      const unload=ease((phase-.55)/.18);
      m.figure.position.set(0,.32+.97*(1-ease((phase-.1)/.07))+.93*unload,.95*unload);
      m.figure.visible=phase<.73;
      m.tag.visible=this.labels&&!returning;
      continue;
    }
    const route=loadRoute(m.flow,!!m.line).map(([x,z])=>new THREE.Vector3(x,.15,z));
    const q=Math.min(1,Math.max(0,(phase-.18)/.64));
    const pos=along(route,q);
    m.group.visible=phase<.82;
    m.group.position.copy(pos);
    if(m.line)m.group.position.y=.15*ease(phase/.18);
    if(phase>=.18&&m.group.visible&&(m.flow.kind==='reserva'||m.flow.kind==='producao')){
      activeLifts.add('electric');
      this.forklifts.syncPosition('electric',handler.group.position.x,handler.group.position.z,handler.group.rotation.y,q,q*8);
    }
   }
   this.forklifts.retainOnly(activeLifts);
  }
  this.controls.update();this.layoutLabels();if(!document.hidden)this.renderer.render(this.scene,this.camera);
 };
 layoutLabels(){
  this.scene.updateMatrixWorld(true);this.camera.updateMatrixWorld(true);
  const h=this.host.clientHeight,w=this.host.clientWidth;const units=(this.camera.top-this.camera.bottom)/this.camera.zoom/Math.max(1,h);
  const used:{x:number;y:number;w:number;h:number}[]=[];const labels:THREE.Sprite[]=[];
  this.root.traverse(o=>{if(o instanceof THREE.Sprite)labels.push(o);});
  const priority=(tag:THREE.Sprite)=>tag.userData.quantityBadge?-4:tag.userData.financeNotice?-3:tag.userData.financeBalance?-2:tag.userData.dock?-1:Number(tag.userData.detail);
  labels.sort((a,b)=>priority(a)-priority(b));
  for(const tag of labels){
   const isCargo=tag.parent?.parent===this.cargo;
   if((this.frame?.focus&&!isCargo)||tag.userData.active===false){tag.visible=false;continue;}
   if(!this.labels||(tag.userData.detail&&!isCargo&&this.camera.zoom<1.45)){tag.visible=false;continue;}
   const width=tag.userData.pixelWidth??150,height=tag.userData.pixelHeight??24;tag.scale.set(width*units,height*units,1);
   const p=new THREE.Vector3().setFromMatrixPosition(tag.matrixWorld).project(this.camera);const x=(p.x+1)*w/2,y=(1-p.y)*h/2;
   if(p.z<-1||p.z>1||x+width/2<0||x-width/2>w||y<0||y>h){tag.visible=false;continue;}
   const overlaps=(xx:number,yy:number)=>used.some(r=>Math.abs(r.x-xx)<(r.w+width)/2+4&&Math.abs(r.y-yy)<(r.h+height)/2+2);
   let dx=0,dy=0;
   if(tag.userData.quantityBadge){
    const candidates=[[0,0]];
    for(let ring=1;ring<=3;ring++)for(const [xx,yy]of [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]])candidates.push([xx*ring*(width+6),yy*ring*(height+6)]);
    const place=candidates.find(([xx,yy])=>x+xx-width/2>=4&&x+xx+width/2<=w-4&&y+yy-height/2>=4&&y+yy+height/2<=h-4&&!overlaps(x+xx,y+yy));
    if(place)[dx,dy]=place;
    tag.center.set(.5-dx/width,.5+dy/height);tag.userData.screenOffsetX=dx;tag.userData.screenOffsetY=dy;
   }
   const overlap=overlaps(x+dx,y+dy);
   tag.visible=!overlap;if(!overlap)used.push({x:x+dx,y:y+dy,w:width,h:height});
  }
 }

 dispose(){this.forklifts.clear();this.metrics.dispose();this.financial.dispose();this.disposed=true;cancelAnimationFrame(this.raf);this.resizeObserver.disconnect();this.controls.dispose();const c=this.renderer.domElement;c.removeEventListener('pointerdown',this.pointerDown);c.removeEventListener('pointerup',this.pointerUp);c.removeEventListener('webglcontextlost',this.contextLost);clearGroup(this.dynamic);clearGroup(this.tags);clearGroup(this.cargo);clearGroup(this.forkliftLayer);this.fixed.traverse(o=>{if(o instanceof THREE.Mesh){if(o.userData.ownedGeometry||o.geometry instanceof THREE.PlaneGeometry)o.geometry.dispose();if((o.material as THREE.MeshBasicMaterial).map){(o.material as THREE.MeshBasicMaterial).map?.dispose();(o.material as THREE.Material).dispose();}}});this.pickables.forEach(p=>{p.geometry.dispose();(p.material as THREE.Material).dispose();});this.renderer.dispose();c.remove();}
}
function along(points:THREE.Vector3[],p:number){let total=0;const lengths=[];for(let i=1;i<points.length;i++){const len=points[i].distanceTo(points[i-1]);lengths.push(len);total+=len;}let dist=total*p;for(let i=0;i<lengths.length;i++){if(dist<=lengths[i]&&lengths[i]>0)return points[i].clone().lerp(points[i+1],dist/lengths[i]);dist-=lengths[i];}return points[points.length-1].clone();}

function roleModelName(role:string){return ({operador:'Operador',almoxarife:'Almoxarife',manutencao:'Manutenção',supervisor:'Supervisor',vendedor:'Vendas',pesquisador:'Pesquisa'}as Record<string,string>)[role]??role;}
