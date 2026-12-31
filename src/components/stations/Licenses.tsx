import {ManagementRadar} from '../ManagementRadar'
import {BoltAccount} from '../../integrations/BoltAccount'
import {useGame} from '../../game/context'
import {offers,inspections,currentTier,stage,losses} from '../../game/licensing'
import {performance as ceoScore,challenge} from '../../game/ceo'
import {shortDate} from '../../game/calendar'
import {dayOf,formatMoney} from '../../game/selectors'
import './licenses.css'

export function CEO(){
 const {state}=useGame()
 const score=ceoScore(state.career)
 return <section className="ff-license">
  <small>Desafio de 90 fechamentos · Prévia local</small>
  <h3>Ranking de CEOs</h3>
 <ManagementRadar state={state}/>
  {score.valid?<><b>{score.points.toLocaleString('pt-BR')} pontos</b>
  <p>{score.days} de {challenge.days} fechamentos · Resultado {formatMoney(score.net/100)}</p>
  <progress max={challenge.days} value={score.days}/>
  <div className="ff-breakdown">
   <span>Resultado <b>{Math.floor(score.net/10000)}</b></span>
   <span>Saídas <b>{Math.floor(score.sold/10)}</b></span>
   <span>Contratos <b>{score.contracts*25}</b></span>
   <span>Reputação <b>{Math.round(score.reputation*2)}</b></span>
  </div></>:<p>Comece uma nova partida padrão para acompanhar a pontuação pelas regras atuais.</p>}
  <p>1 ponto por R$ 100 de resultado, 1 por 10 saídas, 25 por contrato concluído e 2 por ponto de reputação. Prejuízos reduzem a pontuação.</p>
  <small>A classificação oficial exige Silver ou Gold, conta autenticada e partida validada pelo servidor. Partidas locais ficam fora do ranking.</small>
  <BoltAccount ranking/>
 </section>
}
export function Licenses(){
 const {state}=useGame()
 const step=stage(state),today=dayOf(state.hour)
 return <section className="ff-license">
  <small>Plano atual · {currentTier()}</small>
  <BoltAccount/>
  {currentTier()!=='Grátis'?<h3>Licença ativa · Operação regular</h3>:<>
  <h3>{step?.title??'Funcionamento em período livre'}</h3>
  <p>{step?.detail??'A operação segue normalmente. O primeiro aviso chega em '+shortDate(30)+'.'}</p>
  <ol>{inspections.map(s=><li key={s.day} aria-current={s.day===step?.day?'step':undefined}>
   <time>{shortDate(s.day)}</time><span>{s.day===60?'Fiscalização interna e multa de R$ 500':s.title}</span>
  </li>)}</ol></>}
  <h3>Licenças e certificados</h3>
  <p>Compra única em reais. Consulte a disponibilidade do pagamento via Stripe na sua conta.</p>
  {offers.map(o=><article key={o.tier}>
   <h4>{o.tier}<b>{(o.cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</b></h4>
   <p>{o.benefits}</p>
  </article>)}
  {today>=90&&currentTier()==='Grátis'&&<p>O histórico permanece disponível. Para voltar a produzir nesta versão, inicie uma nova partida pelo menu.</p>}
 </section>
}
export function Waste(){
 const {state}=useGame()
 const l=losses(state)
 return <details className="ff-license"><summary>Consumo e desperdício · +{Math.round(l.scrap*1000)/10}% de material</summary>
 <p>Impacto dos cargos sem cobertura nesta hora</p>
 {l.warehouse&&<p>Almoxarife · +1,2% de material, +8% de água e mais perdas no estoque.</p>}
 {l.maintenance&&<p>Técnico de manutenção · +1,8% de material e +12% de energia nas máquinas.</p>}
 {l.supervision&&<p>Supervisor · +1% de material, +5% de energia nas máquinas e +7% de água.</p>}
 {!l.scrap&&<p>Todos os três cargos estão preenchidos.</p>}
 <small>As sobras reduzem o estoque já pago. A destinação dos resíduos, a água e a luz são cobradas nos fechamentos.</small>
 </details>
}
