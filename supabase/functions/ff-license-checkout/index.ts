import Stripe from 'npm:stripe@17.7.0'
import {createClient} from 'npm:@supabase/supabase-js@2'
import {sites,price,salesEnabled} from '../_shared/billing.ts'
Deno.serve(async req=>{
const origin=req.headers.get('origin')??''
if(!sites.has(origin))return new Response(null,{status:403})
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}
const error=(status:number)=>Response.json({error:'Checkout indisponível'},{status,headers:cors})

 if(req.method==='OPTIONS')return new Response('ok',{headers:cors})
 if(req.method!=='POST')return error(405)
 try{
  const token=req.headers.get('authorization')??''
  const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:token}}})
  const {data:{user}}=await client.auth.getUser(token.replace(/^Bearer /i,''))
  if(!user)return error(401)
  const current=await client.rpc('ff_license_v51')
  if(current.error||current.data!=='Grátis')return error(409)
  const body=await req.json()
  if(!body||typeof body!=='object'||Object.keys(body).length!==1)return error(400)
  const {tier}=body
  const amount=price(tier)
  if(!amount)return error(400)
  const key=Deno.env.get('FF_STRIPE_KEY')
  if(!key||!salesEnabled(Deno.env.get('FF_ENABLE_SALES'),key,Deno.env.get('FF_STRIPE_SIGNING_SECRET')))return error(503)
  const stripe=new Stripe(key,{httpClient:Stripe.createFetchHttpClient()})
  const order=await stripe.checkout.sessions.create({mode:'payment',payment_method_types:['card'],client_reference_id:user.id,metadata:{owner:user.id,tier,game:'ff51'},
   line_items:[{quantity:1,price_data:{currency:'brl',unit_amount:amount,product_data:{name:'FactoryFactor · '+tier}}}],
   success_url:origin+'/?checkout=complete',cancel_url:origin+'/?checkout=cancelled'
  },{idempotencyKey:'ff51-'+origin+'-'+user.id+'-'+tier+'-'+Math.floor(Date.now()/600000)})
  return Response.json({url:order.url},{headers:cors})
 }catch{return error(503)}
})
