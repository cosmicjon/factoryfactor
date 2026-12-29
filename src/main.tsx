import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {MapPreview} from './visual/RouteMap';
import App from './App.tsx';
import './index.css';

import { Capacitor, registerPlugin } from '@capacitor/core'
import {attachVault} from './game/device'
const vault=registerPlugin<{read():Promise<{data?:string;recovered?:boolean}>;write(options:{data:string}):Promise<void>}>('FactoryVault')
async function start(){
 if(Capacitor.getPlatform()==='android'){
   try{
     const snapshot=await vault.read()
     attachVault(snapshot.data??'[]',data=>vault.write({data}),()=>alert('Falha ao gravar no dispositivo. Mantenha o jogo aberto e volte ao menu para tentar novamente.'))
     if(snapshot.recovered)alert('Salvamento anterior recuperado. Confira o progresso.')
   }catch{
     document.getElementById('root')!.textContent='Não foi possível abrir os dados protegidos. Reinicie o aplicativo. Nenhuma partida foi substituída.'
     return
   }
 }
 createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {new URLSearchParams(window.location.search).has('mapa')?<MapPreview/>:<App />}
  </StrictMode>
);

}
void start()
