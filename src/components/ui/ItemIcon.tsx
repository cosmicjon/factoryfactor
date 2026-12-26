import {useState} from 'react';
import {Package} from 'lucide-react';

const families: Record<string, string> = {
  estrutural: 'sup-100', enclausuramento: 'gab-200', transmissao: 'red-300',
  fluidos: 'bp-cilindro', eletroeletronico: 'bp-modulo',
};
const style='mr-1.5 inline-block object-contain shrink-0 rounded-md align-middle ring-1 ring-slate-600/50';

function Artwork({name,size}:{name:string;size:number}){
  const [attempt,retry]=useState(0);
  if(attempt>1)return <Package aria-label="Imagem indisponível" className={style} size={size}/>;
  return <img key={attempt} src={'/icons/'+encodeURIComponent(name)+'.webp'+(attempt?'?retry=1':'')}
    decoding="async" alt="" draggable={false} width={size} height={size}
    className={style} onError={()=>retry(attempt+1)}/>;
}

export function ItemIcon({ id, size = 40 }: { id: string; size?: number }) {
  const name = families[id] ?? id.replace(/^prod-bp-/, 'bp-');
  return <Artwork key={name} name={name} size={size}/>;
}
