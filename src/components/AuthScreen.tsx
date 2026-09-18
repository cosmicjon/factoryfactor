import { useState } from 'react';
import { Factory } from 'lucide-react';

import { useAccount } from '../game/accountStore';
import { Button } from './ui/kit';

type Mode = 'entrar' | 'criar';

export function AuthScreen() {
  const { signIn, signUp, error } = useAccount();
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'entrar') {
        await signIn(email, password);
      } else {
        await signUp(email, password, displayName || email.split('@')[0]);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <div className="mb-6 flex items-center gap-2.5">
          <Factory className="h-6 w-6 text-sky-400" />
          <div>
            <h1 className="text-lg font-bold text-slate-50">FactoryFactor</h1>
            <p className="text-xs text-slate-400">
              {mode === 'entrar' ? 'Entre para continuar sua fábrica' : 'Crie sua conta e assuma a fábrica'}
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-3">
          {mode === 'criar' && (
            <label className="block">
              <span className="text-xs text-slate-400">Nome de exibição</span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Como te chamam"
                className="mt-1 w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
              />
            </label>
          )}

          <label className="block">
            <span className="text-xs text-slate-400">E-mail</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@exemplo.com"
              className="mt-1 w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
            />
          </label>

          <label className="block">
            <span className="text-xs text-slate-400">Senha</span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="mt-1 w-full rounded-md border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
            />
          </label>

          {error && (
            <p className="rounded-md bg-rose-900/40 px-3 py-2 text-xs text-rose-300">{error}</p>
          )}

          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Aguarde…' : mode === 'entrar' ? 'Entrar' : 'Criar conta'}
          </Button>
        </form>

        <button
          type="button"
          onClick={() => setMode(mode === 'entrar' ? 'criar' : 'entrar')}
          className="mt-4 w-full text-center text-xs text-slate-400 underline-offset-2 hover:text-slate-200 hover:underline"
        >
          {mode === 'entrar' ? 'Não tem conta? Criar uma' : 'Já tem conta? Entrar'}
        </button>
      </div>
    </div>
  );
}
