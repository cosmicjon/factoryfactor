import type {Employee,Equipment,GameState} from './types'

export const shifts = {
  comercial:{name:'Horário comercial',start:8,end:18,breakAt:12},
  intermediario:{name:'Intermediário',start:15,end:1,breakAt:19},
  noturno:{name:'Noturno',start:23,end:7,breakAt:3},
} as const
export type Shift = keyof typeof shifts
export const shiftOf=(e:Employee)=>shifts[e.shift??'comercial']??shifts.comercial
export const shiftLength=(e:Employee)=>(shiftOf(e).end-shiftOf(e).start+24)%24
export const weekdayIndex=(hour:number)=>((Math.floor(hour/24)%7)+7)%7
export function shiftDay(e:Employee,hour:number){
  const {start,end}=shiftOf(e)
  return Math.floor(hour/24)+1-Number(start>end&&hour%24<end)
}
export const inShift=(e:Employee,hour:number)=>(hour%24-shiftOf(e).start+24)%24<shiftLength(e)
export function absent(e:Employee,hour:number){
  const day=shiftDay(e,hour)
  return e.retention?.absent===day||e.retention?.previousAbsence===day
}
export const dayOff=(e:Employee,hour:number)=>absent(e,hour)||
  !!e.daysOff?.includes(weekdayIndex((shiftDay(e,hour)-1)*24))
export const lunchHours=(e:Employee)=>e.breakHours??1
export const atLunch=(e:Employee,hour:number)=>!dayOff(e,hour)&&inShift(e,hour)&&
  (hour%24-shiftOf(e).breakAt+24)%24<lunchHours(e)
export const scheduled=(e:Employee,hour:number)=>inShift(e,hour)&&!dayOff(e,hour)&&!atLunch(e,hour)
export const onPost=(e:Employee,hour:number)=>scheduled(e,hour)&&!e.life?.pause&&!e.life?.training
export const regularHours=(e:Employee,hour:number)=>dayOff(e,hour)?0:shiftLength(e)-lunchHours(e)
export const staffedShift=(s:GameState)=>s.employees.some(e=>scheduled(e,s.hour))
export const commercial=(e:Employee)=>shiftOf(e)===shifts.comercial
// The legacy continuous-operation switch extends commercial shifts only.
export function machineWindow(s:GameState,eq:Equipment,hour:number,extra=false){
  const crew=s.employees.filter(e=>eq.operators.includes(e.id))
  if(!crew.length)return eq.nightShift||extra||(hour%24>=8&&hour%24<18)
  return crew.every(e=>scheduled(e,hour)||((eq.nightShift||extra)&&commercial(e)&&!dayOff(e,hour)&&!atLunch(e,hour)))
}
export function machineHours(s:GameState,eq:Equipment,from:number,end:number){
  let hours=0
  for(let h=from;h<end;h++)if(machineWindow(s,eq,h))hours++
  return hours
}
