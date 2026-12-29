// The WebView uses a memory mirror while Android commits whole snapshots atomically.
type Store = Pick<Storage,'getItem'|'setItem'|'removeItem'>
let mirror:Store|undefined
export function device():Store { return mirror ?? localStorage }
export function attachVault(initial:string, persist:(value:string)=>Promise<void>, failure:()=>void) {
  const rows=new Map<string,string>(JSON.parse(initial))
  let dirty=false,writing=false
  async function flush(){
    if(writing)return
    writing=true
    try{
      while(dirty){
        dirty=false
        await persist(JSON.stringify([...rows]))
      }
    }catch{failure()}
    finally{writing=false}
  }
  function changed(){dirty=true;queueMicrotask(flush)}
  mirror={
    getItem:key=>rows.get(key)??null,
    setItem(key,value){rows.set(key,value);changed()},
    removeItem(key){rows.delete(key);changed()}
  }
}
