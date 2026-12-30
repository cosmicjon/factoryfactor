import {useState,useEffect} from 'react'
import {useAccount} from '../game/accountStore'
import {provider,currentTier,offers,access,type Tier} from '../game/licensing'
import {challenge} from '../game/ceo'
import {supabase} from '../lib/supabase'
export const online=Boolean(import.meta.env.VITE_SUPABASE_ANON_KEY && import.meta.env.VITE_SUPABASE_URL)
type Row={position:number;nickname:string;points:number}
import {protocol} from '../game/ranked'
export function BoltAccount({ranking=false,onRankReady}:{ranking?:boolean;onRankReady?:(owner:string)=>void}){
 const {account,signOut}=useAccount()
 const [info,set]=useState('')
 const [busy,wait]=useState(false)
 const [rows,list]=useState<Row[]>([])
 const [register,toggle]=useState(false)
 const [ready,enable]=useState(false)
 const [revision,refresh]=useState(0)
 const id=account.userId
 useEffect(()=>{
   let active=true
   enable(false);list([]);onRankReady?.('')
   if(!online||!id)return
   set('Consultando licença…')
   void (async()=>{
    const {data,error}=await supabase.rpc('ff_license_v51')
    if(!active)return
    if(error){set('Conta conectada. Consulta de licenças indisponível.');return}
    const tier:Tier=offers.find(o=>o.tier===data)?.tier??'Grátis'
    if(tier!==currentTier()){provider.read=()=>tier;refresh(n=>n+1)}
    set('Licença consultada · '+tier)
    if(!ranking&&tier==='Grátis'&&(location.hostname==='factoryfactor-deploy-cv3i.bolt.host'||import.meta.env.VITE_FF_CHECKOUT==='enabled')){
      const status=await supabase.functions.invoke('ff-license-checkout',{body:{op:'status'}})
      if(!active)return
      const live=!status.error&&status.data?.mode==='live'
      enable(live)
      if(!live)set('Vendas indisponíveis no momento.')
    }
    if(ranking&&access(tier).ranked){
     const rank=await supabase.functions.invoke('ff-rank',{body:{op:'status',protocol}})
     if(!active)return
     if(rank.error||rank.data?.protocol!==protocol){set('Servidor de partidas indisponível.');return}
     const reply=await supabase.rpc('ff_board_v51',{season:challenge.id})
     if(active){
       if(!reply.error)onRankReady?.(id)
       if(reply.error)set('Classificação indisponível.')
       else if(!reply.data?.length)set('Ainda não há resultados verificados.')
       else list(reply.data)
     }
    }
   })().catch(()=>{if(active)set('Sem conexão. Tente novamente.')})
   return ()=>{active=false}
 },[id,ranking,revision,onRankReady])
 if(!online)return null
 return <article className="ff-login">
 <h4>Conta FactoryFactor</h4>
 {id?<><p>{account.email}</p><button onClick={()=>refresh(n=>n+1)}>Atualizar</button>
 <button onClick={()=>{provider.read=()=>'Grátis';set('');void signOut()}}>Sair da conta</button></>:<form onSubmit={async e=>{
  e.preventDefault()
  const f=new FormData(e.currentTarget)
  const email=String(f.get('email')).trim(),password=String(f.get('password'))
  set('');wait(true)
  try{
   const reply=register?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password})
   if(reply.error)set(register?'Confira os dados de cadastro e tente novamente.':'Verifique e-mail, senha e confirmação da conta.')
   else if(!reply.data.session)set('Verifique seu e-mail para confirmar o cadastro.')
  }catch{set('Serviço indisponível. Tente novamente.')}finally{wait(false)}
 }}>
 <p>Entre para consultar licenças. O jogo grátis e os salvamentos locais continuam disponíveis sem conta.</p>
 <input required type="email" name="email" placeholder="E-mail" aria-label="E-mail" autoComplete="email"/>
 <input required type="password" name="password" minLength={8} placeholder="Senha · mínimo de 8 caracteres" aria-label="Senha" autoComplete={register?'new-password':'current-password'}/>
 <button disabled={busy}>{register?'Criar conta':'Entrar'}</button>
 <button type="button" onClick={()=>{toggle(!register);set('')}}>{register?'Já tenho conta':'Cadastrar'}</button>
 </form>}
 <p role="status">{info}</p>
 {id&&ranking&&rows.map(r=><p key={r.nickname}>{r.position}º · {r.nickname} · {r.points} pts</p>)}
 {id&&!ranking&&ready&&currentTier()==='Grátis'&&offers.map(o=>
 <button key={o.tier} disabled={busy} onClick={async()=>{
   wait(true)
   try{
    const {data,error}=await supabase.functions.invoke('ff-license-checkout',{body:{tier:o.tier}})
    if(error?.context?.status===409){set('Confira sua licença ou retome a mesma compra. Outra opção ficará disponível em até 36 minutos.');return}
    if(error||new URL(data.url).origin!=='https://checkout.stripe.com')throw Error()
    location.assign(data.url)
   }catch{set('Checkout indisponível. Tente novamente.')}finally{wait(false)}
 }}>Comprar {o.tier} · R$ {(o.cents/100).toFixed(2).replace('.',',')}</button>)}
 </article>
}
