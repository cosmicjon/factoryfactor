import assert from 'node:assert/strict';
import {prepareAlertAudio,play} from '../src/visual/alert-audio';
const notes:number[]=[];
let mute=true;
Object.defineProperty(globalThis,'localStorage',{value:{getItem:()=>mute?'off':'on'}});
Object.assign(globalThis,{document:{hidden:false},AudioContext:class {
  currentTime=0;state='running';
  createOscillator(){return {frequency:{value:0},connect:(g:unknown)=>g,start(){notes.push(this.frequency.value)},stop(){}}}
  createGain(){return {gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}}
}});
prepareAlertAudio();play(true,false);assert.equal(notes.length,0);
mute=false;prepareAlertAudio();
play(true,false);play(false,false);play(false,true);
assert.deepEqual(notes,[740,554,659,880,523,659,784]);
Object.assign(document,{hidden:true});play(true,false);assert.equal(notes.length,7);
console.log('PASS audio scheduling');
