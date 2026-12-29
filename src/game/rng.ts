// PRNG determinístico (mulberry32). Usar semente fixa deixa a base de candidatos
// e as propostas de contrato reproduzíveis entre sessões e testes.

export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T,>(rng: () => number, list: readonly T[]): T =>
  list[Math.floor(rng() * list.length) % list.length];

export const between = (rng: () => number, min: number, max: number): number =>
  min + rng() * (max - min);

export const intBetween = (rng: () => number, min: number, max: number): number =>
  Math.floor(between(rng, min, max + 1));

let idCounter = 0;
export const uid = (prefix: string): string => {
  if(stream)return [prefix,stream.prefix,++stream.counter].join("-")
  idCounter += 1;
  return `${prefix}-${idCounter.toString(36)}-${Date.now().toString(36).slice(-4)}`;
};

// Scope is synchronous and restored before the next simulation or React retry.
let stream: {draw:()=>number;prefix:string;counter:number}|undefined
export function withStream<T>(seed:number,step:number,run:()=>T):T{
  const before=stream
  stream={draw:makeRng((seed+Math.imul(step,0x9e3779b1))>>>0),prefix:step.toString(36),counter:0}
  try{return run()}finally{stream=before}
}
export const draw=()=>stream?stream.draw():Math.random()
