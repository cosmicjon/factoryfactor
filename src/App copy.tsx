import { AccountProvider } from './game/account';
import { GameProvider } from './game/GameContext';
import { useGame } from './game/context';
import { clearSave } from './game/persistence';
import { isUnlocked } from './game/selectors';
import { LOCK_REASON } from './game/tutorial';

import { GameOver } from './components/GameOver';
import { InboxPanel } from './components/InboxPanel';
import { Intro } from './components/Intro';
import { Header, Sidebar, TutorialCard } from './components/Shell';
import { StatusPanel } from './components/StatusPanel';
import { DashboardPanel } from './components/panels/DashboardPanel';
import { InternationalPanel } from './components/panels/InternationalPanel';
import { MarketingPanel } from './components/panels/MarketingPanel';
import { PropertiesPanel } from './components/panels/PropertiesPanel';
import { ResearchPanel } from './components/panels/ResearchPanel';
import { SustainabilityPanel } from './components/panels/SustainabilityPanel';
import { FinanceStation } from './components/stations/FinanceStation';
import { HRStation } from './components/stations/HRStation';
import { InventoryStation } from './components/stations/InventoryStation';
import { LogisticsStation } from './components/stations/LogisticsStation';
import { ProductionStation } from './components/stations/ProductionStation';
import { SalesStation } from './components/stations/SalesStation';
import { Button, Locked } from './components/ui/kit';

import './App.css';

function Workspace() {
  const { state, view } = useGame();

  if (!isUnlocked(state, view)) {
    return <Locked reason={LOCK_REASON[view] ?? 'Continue o roteiro introdutório para liberar esta área.'} />;
  }

  switch (view) {
    case 'dashboard':
      return <DashboardPanel />;
    case 'pd':
      return <ResearchPanel />;
    case 'imoveis':
      return <PropertiesPanel />;
    case 'marketing':
      return <MarketingPanel />;
    case 'internacional':
      return <InternationalPanel />;
    case 'sustentabilidade':
      return <SustainabilityPanel />;
    case 'producao':
      return <ProductionStation />;
    case 'estoque':
      return <InventoryStation />;
    case 'rh':
      return <HRStation />;
    case 'logistica':
      return <LogisticsStation />;
    case 'financas':
      return <FinanceStation />;
    case 'vendas':
      return <SalesStation />;
    default:
      return <DashboardPanel />;
  }
}

function RestartButton() {
  const { dispatch } = useGame();
  return (
    <Button
      size="sm"
      variant="ghost"
      title="Apaga o save e volta ao primeiro passo do roteiro."
      onClick={() => {
        const confirmed = window.confirm(
          'Reiniciar a partida do zero? O save gravado será apagado e você volta ao primeiro passo do roteiro.',
        );
        if (!confirmed) return;
        clearSave();
        dispatch({ type: 'RESET_GAME' });
      }}
    >
      Reiniciar partida
    </Button>
  );
}

/** Mesmo limite usado pelo motor no fechamento do dia. */
const BANKRUPTCY_FLOOR = -20000;

/**
 * Altura do cabeçalho fixo. As colunas laterais grudam logo abaixo dele, para
 * que navegação e caixa de entrada continuem à vista enquanto a estação do meio
 * — que é longa — rola.
 */
const RAIL_TOP = 'lg:top-[4.75rem]';
const RAIL_HEIGHT = 'lg:max-h-[calc(100vh-5.5rem)]';

function Layout() {
  const { state } = useGame();

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100">
      {!state.introSeen && <Intro />}
      {state.cash < BANKRUPTCY_FLOOR && <GameOver />}
      <Header />

      <main className="mx-auto max-w-[1600px] space-y-4 p-3 sm:p-4">
        {/* Roteiro de abertura em faixa própria: primeiro no DOM, primeiro na
            tela, em qualquer largura. Some sozinho quando o roteiro termina. */}
        <TutorialCard />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div
            className={`space-y-3 lg:col-span-2 lg:sticky lg:self-start ${RAIL_TOP} ${RAIL_HEIGHT} lg:overflow-y-auto`}
          >
            <Sidebar />
            <div className="flex justify-center pb-1">
              <RestartButton />
            </div>
          </div>

          <section className="min-w-0 lg:col-span-7">
            <Workspace />
          </section>

          {/* A coluna rola como uma peça só. Dar altura flexível a cada painel
              espremia a caixa de entrada em uma tira de um item, porque o
              painel de indicadores ficava com quase toda a altura disponível. */}
          <aside
            className={`flex flex-col gap-4 lg:col-span-3 lg:sticky lg:self-start ${RAIL_TOP} ${RAIL_HEIGHT} lg:overflow-y-auto lg:pr-0.5`}
          >
            {/* A caixa de entrada vem primeiro: é o que pede decisão. O painel
                de indicadores é referência e fica logo abaixo. */}
            <InboxPanel />
            <StatusPanel />
          </aside>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AccountProvider>
      <GameProvider>
      <Layout />
      </GameProvider>
    </AccountProvider>
  );
}
