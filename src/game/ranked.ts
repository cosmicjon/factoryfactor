import {z} from 'zod'
import {groups} from './closing'
import {jobs} from './movement'
import {home,parts,plots} from './modular'
import {ROLE_MODELS,ITEM_MODELS} from './content'
import {DELEGATION_AREAS} from './delegation'
import {modes} from './kanban'
import {createSession,DEFAULT_SETTINGS} from '../visual/session-model'
import {initCareer} from './achievements'
import {challenge} from './ceo'
import {withStream} from './rng'
import {reducer,type GameAction} from './reducer'
import type {GameState} from './types'

export const protocol='ff-90-android-1'
export type Ticket={id:string;seed:number;owner:string;protocol:string}
export type Run=Ticket & {actions:GameAction[]}
export function startRanked(ticket:Ticket){
 if(ticket.protocol!==protocol)throw Error('Versão incompatível')
 const s=createSession('new',DEFAULT_SETTINGS)
 initCareer(s,'standard').runId=ticket.id
 s.ranked={...ticket,actions:[]}
 return s
}
const id=z.string().min(1).max(160).refine(x=>!Object.prototype.hasOwnProperty.call(Object.prototype,x)&&x!=='prototype')
const num=z.number().finite().min(0).max(1e8),integer=num.int(),bool=z.boolean()
const role=id.refine(x=>ROLE_MODELS.some(r=>r.roleId===x))
const itemId=id.refine(x=>ITEM_MODELS.some(i=>i.itemId===x))
const area=id.refine(x=>DELEGATION_AREAS.some(a=>a.id===x))
const qty=integer.positive().max(1000000)
const employeeId=id,equipmentId=id,productId=id,toolId=id,propertyId=id,modelId=id
const oneTwo=z.union([z.literal(1),z.literal(2)])
const shape:Record<string,z.ZodRawShape>={
 TICK:{},TOGGLE_PAUSE:{},SKIP_TO_MORNING:{},PICKUP_CLOSE:{hour:integer},
 SET_PERIOD:{group:id.refine(x=>Object.prototype.hasOwnProperty.call(groups,x)),period:integer.refine(n=>[7,15,30].includes(n))},
 SET_CASH_RESERVE:{value:num},SET_FORKLIFT:{kind:z.enum(['gas','electric']),enabled:bool},
 SET_MOVEMENT_LEAD:{job:id.refine(x=>Object.prototype.hasOwnProperty.call(jobs,x)),employeeId:z.union([id,z.literal('')])},
 SET_AUTO_PAUSE:{enabled:bool},SET_SPEED:{speed:integer.refine(n=>[1,2,4].includes(n))},
 INSPECT_EQUIPMENT:{equipmentId},ORDER_STOCK:{itemId,qty},SET_REORDER_POINT:{itemId,value:num},
 SET_AUTO_REORDER:{itemId,enabled:bool,qty:integer.optional()},MOVE_BAY:{index:integer,dest:integer},
 BUILD_PLAN:{cells:z.array(z.object({lot:id.refine(x=>x===home||plots.some(p=>p.propertyId===x)),i:integer.max(100),k:id.refine(x=>Object.prototype.hasOwnProperty.call(parts,x)),r:integer.max(360)}).strict()).max(200)},
 EXPAND_STORAGE:{racks:oneTwo.optional()},SEARCH_CANDIDATES:{channel:z.enum(['recepcao','campanha','agencia']),role:role.optional()},
 SET_KANBAN:{mode:z.enum(modes),quantity:integer,min:integer,max:integer},SPEECH_MODE:{mode:z.enum(['auto','off','icons'])},
 ASSESS:{id},TRAIN:{id},HIRE:{candidateId:id},FIRE:{employeeId},ASSIGN_OPERATOR:{employeeId,equipmentId:id.nullable()},
 SET_WAGE:{employeeId,wage:num.positive()},START_EQUIPMENT:{equipmentId},STOP_EQUIPMENT:{equipmentId},
 SET_EQUIPMENT_SPEED:{equipmentId,speed:num.min(.6).max(1.4)},SET_NIGHT_SHIFT:{equipmentId,enabled:bool},
 MAINTAIN_EQUIPMENT:{equipmentId},REMOVE_EQUIPMENT:{equipmentId,mode:z.enum(['sell','discard']),amount:num},
 BUY_EQUIPMENT:{modelId,bay:integer.max(100).optional()},BUY_TOOL:{modelId},INSTALL_TOOL:{toolId,equipmentId},
 UNINSTALL_TOOL:{toolId},REPLACE_TOOL:{toolId},SET_PRICE:{productId,price:num.min(1)},TOGGLE_PRODUCT:{productId},
 SET_STRATEGY:{patch:z.object({discount:num.max(.3),contractShare:num.max(1),positioning:z.enum(['custo','equilibrado','premium']),deliveryPriority:z.enum(['baixa','media','alta'])}).partial().strict()},
 REFRESH_CONTRACTS:{},ACCEPT_CONTRACT:{contractId:id,terms:z.object({unitsPerDelivery:qty,intervalDays:qty,qualityRequired:num.max(100)}).strict().optional()},
 SET_AREA_LEAD:{area,employeeId:z.union([id,z.literal('')])},SET_DELEGATION:{area,enabled:bool},
 BUY_VEHICLE:{},SERVICE_VEHICLE:{vehicleId:id},BUILD_LAB:{},START_RESEARCH:{techId:id},
 START_PRODUCT_PROJECT:{blueprintId:id},RENT_PROPERTY:{propertyId},BUY_PROPERTY:{propertyId},
 FINANCE_PROPERTY:{propertyId,termMonths:integer.positive().max(600)},RELEASE_PROPERTY:{unitId:id},
 TAKE_LOAN:{lenderId:id,principal:num.positive(),termMonths:integer.positive().max(600)},SETTLE_LOAN:{loanId:id},
 ACCEPT_INVESTOR:{investorId:id},SET_MARKETING_BUDGET:{value:num},START_CAMPAIGN:{campaignId:id},
 ENTER_MARKET:{marketId:id},START_INITIATIVE:{initiativeId:id},CREATE_MANUFACTURING_ORDER:{productId,quantity:qty},
 CANCEL_MANUFACTURING_ORDER:{id},SET_MANUFACTURING_MODE:{mode:z.enum(['automatico','ordens'])},
 DECIDE_OVERTIME:{approve:bool,hours:oneTwo},TOGGLE_DAY_OFF:{employeeId,weekday:integer.max(6)},
 SET_SHIFT:{employeeId,shift:z.enum(['comercial','intermediario','noturno'])},SET_BREAK:{employeeId,hours:oneTwo},
 CHANGE_ROLE:{employeeId,role},PROMOTE_EMPLOYEE:{employeeId}
}
const schemas=new Map(Object.entries(shape).map(([type,fields])=>[type,z.object({type:z.literal(type),...fields}).strict()]))
export function validate(input:unknown):GameAction{
 const action=schemas.get((input as GameAction)?.type)?.parse(input)
 if(!action)throw Error('Ação inválida')
 return action as GameAction
}
export const finished=(s:GameState)=>(s.career?.days.length??0)>=challenge.days
export function step(s:GameState,a:GameAction,index:number){
 const run=s.ranked!
 const base={...s,ranked:{...run,actions:[]}}
 const next=withStream(run.seed,index,()=>reducer(base,a))
 if(!Number.isFinite(next.cash)||next.hour<s.hour||next.hour>s.hour+1)throw Error('Estado inválido')
 if(finished(next))next.paused=true
 return next
}
export function play(s:GameState,a:GameAction){
 if(!s.ranked)return reducer(s,a)
 if(finished(s))return s
 const run=s.ranked
 try{
   const action=validate(a)
   const next=step(s,action,run.actions.length)
   return {...next,ranked:{...run,actions:[...run.actions,action]}}
 }catch{return s}
}
