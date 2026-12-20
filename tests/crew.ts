import type {Employee,RoleId} from '../src/game/types';
export function worker(role:RoleId='almoxarife',id:string=role):Employee{
  return {id,name:id,role,station:null,skill:80,morale:90,fatigue:0,wage:12,hiredDay:1,lowMoraleDays:0};
}
