import assert from 'node:assert/strict'
import {startRanked,finished,play,protocol,validate} from '../src/game/ranked'
import {advance,request,type Row} from '../server/replay'
import {performance as score} from '../src/game/ceo'
import {device,attachVault} from '../src/game/device'
import {readSession,saveSession} from '../src/visual/session-storage'
async function test(){
 const ticket={protocol,owner:crypto.randomUUID(),id:crypto.randomUUID(),seed:9592}
 let s=startRanked(ticket)
 let row:Row={...ticket,seq:0,state:structuredClone(s),digest:'',points:null}
 for(const invalid of [{type:'LOAD_STATE',state:s},{type:'RESET_GAME'},{type:'SET_PRICE',price:-1,productId:'sup-100'},{type:'TICK',cash:1},{type:'SET_PERIOD',group:'constructor',period:7}]){
   assert.throws(()=>validate(invalid))
   assert.equal(s,play(s,invalid as any))
 }
 assert.throws(()=>request.parse({op:'sync',protocol,id:ticket.id,actions:[],points:50000}))
 await assert.rejects(advance(row,'other',[],'Gold'))
 s=play(s,{type:'SEARCH_CANDIDATES',channel:'recepcao'})
 if(s.candidates.length)s=play(s,{type:'HIRE',candidateId:s.candidates[0].id})
 s=play(s,{type:'SET_AUTO_PAUSE',enabled:false})
 let saved=''
 attachVault('[]',async v=>{saved=v},()=>assert.fail())
 for(let i=0;i<3000&&!finished(s);i++){
   s=play(s,s.paused?{type:'TOGGLE_PAUSE'}:{type:'TICK'})
   if(i===35){
     assert.equal(saveSession(s,[]),'saved')
     await new Promise(r=>setTimeout(r,0))
     attachVault(saved,async()=>{},()=>assert.fail())
     s=readSession()!
     assert(device().getItem('factoryfactor:save'))
   }
   if(s.ranked!.actions.length-row.seq>=48||finished(s)){
     row={...row,...await advance(row,ticket.owner,JSON.parse(JSON.stringify(s.ranked!.actions)),'Gold')}
     assert.equal(row.state.cash,s.cash)
     assert.equal(row.state.hour,s.hour)
     row=JSON.parse(JSON.stringify(row))
   }
 }
 assert(finished(s))
 assert.equal(row.points,score(s.career).points)
 assert(Number.isFinite(row.points))
 const actions=s.ranked!.actions
 await assert.rejects(advance(row,ticket.owner,[{type:'TICK'},...actions.slice(1)],'Gold'))
 await assert.rejects(advance(row,ticket.owner,[...actions,{type:'TICK'}],'Gold'))
 assert.equal((await advance(row,ticket.owner,actions,'Gold')).points,row.points)
 console.log('PASS replay',s.hour,actions.length,row.points)
}
test()
