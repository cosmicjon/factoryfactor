import * as THREE from 'three';
import type { GameState } from '../game/types';
import type { Frame } from './model';
import { drawChart } from './chart-drawing';
import { quantityCards, sceneCharts, type ChartId, type ChartSpec, type QuantityCard } from './metrics-model';

export const CHART_AREAS: { id: ChartId; x: number; z: number; width: number; depth: number }[] = [
  { id: 'profit', x: -3, z: 13.7, width: 11.2, depth: 3.65 },
  { id: 'sales', x: 11, z: 13.7, width: 11.2, depth: 3.65 },
  { id: 'cash', x: 21.8, z: 12.1, width: 8, depth: 7.25 },
];

export class MetricsScene {
  root = new THREE.Group(); quantities = new THREE.Group();
  chartMeshes: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private chartsKey = ''; private quantitiesKey = '';
  constructor() { this.root.add(this.quantities); }
  update(state: GameState, frame: Frame) {
    const charts = sceneCharts(state), cards = quantityCards(state, frame);
    const chartKey = JSON.stringify(charts), quantityKey = JSON.stringify(cards);
    if (chartKey !== this.chartsKey) { this.chartsKey = chartKey; charts.forEach(chart => this.paintChart(chart)); }
    if (quantityKey !== this.quantitiesKey) { this.quantitiesKey = quantityKey; this.clearQuantities(); cards.forEach(card => this.addQuantity(card)); }
  }
  private paintChart(chart: ChartSpec) {
    const area = CHART_AREAS.find(area => area.id === chart.id)!;
    let mesh = this.chartMeshes.find(mesh => mesh.userData.chartId === chart.id);
    if (!mesh) {
      const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = chart.id === 'cash' ? 880 : 480;
      const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(area.width, area.depth), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
      mesh.position.set(area.x, .085, area.z); mesh.rotation.x = -Math.PI / 2;
      mesh.userData = { chartId: chart.id, surfaceCanvas: canvas, surfaceWidth: area.width, surfaceHeight: area.depth };
      this.chartMeshes.push(mesh); this.root.add(mesh);
    }
    const canvas = mesh.userData.surfaceCanvas as HTMLCanvasElement;
    drawChart(canvas.getContext('2d')!, canvas.width, canvas.height, chart);
    const ctx = canvas.getContext('2d')!; ctx.font = '500 19px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#526e7b';
    ctx.fillText('Toque para ampliar', 29, canvas.height - 26);
    mesh.material.map!.needsUpdate = true;
  }
  private addQuantity(card: QuantityCard) {
    // Compact status markers preserve all quantities, but leave the physical
    // pallets, workers and machines visible in the overview.
    const canvas = document.createElement('canvas');
    const width = 144, height = 26 + card.lines.length * 15;
    canvas.width = width * 2; canvas.height = height * 2;
    const ctx = canvas.getContext('2d')!; ctx.scale(2, 2);
    ctx.shadowColor = 'rgba(45,65,61,.20)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#fafcf9';ctx.beginPath();ctx.roundRect(3,2,width-6,height-5,6);ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = card.color;ctx.beginPath();ctx.roundRect(9,9,5,height-20,2);ctx.fill();
    ctx.textAlign='left';ctx.textBaseline='middle';ctx.font='650 10px system-ui,sans-serif';ctx.fillText(card.title,20,12,width-26);
    ctx.fillStyle='#283d3d';ctx.font='650 13px system-ui,sans-serif';
    card.lines.forEach((line,index)=>{ctx.font=card.lines.length===1?'650 11px system-ui,sans-serif':'650 13px system-ui,sans-serif';ctx.fillText(card.lines.length===1?line+' · '+card.caption:line,20,25+index*15,width-26);});
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, depthWrite: false }));
    sprite.position.set(...card.position); sprite.renderOrder = 6;
    sprite.userData = { quantityBadge:true,cardId:card.id,spriteCanvas:canvas,pixelWidth:width,pixelHeight:height,detail:false };
    this.quantities.add(sprite);
  }
  private clearQuantities() {
    this.quantities.traverse(object => { if (object instanceof THREE.Sprite) { object.material.map?.dispose(); object.material.dispose(); } }); this.quantities.clear();
  }
  dispose() {
    this.clearQuantities(); this.chartMeshes.forEach(mesh => { mesh.material.map?.dispose(); mesh.material.dispose(); mesh.geometry.dispose(); });
    this.chartMeshes = []; this.root.clear();
  }
}
