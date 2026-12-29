import { seed } from './attributes';

export type Sample = {
  hour: number; count: number; defects: number; scrap: number; quality: number;
  cep: boolean;
};
export type ProcessLog = {
  inspected: number; rejected: number; scrap: number; recovered: number;
  history: Sample[];
};
export const pending = (log?: ProcessLog) => log ? log.rejected - log.scrap - log.recovered : 0;

export function route(sku: string) {
  if (/^(MDA|BOB)/.test(sku)) return ['Preparação', 'Montagem elétrica', 'Teste funcional'];
  if (/^(GAB|CXP|PNC)/.test(sku)) return ['Corte', 'Conformação', 'Montagem'];
  if (/^(SUP|PEL|PLM)/.test(sku)) return ['Corte', 'Usinagem', 'Acabamento'];
  return ['Corte', 'Usinagem', 'Montagem'];
}

// A batch may be resized by the scheduler. Preview it without advancing the game RNG.
export function inspectBatch(key: string, hour: number, count: number, quality: number, cep: boolean): Sample {
  let bits = seed(key + '|' + hour) || 1;
  function draw() {
    bits ^= bits << 13;
    bits ^= bits >>> 17;
    bits ^= bits << 5;
    return (bits >>> 0) / 4294967296;
  }
  const risk = Math.pow((100 - quality) / 100, 2) * (cep ? .22 : .4);
  let defects = 0, scrap = 0;
  for (let i = 0; i < count; i++) {
    if (draw() >= risk) continue;
    defects++;
    if (draw() < (cep ? .15 : .3)) scrap++;
  }
  return { hour, count, defects, scrap, quality, cep };
}

// Variable subgroup p-chart. Exclude the current observation and pre-CEP runs.
export function limits(previous: Sample[], sample: Sample) {
  const base = previous.filter(s => s.cep).slice(-12);
  if (!sample.cep || base.length < 5) return null;
  const mean = base.reduce((n,s) => n + s.defects, 0) / base.reduce((n,s) => n + s.count, 0);
  const span = 3 * Math.sqrt(mean * (1 - mean) / sample.count);
  const low = Math.max(0, mean - span), high = Math.min(1, mean + span);
  const value = sample.defects / sample.count;
  return { mean, low, high, outside: value > high || value < low };
}

export function recordBatch(log: ProcessLog, sample: Sample) {
  const limit = limits(log.history, sample);
  log.inspected += sample.count;
  log.rejected += sample.defects;
  log.scrap += sample.scrap;
  log.history = [...log.history.slice(-23), sample];
  return limit;
}
