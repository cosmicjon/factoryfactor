import Stripe from 'npm:stripe@17.7.0'
import {createClient} from 'npm:@supabase/supabase-js@2'
import {price} from '../_shared/billing.ts'
Deno.serve(async req=>{
 if(req.method!=='POST')return new Response(null,{status:405})
 const key=Deno.env.get('FF_STRIPE_KEY'),secret=Deno.env.get('FF_STRIPE_SIGNING_SECRET')
 if(!key||!secret)return new Response(null,{status:503})
 const stripe=new Stripe(key,{httpClient:Stripe.createFetchHttpClient()})
 let event:Stripe.Event
 try{
  event=await stripe.webhooks.constructEventAsync(await req.text(),req.headers.get('stripe-signature')??'',secret,undefined,Stripe.createSubtleCryptoProvider())
 }catch{return new Response(null,{status:400})}
 if(!event.livemode)return new Response('test event received')
 if(!key.startsWith('sk_live_'))return new Response(null,{status:403})
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
 try{
  if(event.type==='charge.refunded'||event.type==='charge.dispute.created'){
   const payment=event.data.object.payment_intent
   if(typeof payment==='string'){
    const {error}=await db.from('ff_purchases_v51').update({revoked:true}).eq('payment',payment)
    if(error)throw error
   }
  }else if(event.type==='checkout.session.completed'){
   const s=event.data.object,m=s.metadata
   if(m?.game!=='ff51'||s.mode!=='payment'||s.payment_status!=='paid'||s.currency!=='brl'||typeof s.payment_intent!=='string')return new Response('ignored')
   const amount=price(m.tier)
   if(!amount||s.amount_total!==amount||!m.owner||s.client_reference_id!==m.owner)return new Response('ignored')
   const charge=(await stripe.charges.list({payment_intent:s.payment_intent,limit:10})).data.find(c=>c.paid)
   if(!charge)return new Response(null,{status:503})
   if(charge.amount!==amount||charge.currency!=='brl'||!charge.captured||charge.amount_refunded||charge.disputed)return new Response('ignored')
   const {error}=await db.from('ff_purchases_v51').upsert({payment:s.payment_intent,owner:m.owner,tier:m.tier},{onConflict:'payment',ignoreDuplicates:true})
   if(error)throw error
  }
  return new Response('ok')
 }catch{return new Response(null,{status:500})}
})
