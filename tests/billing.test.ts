import assert from 'node:assert/strict'
import {price,salesEnabled,sites} from '../supabase/functions/_shared/billing'
assert.deepEqual(['Bronze','Silver','Gold',null,'free',199,'__proto__'].map(price),[199,399,599,0,0,0,0])
for(const origin of sites)assert(!sites.has(origin+'.example.com'))
assert(sites.has('https://factoryfactor-live.cosmicjon.chatgpt.site'))
assert(sites.has('https://factoryfactor-deploy-cv3i.bolt.host'))
for(const mode of ['disabled','yes',undefined,'test'])assert(!salesEnabled(mode,'sk_live_example','whsec_example'))
assert(!salesEnabled('live','sk_test_example','whsec_example'))
assert(!salesEnabled('live','sk_live_example',''))
assert(salesEnabled('test','sk_test_example','whsec_example'))
assert(salesEnabled('live','sk_live_example','whsec_example'))
console.log('PASS billing')
