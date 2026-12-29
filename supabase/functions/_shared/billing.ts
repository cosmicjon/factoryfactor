export const sites = new Set([
  'https://factoryfactor-deploy-cv3i.bolt.host',
  'https://factoryfactor-live.cosmicjon.chatgpt.site',
])
export function price(tier:unknown){
  return tier==='Bronze'?199:tier==='Silver'?399:tier==='Gold'?599:0
}
export function salesEnabled(mode:string|undefined,key:string|undefined,secret:string|undefined){
  return !!(secret?.startsWith('whsec_')&&(
    (mode==='test'&&key?.startsWith('sk_test_'))||
    (mode==='live'&&key?.startsWith('sk_live_'))
  ))
}
