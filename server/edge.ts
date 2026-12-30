import {createClient} from '@supabase/supabase-js'
import {request,advance} from './replay'
import {startRanked,protocol} from '../src/game/ranked'
import {challenge} from '../src/game/ceo'

const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
 {auth:{persistSession:false,autoRefreshToken:false}})
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type',
 'Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const send=(body:object,status=200)=>Response.json(body,{status,headers})
Deno.serve(async (req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST')return send({},405)
 const auth=req.headers.get('authorization')
 if(!auth?.startsWith('Bearer '))return send({},401)
 const {data:{user},error}=await db.auth.getUser(auth.slice(7))
 if(error||!user)return send({},401)
 const owner=user.id
 const license=await db.from('ff_purchases_v51').select('tier').eq('owner',owner)
   .eq('revoked',false).in('tier',['Silver','Gold']).limit(1)
 if(license.error)return send({},503)
 if(!license.data.length)return send({},403)
 const raw=await req.text()
 if(raw.length>1500000)return send({},413)
 try{
   const body=JSON.parse(raw)
   if(body?.op==='status'&&body.protocol===protocol){
     const check=await db.from('ff_runs').select('id').limit(0)
     return check.error?send({},503):send({protocol})
   }
   const input=request.parse(body)
   if(input.op==='start'){
     const ticket={owner,id:crypto.randomUUID(),seed:crypto.getRandomValues(new Uint32Array(1))[0],protocol}
     const {error}=await db.from('ff_runs').insert({owner,id:ticket.id,state:startRanked(ticket)})
     return error?send({},409):send(ticket)
   }
   const {data:row,error}=await db.from('ff_runs').select('*').eq('owner',owner).eq('id',input.id).single()
   if(error||!row)return send({},404)
   const next=await advance(row,owner,input.actions,license.data[0].tier)
   if(next.seq!==row.seq){
     const {data,error}=await db.rpc('ff_commit_run',{p_id:row.id,p_owner:owner,p_old:row.seq,
       p_seq:next.seq,p_digest:next.digest,p_state:next.state,p_points:next.points,p_season:challenge.id})
     if(error||!data)return send({},409)
   }
   return send({seq:next.seq,points:next.points})
 }catch{return send({},422)}
})
