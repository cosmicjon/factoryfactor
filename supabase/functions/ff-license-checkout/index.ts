import Stripe from 'npm:stripe@17.7.0'
import {createClient} from 'npm:@supabase/supabase-js@2'
const origin='https://factoryfactor-deploy-cv3i.bolt.host'
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}
const error=(status:number)=>Response.json({error:'Checkout indisponível'},{status,headers:cors})
Deno.serve(async req=>{
 if(req.headers.get('origin')!==origin)return error(403)
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors})
 if(req.method!=='POST')return error(405)
 try{
  const token=req.headers.get('authorization')??''
  const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:token}}})
  const {data:{user}}=await client.auth.getUser(token.replace(/^Bearer /i,''))
  if(!user)return error(401)
  const current=await client.rpc('ff_license_v51')
  if(current.error||current.data!=='Grátis')return error(409)
  const {tier}=await req.json()
  const amount=tier==='Bronze'?199:tier==='Silver'?399:tier==='Gold'?599:0
  if(!amount)return error(400)
  const key=Deno.env.get('FF_STRIPE_KEY')
  if(!key||!key.startsWith('sk_live_')||!Deno.env.get('FF_STRIPE_SIGNING_SECRET')||Deno.env.get('FF_ENABLE_SALES')!=='yes')return error(503)
  const stripe=new Stripe(key,{httpClient:Stripe.createFetchHttpClient()})
  const order=await stripe.checkout.sessions.create({mode:'payment',payment_method_types:['card'],metadata:{owner:user.id,tier,game:'ff51'},
   line_items:[{quantity:1,price_data:{currency:'brl',unit_amount:amount,product_data:{name:'FactoryFactor · '+tier}}}],
   success_url:origin+'/?checkout=complete',cancel_url:origin+'/?checkout=cancelled'
  },{idempotencyKey:'ff51-'+user.id+'-'+tier+'-'+Math.floor(Date.now()/600000)})
  return Response.json({url:order.url},{headers:cors})
 }catch{return error(503)}
})
