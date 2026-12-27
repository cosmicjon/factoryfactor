import {useGame} from '../../game/context'
import {shortDate} from '../../game/calendar'
import {book,due,groups,keys,managed,outlook,range,scheduleOf,supervisor,type Period} from '../../game/closing'
import {formatMoney as money} from '../../game/selectors'
import './closing.css'

export function BalanceSummary({sales=false}:{sales?:boolean}){
 const {state}=useGame()
 const c=book(state).cycles.salario
 const o=outlook(state)
 const next=o.next
 return <section className="settlement">
  <h3>{sales?'Recebimento do balcão':'Próximo fechamento'} · {shortDate(sales?due(c):next.date)} às 00:00</h3>
  {sales?<><p>As coletas concluídas de {range(c)} entram no caixa junto com a folha.</p>
  <div className="money-line">Balcão a receber <b>{money(c.sales)}</b></div>
  <div className="money-line">Folha a pagar <b>{money(c.cost)}</b></div>
  <div className="money-line">Diferença <b>{money(c.sales-c.cost)}</b></div>
  <p>O ciclo de {c.period} dias acompanha a folha. Ajuste em Finanças → Fechamentos.</p></>:
  <><p>{next.names.join(' · ')}</p>
   <div className="money-line">Entradas previstas <b>{money(next.income)}</b></div>
   <div className="money-line">Despesas acumuladas <b>{money(next.expenses)}</b></div>
   <div className="money-line">Caixa após esse fechamento <b>{money(state.cash+next.income-next.expenses)}</b></div>
   <p>Projeção com os valores já registrados. Outros vencimentos e novas operações podem alterar o saldo.</p>
   {o.lowest<0&&<strong role="alert">Faltam {money(-o.lowest)} para cobrir os fechamentos agendados.</strong>}</>}
 </section>
}

export function ClosingPanel(){
 const {state,dispatch}=useGame()
 const {cycles,receipts}=book(state)
 const owner=supervisor(state)?.name??'Direção'
 return <div className="settlement">
  <h3>Agenda financeira</h3>
  {scheduleOf(state).map(r=><div className="money-line" key={r.date}>
    <div><b>{shortDate(r.date)} · 00:00</b><small>{r.names.join(' · ')}</small></div>
    <b>{money(r.income-r.expenses)}</b>
  </div>)}
  <h3>Ciclos de pagamento</h3>
  <p>O balcão recebe junto com a folha. Você pode ajustar o prazo no primeiro dia do ciclo. Depois disso, se já houver lançamentos, o novo prazo vale para o próximo ciclo.</p>
  {keys.map(k=>{
    const c=cycles[k]
    return <div className="money-line" key={k}>
     <div><b>{groups[k]}</b>
      <small>{shortDate(due(c))} · {managed(k)?owner:'Direção'}</small>
      <small>A pagar {money(c.cost)}{k==='salario'?' · A receber '+money(c.sales):''}</small>
      {c.next&&<small>Atual {c.period} dias · Próximo {c.next} dias</small>}
     </div>
     <select aria-label={'Ciclo de '+groups[k]} value={c.next??c.period} onChange={e=>dispatch({type:'SET_PERIOD',group:k,period:Number(e.target.value) as Period})}>
       {[7,15,30].map(n=><option key={n} value={n}>{n} dias</option>)}
     </select>
    </div>
  })}
  <details><summary>Responsabilidades e critérios</summary>
    <p>O supervisor com maior habilidade confere armazenagem, sucata e taxas. Sem supervisor, a direção assume os fechamentos.</p>
    <p>A perda de material entra no resultado pelo custo médio. O descarte custa 5% da perda. A habilidade do supervisor reduz essa cobrança em até 50%.</p>
    <p>Taxas incluem abertura de crédito e encargos de atraso. Estoque, investimentos, contratos e parcelas seguem seus próprios prazos.</p>
  </details>
  <h3>Histórico de fechamentos</h3>
  {!receipts.length&&<p>Os primeiros pagamentos aparecerão aqui após o vencimento.</p>}
  {receipts.map(r=><details key={r.day+r.group}>
    <summary>{shortDate(r.day)} · {groups[r.group]} · {money(r.sales-r.cost)}</summary>
    <p>{range(r)} · {r.owner} · {r.count} registros</p>
    <p>Recebido {money(r.sales)} · Pago {money(r.cost)}</p>
  </details>)}
 </div>
}
