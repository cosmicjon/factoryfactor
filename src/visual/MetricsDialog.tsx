import {shortDate} from '../game/calendar'
import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { GameState } from '../game/types';
import { drawChart } from './chart-drawing';
import { metricValue, sceneCharts, type ChartId } from './metrics-model';
import './metrics.css';

export function MetricsDialog({ state, selected, onSelect, onClose }: { state: GameState; selected: ChartId; onSelect: (id: ChartId) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const close = useRef(onClose); close.current = onClose;
  const charts = useMemo(() => sceneCharts(state), [state]);
  const chart = charts.find(chart => chart.id === selected)!;
  useEffect(() => {
    const prior = document.activeElement as HTMLElement | null; dialog.current?.focus();
    const handle = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close.current(); }
      if (event.key === 'Tab') {
        const buttons = dialog.current?.querySelectorAll<HTMLElement>('button, select, summary, [tabindex="0"]');
        if (!buttons?.length) return;
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', handle, true);
    return () => { window.removeEventListener('keydown', handle, true); prior?.focus(); };
  }, []);
  useEffect(() => {
    const element = canvas.current; if (!element) return;
    const render = () => {
      const width = element.clientWidth; if (!width) return;
      const height = width < 460 ? 325 : 400, ratio = Math.min(window.devicePixelRatio || 1, 2);
      element.width = Math.round(width * ratio); element.height = Math.round(height * ratio); element.style.height = `${height}px`;
      const ctx = element.getContext('2d')!; ctx.scale(ratio, ratio); drawChart(ctx, width, height, chart);
    };
    render(); const observer = new ResizeObserver(render); observer.observe(element);
    return () => observer.disconnect();
  }, [chart]);
  return createPortal(<div className="metrics-backdrop" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={dialog} className="metrics-dialog" role="dialog" aria-modal="true" aria-labelledby="metrics-title" tabIndex={-1}>
      <header><div><small>GRÁFICOS DA OPERAÇÃO</small><h2 id="metrics-title">{chart.title}</h2></div><button onClick={onClose} aria-label="Fechar gráficos"><X size={22}/></button></header>
      <label className="metrics-select">Gráfico<select value={selected} onChange={event => onSelect(event.target.value as ChartId)}>{charts.map(chart => <option key={chart.id} value={chart.id}>{chart.title}</option>)}</select></label>
      <canvas ref={canvas} className="metrics-canvas" role="img" aria-label={`${chart.title}: ${chart.series.map(series => series.label).join(' e ')}, de ${shortDate(chart.days[0].day)} a ${shortDate(chart.days[chart.days.length - 1].day)}. Valores disponíveis na tabela abaixo.`}/>
      <p className="metrics-note">{chart.note} O dia atual está em andamento.</p>
      <details className="metrics-values"><summary>Valores por dia</summary><div><table><thead><tr><th>Data</th>{chart.series.map(series => <th key={series.label}>{series.label}</th>)}</tr></thead><tbody>{chart.days.map((day, index) => <tr key={day.day}><th>{shortDate(day.day)}{index === chart.days.length - 1 ? ' · parcial' : ''}</th>{day.values.map((value, seriesIndex) => <td key={seriesIndex}>{metricValue(value, chart.unit)}</td>)}</tr>)}</tbody></table></div></details>
    </div>
  </div>, document.body);
}
