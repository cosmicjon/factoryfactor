import {device} from '../game/device'
import { useEffect, useMemo, useRef } from 'react';
import type { GameState } from '../game/types';
import { SAVE_VERSION, STORAGE_KEY } from '../game/saveStore';
import { emptyFrame, observeHour, type Frame, type PendingSale } from './model';
import { decodeDockCheckpoint, dock3IsOpen, encodeDockCheckpoint, engineSaveFingerprint, projectDockHour } from './dock-model';
import { DOCK_SAVE_KEY } from './session-storage';
export function clearDockSave(){try{device().removeItem(DOCK_SAVE_KEY);}catch{/* Best-effort, matching the original local save. */}}
function restored(state:GameState){try{return decodeDockCheckpoint(state,device().getItem(DOCK_SAVE_KEY));}catch{return [];}}
/** Sidecar follows the original game's save boundary. It never edits a GameState,
 * credits a sale, changes an inventory balance, or writes to the engine's save. */
export function useDockFrame(state:GameState,lastSavedAt:Date|null):Frame {
  const snapshot=useRef<{previous:GameState;pending:PendingSale[];frame:Frame}|null>(null);
  if(!snapshot.current){const pending=restored(state);snapshot.current={previous:state,pending,frame:{...emptyFrame(state.hour),pendingSales:pending,dispatchOpen:dock3IsOpen(state)}};}
  const frame=useMemo(()=>{
    const old=snapshot.current!;
    if(state.hour<old.previous.hour||(!state.persistenceEnabled&&old.previous.persistenceEnabled)){
      const pending=restored(state);snapshot.current={previous:state,pending,frame:{...emptyFrame(state.hour),pendingSales:pending,dispatchOpen:dock3IsOpen(state)}};
    }else if(state.hour>old.previous.hour){
      const next=projectDockHour(old.previous,state,observeHour(old.previous,state),old.pending);
      snapshot.current={previous:state,pending:next.pending,frame:next.frame};
    }else snapshot.current={...old,previous:state,frame:{...old.frame,dispatchOpen:dock3IsOpen(state)}};
    return snapshot.current.frame;
  },[state]);
  useEffect(()=>{
    try{
      if(!state.persistenceEnabled){device().removeItem(DOCK_SAVE_KEY);return;}
      const engineSave=JSON.parse(device().getItem(STORAGE_KEY)??'null');
      // Child effects can precede the GameProvider save. lastSavedAt triggers the
      // second pass after that save, so only the matching checkpoint is written.
      if(engineSave?.version===SAVE_VERSION&&engineSave.state&&engineSaveFingerprint(engineSave.state)===engineSaveFingerprint(state))device().setItem(DOCK_SAVE_KEY,encodeDockCheckpoint(state,frame.pendingSales));
    }catch{/* Same device-local, best-effort persistence as the existing game. */}
  },[state,frame.pendingSales,lastSavedAt]);
  return frame;
}
