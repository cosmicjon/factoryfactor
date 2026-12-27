import type {Plan} from './accountStore'
export function entitlementsFor(plan:Plan,day:number,logado:boolean){
 return {plan,day,emJanelaLivre:day<30,podeControlarTempo:true,podeParticiparRanking:false,
  podeSalvarNaNuvem:plan==='assinante'&&logado,precisaConta:!logado,motivo:{tempo:null}}
}
