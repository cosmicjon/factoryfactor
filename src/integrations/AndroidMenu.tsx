import {ManagementRadar} from '../components/ManagementRadar'
import {useEffect,useRef,useState} from 'react'
import {Capacitor} from '@capacitor/core'
import {Trophy,Download,ChevronRight} from 'lucide-react'
import {BoltAccount,online} from './BoltAccount'
import {supabase} from '../lib/supabase'
import {useAccount} from '../game/accountStore'
import {finished,protocol,type Ticket,type Run} from '../game/ranked'
import type {GameState} from '../game/types'

const rankOnline=online&&(import.meta.env.VITE_FF_RANK==="enabled"||location.hostname==='factoryfactor-deploy-cv3i.bolt.host')
const native=Capacitor.getPlatform()==='android'
const manifest=import.meta.env.VITE_FF_ANDROID_MANIFEST || (!native&&location.protocol==='https:'?location.origin+'/android/latest.json':'')
const build=1
type Release={url:string;code:number;version:string;bytes:number;sha256:string;notes:string}
function DownloadOption(){
 const [release,set]=useState<Release|undefined>(()=>
   location.hostname==='factoryfactor-deploy-cv3i.bolt.host'?{
  "version": "0.1.0 · preview",
  "code": 1,
  "url": "https://factoryfactor-live.cosmicjon.chatgpt.site/android/FactoryFactor-0.1.0-preview.apk",
  "bytes": 4039190,
  "sha256": "f695ebd98f99961e5a8cd33919778b3bb31a9eca93955396a1732268f87b44b3",
  "fingerprint": "93c94a36d9ccc060b3166d339212d40093e3ebf59b39a7828a6602bb11f2c809",
  "notes": "Versão de teste para jogar offline, assinada com chave de desenvolvimento. O progresso fica neste aparelho. Compras e ranking oficial indisponíveis."
}:undefined)
 useEffect(()=>{
   if(!manifest)return
   const abort=new AbortController()
   void (async()=>{
     const source=new URL(manifest)
     if(source.protocol!=='https:')return
     const response=await fetch(source,{signal:abort.signal,cache:'no-store',redirect:'error'})
     if(!response.ok)return
     const r:Release=await response.json(),url=new URL(r.url,source)
     if(url.origin!==source.origin||!url.pathname.endsWith('.apk')||!Number.isSafeInteger(r.code)||
       !/^[0-9a-f]{64}$/.test(r.sha256)||!(r.bytes>0)||typeof r.version!=='string'||typeof r.notes!=='string')return
     set({...r,url:url.href})
   })().catch(()=>{})
   return ()=>abort.abort()
 },[])
 if(!release||(native&&release.code<=build))return null
 return <details className="apk-link"><summary><Download size={18}/>{native?'Atualizar':'Baixar para Android'} · {release.version}</summary>
 <p>{release.notes}</p><p>Abra o APK no Android e autorize a instalação pelo navegador se solicitado.</p>
 <a href={release.url} target="_blank" rel="noopener noreferrer" download>Baixar APK · {(release.bytes/1048576).toFixed(1)} MB</a>
 <small>SHA-256 · {release.sha256}</small></details>
}

async function api(body:object){
 const {data,error}=await supabase.functions.invoke('ff-rank',{body:{...body,protocol}})
 if(error||!data)throw Error(error?.context?.status===403?'O desafio exige licença Silver ou Gold.':
   error?.context?.status===422?'Histórico recusado. Resultado fora do ranking.':'Servidor indisponível. Tente novamente mais tarde.')
 return data
}
const pending=new Map<string,Promise<string>>()
function sync(run:Run):Promise<string>{
 const task=pending.get(run.id)
 if(task)return task.then(()=>sync(run))
 const work=(async()=>{
   const {data}=await supabase.auth.getSession()
   if(data.session?.user.id!==run.owner)throw Error('Entre na conta que iniciou o desafio.')
   let confirmed=-1
   while(confirmed<run.actions.length){
     const reply=await api({op:'sync',id:run.id,actions:run.actions})
     if(!Number.isInteger(reply.seq)||reply.seq<=confirmed||reply.seq>run.actions.length)throw Error('Histórico em conflito.')
     confirmed=reply.seq
     if(Number.isInteger(reply.points))return 'Classificação confirmada · '+reply.points+' pontos'
   }
   return 'Ações validadas · '+confirmed
 })().finally(()=>pending.delete(run.id))
 pending.set(run.id,work)
 return work
}
export function useRankSync(s:GameState){
 const done=finished(s),run=s.ranked
 const batch=Math.floor((run?.actions.length??0)/24)
 const latest=useRef(run)
 latest.current=run
 useEffect(()=>{
   if(!rankOnline||!run)return
   const send=()=>{if(latest.current&&navigator.onLine)void sync(latest.current).catch(()=>{})}
   send()
   window.addEventListener('online',send)
   const timer=setInterval(send,90000)
   return ()=>{window.removeEventListener('online',send);clearInterval(timer)}
 },[batch,done,run?.id])
}
export function AndroidMenu({state,canContinue,start}:{state:GameState;canContinue:boolean;start:(ticket:Ticket)=>boolean}){
 const [verified,setVerified]=useState('')
 const dialog=useRef<HTMLDialogElement>(null)
 const {account}=useAccount()
 const [busy,wait]=useState(false),[message,set]=useState('')
 async function runTask(task:()=>Promise<string>){
   wait(true)
   try{set(await task())}catch(e){set(e instanceof Error?e.message:'Falha de conexão.')}finally{wait(false)}
 }
 return <>
 <button onClick={()=>dialog.current?.showModal()}><Trophy size={21}/><span>Ranking de CEOs<small>{state.ranked?finished(state)?'90 dias concluídos · Verificar resultado':'Desafio em andamento · Sincronizar':rankOnline?"Consultar acesso · Silver e Gold":"90 dias · Em preparação"}</small></span><ChevronRight size={19}/></button>
 <DownloadOption/>
 <dialog ref={dialog} className="new-game-confirm rank-dialog" onCancel={e=>{if(busy)e.preventDefault()}}>
 <h2>Ranking de CEOs</h2>
 <ManagementRadar state={state}/>
 <p>Comece online. Durante a partida você pode jogar sem conexão. Volte a este menu para confirmar o resultado antes de trocar de fábrica.</p>
 {rankOnline?<BoltAccount ranking onRankReady={setVerified}/>:<p>Serviço indisponível nesta versão. O modo livre funciona offline.</p>}
 {rankOnline&&account.userId&&verified===account.userId&&<>
 {state.ranked&&<button disabled={busy} onClick={()=>runTask(()=>sync(state.ranked!))}>Sincronizar partida</button>}
 <button disabled={busy} onClick={()=>runTask(async()=>{
   if(canContinue&&!confirm('Substituir a partida atual? O progresso ainda não enviado ficará fora do ranking.'))return ''
   const ticket=await api({op:'start'})
   if(ticket.owner!==account.userId||!ticket.id||ticket.protocol!==protocol||!Number.isInteger(ticket.seed)||!start(ticket))throw Error('Não foi possível iniciar o desafio.')
   return ''
 })}>Iniciar desafio</button></>}
 <p role="status">{busy?'Consultando servidor…':message}</p>
 <button disabled={busy} onClick={()=>dialog.current?.close()}>Voltar</button>
 </dialog></>
}
