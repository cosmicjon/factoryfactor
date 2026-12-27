import {shortDate} from '../game/calendar'
import { metricNumber, type ChartSpec } from './metrics-model';

export function chartScale(chart: ChartSpec) {
  const values = chart.days.flatMap(day => day.values).filter((value): value is number => value !== null && Number.isFinite(value));
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const span = max - min || 1;
  const rough = span / 4, magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map(n => n * magnitude).find(n => n >= rough)!;
  return { min: Math.floor(min / step) * step, max: max === min ? 1 : Math.ceil(max / step) * step, step: max === min ? .25 : step };
}
const tickText = (value: number) => Math.abs(value) >= 1e6 ? `${metricNumber(value / 1e6)} mi` : Math.abs(value) >= 1000 ? `${metricNumber(value / 1000)} mil` : metricNumber(value);

/** One real chart renderer shared by the floor texture, compatibility view and
 * touch enlargement. No sample series, interpolation or invented history. */
export function drawChart(ctx: CanvasRenderingContext2D, width: number, height: number, chart: ChartSpec) {
  const scale = Math.max(1, Math.min(1.6, width / 640));
  const pad = 18 * scale, small = 12 * scale, font = 14 * scale;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#f5fafc'; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#b7cdd7'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, width - 2, height - 2);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${16 * scale}px sans-serif`; ctx.fillStyle = '#183f51';
  ctx.fillText(chart.title, pad, 26 * scale, width - pad * 2);
  ctx.font = `500 ${small}px sans-serif`; ctx.fillStyle = '#526e7b';
  ctx.fillText(`${chart.unit} · dia atual parcial`, pad, 49 * scale);
  let legendX = pad, legendY = 74 * scale;
  chart.series.forEach((series, index) => {
    ctx.font = `600 ${font}px sans-serif`;
    const space = ctx.measureText(series.label).width + 37 * scale;
    if (legendX + space > width - pad) { legendX = pad; legendY += 23 * scale; }
    ctx.strokeStyle = series.color; ctx.fillStyle = series.color; ctx.lineWidth = 3 * scale;
    ctx.beginPath(); ctx.moveTo(legendX, legendY); ctx.lineTo(legendX + 16 * scale, legendY); ctx.stroke();
    if (index === 1) ctx.fillRect(legendX + 5 * scale, legendY - 3 * scale, 6 * scale, 6 * scale);
    else { ctx.beginPath(); ctx.arc(legendX + 8 * scale, legendY, 3.5 * scale, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#294e5e'; ctx.fillText(series.label, legendX + 24 * scale, legendY);
    legendX += space;
  });
  const axis = chartScale(chart);
  const ticks: number[] = [];
  for (let value = axis.min; value <= axis.max + axis.step / 100; value += axis.step) ticks.push(Math.abs(value) < axis.step / 100 ? 0 : value);
  ctx.font = `500 ${small}px sans-serif`;
  const left = Math.max(45 * scale, ...ticks.map(value => ctx.measureText(tickText(value)).width + pad + 9 * scale));
  const top = legendY + 26 * scale, bottom = height - 50 * scale, right = width - pad;
  const y = (value: number) => bottom - (value - axis.min) / (axis.max - axis.min) * (bottom - top);
  const slot = (right - left) / Math.max(1, chart.days.length);
  const x = (index: number) => left + slot * (index + .5);
  // Highlight only the actual current partial day, never a synthetic future day.
  ctx.fillStyle = '#e8f1f5'; ctx.fillRect(right - slot, top, slot, bottom - top);
  for (const tick of ticks) {
    ctx.strokeStyle = tick === 0 ? '#7598a9' : '#d6e3e9'; ctx.lineWidth = tick === 0 ? 1.6 : 1;
    ctx.beginPath(); ctx.moveTo(left, y(tick)); ctx.lineTo(right, y(tick)); ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillStyle = '#526e7b'; ctx.fillText(tickText(tick), left - 8 * scale, y(tick));
  }
  ctx.textAlign = 'center';
  const step=Math.max(1,Math.ceil(52*scale/slot));
  chart.days.forEach((day,index)=>{
    const back=chart.days.length-1-index
    if(back%step===0)ctx.fillText(back?shortDate(day.day).slice(0,6):'Hoje',x(index),bottom+18*scale)
  });
  if (chart.kind === 'lines') {
    chart.series.forEach((series, seriesIndex) => {
      ctx.strokeStyle = series.color; ctx.fillStyle = series.color; ctx.lineWidth = 3 * scale;
      ctx.beginPath(); let started = false;
      chart.days.forEach((day, index) => {
        const value = day.values[seriesIndex];
        if (value === null) { started = false; return; }
        if (started) ctx.lineTo(x(index), y(value)); else ctx.moveTo(x(index), y(value));
        started = true;
      }); ctx.stroke();
      chart.days.forEach((day, index) => {
        const value = day.values[seriesIndex]; if (value === null) return;
        if (seriesIndex === 1) ctx.fillRect(x(index) - 3.5 * scale, y(value) - 3.5 * scale, 7 * scale, 7 * scale);
        else { ctx.beginPath(); ctx.arc(x(index), y(value), 4 * scale, 0, Math.PI * 2); ctx.fill(); }
      });
    });
  } else {
    const barWidth = Math.min(slot * .31, 34 * scale);
    chart.days.forEach((day, index) => day.values.forEach((value, seriesIndex) => {
      if (value === null || value === 0) return;
      ctx.fillStyle = value < 0 ? '#bf4e42' : chart.series[seriesIndex].color;
      const xx = x(index) + (seriesIndex - .5) * (barWidth + 3 * scale) - barWidth / 2;
      ctx.fillRect(xx, Math.min(y(value), y(0)), barWidth, Math.abs(y(value) - y(0)));
    }));
  }
  if (chart.days.every(day => day.values.every(value => value === null || value === 0))) {
    ctx.font = `600 ${font}px sans-serif`; ctx.fillStyle = '#526e7b';
    ctx.fillText(chart.days.every(day => day.values.every(value => value === null)) ? 'Sem registros no período' : 'Sem movimentação no período', (left + right) / 2, (top + bottom) / 2, right - left - 8);
  }
  ctx.font = `500 ${small}px sans-serif`; ctx.fillStyle = '#526e7b'; ctx.textAlign = 'right';
  ctx.fillText(`Dias ${chart.days[0].day}–${chart.days[chart.days.length - 1].day}`, right, height - 16 * scale);
}
