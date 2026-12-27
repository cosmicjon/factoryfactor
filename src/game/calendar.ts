// Calendário do jogo.
//
// Antes o mundo só tinha "Dia 37" e hora. Isso funcionava enquanto a partida
// durava uma semana, mas empréstimo, entrada de acionista e projeto de produto
// falam em mês e ano — e "dia 412" não diz nada a ninguém.
//
// O calendário é comercial e regular de propósito: 30 dias por mês, 12 meses
// por ano. Assim o jogador consegue fazer conta de cabeça ("três meses são 90
// dias") sem precisar lembrar quantos dias tem fevereiro.

import { HOURS_PER_DAY } from './content';

export const DAYS_PER_MONTH = 30;
export const MONTHS_PER_YEAR = 12;
export const DAYS_PER_YEAR = DAYS_PER_MONTH * MONTHS_PER_YEAR;

export const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export const MONTH_SHORT = [
  'jan', 'fev', 'mar', 'abr', 'mai', 'jun',
  'jul', 'ago', 'set', 'out', 'nov', 'dez',
];

export const WEEKDAYS=['Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado','Domingo'];
export interface GameDate {
  weekday:string;
  /** Dia absoluto desde o começo da partida, começando em 1. */
  day: number;
  /** Ano da operação, começando em 1. */
  year: number;
  /** Mês 1-12. */
  month: number;
  monthName: string;
  monthShort: string;
  /** Dia dentro do mês, 1-30. */
  dayOfMonth: number;
}

/** Converte o dia absoluto da partida em ano, mês e dia do mês. */
export function gameDate(day: number): GameDate {
  const index = Math.max(0, Math.floor(day) - 1);
  const year = Math.floor(index / DAYS_PER_YEAR) + 1;
  const dayOfYear = index % DAYS_PER_YEAR;
  const month = Math.floor(dayOfYear / DAYS_PER_MONTH) + 1;
  const dayOfMonth = (dayOfYear % DAYS_PER_MONTH) + 1;
  return {
    weekday: WEEKDAYS[index % 7],
    day: Math.floor(day),
    year,
    month,
    monthName: MONTH_NAMES[month - 1],
    monthShort: MONTH_SHORT[month - 1],
    dayOfMonth,
  };
}

/** `12 de Março · Ano 2` — cabeçalho e documentos. */
export function dateLabel(day: number): string {
  const d = gameDate(day);
  return `${d.weekday}, ${d.dayOfMonth} de ${d.monthName} · Ano ${d.year}`;
}

/** `12/mar/A2` — versão curta para tabelas e listas apertadas. */
export function shortDate(day: number): string {
  const d = gameDate(day);
  return `${String(d.dayOfMonth).padStart(2, '0')}/${d.monthShort}/A${d.year}`;
}

/** Quantos meses cheios a fábrica já operou. Usado pelos gatilhos de prazo. */
export const monthsElapsed = (day: number): number =>
  Math.floor(Math.max(0, day - 1) / DAYS_PER_MONTH);

/** Quantos anos cheios a fábrica já operou. */
export const yearsElapsed = (day: number): number =>
  Math.floor(Math.max(0, day - 1) / DAYS_PER_YEAR);

/** Primeiro dia do mês a que o dia informado pertence. */
export const monthStart = (day: number): number =>
  Math.floor(Math.max(0, day - 1) / DAYS_PER_MONTH) * DAYS_PER_MONTH + 1;

/** Hora absoluta em que começa o dia informado. */
export const hourOfDayStart = (day: number): number => (day - 1) * HOURS_PER_DAY;

// Only historical event text. D1, D2 and D3 without an hour are dock identifiers.
export function eventDateText(text:string){
  return text.replace(/\b(0?[1-9]|1[0-2]):([0-5]\d) (AM|PM)\b/g,(_,h,m,period)=>clockTime(+h%12+(period==='PM'?12:0),+m))
    .replace(/\bD(\d+)\s*·\s*(\d{1,2})h\b/g,(_,day,h)=>shortDate(+day)+' · '+clockTime(+h))
    .replace(/\b[Dd]ia (\d+)\b/g,(_,day)=>shortDate(+day))
}
export function clockTime(hour:number,minutes=0){
  const h=Math.floor(hour)%24
  return String(h).padStart(2,'0')+':'+String(minutes).padStart(2,'0')
}
