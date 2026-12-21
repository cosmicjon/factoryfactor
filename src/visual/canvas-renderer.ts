import * as THREE from 'three';
/** CPU isometric fallback. It projects the very same scene and live entities;
 * it does not replace the factory with a decorative or pre-rendered image. */
export class CanvasSceneRenderer {
 domElement=document.createElement('canvas');ctx:CanvasRenderingContext2D;last=0;width=1;height=1;
 constructor(){const ctx=this.domElement.getContext('2d');if(!ctx)throw new Error('Canvas indisponível');this.ctx=ctx;}
 setSize(w:number,h:number){this.width=w;this.height=h;this.domElement.width=w;this.domElement.height=h;this.domElement.style.width=`${w}px`;this.domElement.style.height=`${h}px`;}
 dispose(){}
 render(scene:THREE.Scene,camera:THREE.Camera){
  const time=performance.now();if(time-this.last<65)return;this.last=time;
  const ctx=this.ctx,w=this.width,h=this.height;ctx.fillStyle=(scene.background as THREE.Color)?.getStyle()??'#e5e8e4';ctx.fillRect(0,0,w,h);
  scene.updateMatrixWorld();camera.updateMatrixWorld();
  const view=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  type Paint={points:number[];depth:number;layer:number;elevation?:number;color?:string;canvas?:HTMLCanvasElement};
  const polygons:Paint[]=[];const shadows:number[][]=[];const labels:{sprite:THREE.Sprite;p:THREE.Vector3}[]=[];
  const p1=new THREE.Vector3(),p2=new THREE.Vector3(),p3=new THREE.Vector3(),normal=new THREE.Vector3(),edge=new THREE.Vector3();
  const light=new THREE.Vector3(-.4,.9,-.3).normalize();
  scene.traverseVisible(o=>{
   if(o instanceof THREE.Sprite){labels.push({sprite:o,p:new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(view)});return;}
   if(!(o instanceof THREE.Mesh)||Array.isArray(o.material)||!o.material.visible)return;
   if(o.userData.surfaceCanvas){
    const sw=o.userData.surfaceWidth/2,sh=o.userData.surfaceHeight/2;
    const corners=[new THREE.Vector3(-sw,sh,0),new THREE.Vector3(sw,sh,0),new THREE.Vector3(-sw,-sh,0)].map(p=>p.applyMatrix4(o.matrixWorld).applyMatrix4(view));
    if(corners.every(p=>p.z>=-1&&p.z<=1))polygons.push({points:corners.flatMap(p=>[(p.x+1)*w/2,(1-p.y)*h/2]),depth:corners.reduce((s,p)=>s+p.z,0)/3,layer:1,canvas:o.userData.surfaceCanvas});
    return;
   }
   if(o.material.transparent)return;
   const material=o.material as THREE.MeshLambertMaterial;const pos=o.geometry.getAttribute('position');if(!pos)return;const ix=o.geometry.index;
   const count=ix?ix.count:pos.count;const transformed:THREE.Vector3[]=[];
   for(let i=0;i<pos.count;i++)transformed.push(new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld));
   for(let i=0;i<count;i+=3){
    p1.copy(transformed[ix?ix.getX(i):i]);p2.copy(transformed[ix?ix.getX(i+1):i+1]);p3.copy(transformed[ix?ix.getX(i+2):i+2]);
    const elevation=Math.max(p1.y,p2.y,p3.y),layer=elevation<=.081?0:2;
    normal.subVectors(p2,p1).cross(edge.subVectors(p3,p1)).normalize();const shade=.62+Math.max(0,normal.dot(light))*.38;
    // Project upward-facing surfaces onto the concrete using the same sun
    // direction as WebGL. The union is filled once to avoid stacked opacity.
    if(elevation>.25&&normal.y>.3){const shadow=[p1,p2,p3].map(v=>new THREE.Vector3(v.x+v.y*.55,.035,v.z+v.y*.45).applyMatrix4(view));shadows.push(shadow.flatMap(p=>[(p.x+1)*w/2,(1-p.y)*h/2]));}
    p1.applyMatrix4(view);p2.applyMatrix4(view);p3.applyMatrix4(view);
    if(p1.z< -1||p1.z>1)continue;
    // Match WebGL face culling. Hidden undersides otherwise paint large dark
    // triangles over the floor when the camera looks down almost vertically.
    const facing=(p2.x-p1.x)*(p3.y-p1.y)-(p2.y-p1.y)*(p3.x-p1.x);
    if(material.side===THREE.FrontSide&&facing<=0||material.side===THREE.BackSide&&facing>=0)continue;
    const color=material.color.clone().multiplyScalar(shade).getStyle();
    polygons.push({points:[(p1.x+1)*w/2,(1-p1.y)*h/2,(p2.x+1)*w/2,(1-p2.y)*h/2,(p3.x+1)*w/2,(1-p3.y)*h/2],depth:(p1.z+p2.z+p3.z)/3,color,layer,elevation});
   }
  });
  // Floor charts are painted after ground triangles and before people/objects.
  // Orthographic projection maps each chart to a parallelogram, including rotation.
  polygons.sort((a,b)=>a.layer-b.layer||(a.layer===0?(a.elevation??0)-(b.elevation??0):0)||b.depth-a.depth);
  let shadowsDrawn=false;
  for(const poly of polygons){const p=poly.points;
   if(poly.layer===2&&!shadowsDrawn){shadowsDrawn=true;ctx.save();ctx.fillStyle='rgba(50,65,65,.18)';ctx.beginPath();for(const p of shadows){ctx.moveTo(p[0],p[1]);ctx.lineTo(p[2],p[3]);ctx.lineTo(p[4],p[5]);ctx.closePath();}ctx.fill();ctx.restore();}
   if(poly.canvas){const source=poly.canvas;ctx.save();ctx.transform((p[2]-p[0])/source.width,(p[3]-p[1])/source.width,(p[4]-p[0])/source.height,(p[5]-p[1])/source.height,p[0],p[1]);ctx.drawImage(source,0,0);ctx.restore();continue;}
   ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(p[2],p[3]);ctx.lineTo(p[4],p[5]);ctx.closePath();ctx.fillStyle=poly.color!;ctx.fill();}
  for(const {sprite,p}of labels){if(p.z<-1||p.z>1)continue;const x=(p.x+1)*w/2+(sprite.userData.screenOffsetX??0),y=(1-p.y)*h/2+(sprite.userData.screenOffsetY??0);
   if(sprite.userData.spriteCanvas){const width=sprite.userData.pixelWidth,height=sprite.userData.pixelHeight;ctx.drawImage(sprite.userData.spriteCanvas,x-width/2,y-height/2,width,height);continue;}
   const text=sprite.userData.label;if(!text)continue;ctx.font='600 12px sans-serif';const width=Math.min(ctx.measureText(text).width+18,w-10);ctx.fillStyle=sprite.userData.labelBg;ctx.beginPath();ctx.roundRect(x-width/2,y-12,width,24,5);ctx.fill();ctx.fillStyle=sprite.userData.labelColor;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y,width-10);}
 }
}
