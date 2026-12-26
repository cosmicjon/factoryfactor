import assert from 'node:assert/strict';
import {Stride,cornerPace} from '../src/visual/stride';
const bend=cornerPace([[0,0],[2,0],[2,2]],4);
for(const q of [0,.25,.5,.75,1])assert.equal(bend(q),q);
assert(bend(.49)>.49&&bend(.51)<.51);
for(let j=1;j<=1000;j++)assert(bend(j/1000)>bend((j-1)/1000));
const gait=(fps:number)=>{
 const s=new Stride();
 for(let i=0;i<fps;i++)s.step(3/fps,1/fps,true);
 const frozen=s.step(0,0,true);
 assert.equal(s.step(1,0,true),frozen);
 for(let i=0;i<fps;i++)s.step(0,1/fps,false);
 assert(s.amplitude<.001);
 return frozen;
};
assert(Math.abs(gait(30)-gait(120))<1e-10);
console.log('PASS stride');
