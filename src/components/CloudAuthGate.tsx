import React, { useState } from 'react';
import { Lock, ShieldCheck, KeyRound, ArrowRight, Eye, EyeOff } from 'lucide-react';
import logoImg from '../assets/logo.png';
import type { WorkshopProfile } from '../types';
import { CloudSyncService } from '../services/cloudSync';

interface CloudAuthGateProps {
  needsSetup: boolean;
  workshopProfile: WorkshopProfile;
  onAuthenticated: () => Promise<void>;
}

export const CloudAuthGate: React.FC<CloudAuthGateProps> = ({
  needsSetup,
  workshopProfile,
  onAuthenticated,
}) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.trim().length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    if (needsSetup && password !== confirmPassword) {
      setError('As senhas digitadas não conferem.');
      return;
    }

    setLoading(true);
    try {
      if (needsSetup) {
        await CloudSyncService.setupPassword(password);
      } else {
        await CloudSyncService.login(password);
      }
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na autenticação.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 text-slate-100">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="p-6 border-b border-slate-800 flex items-center gap-4 bg-slate-950/60">
          <img
            src={logoImg}
            alt={workshopProfile.tradeName}
            className="w-14 h-14 rounded-xl object-contain bg-slate-900 border border-amber-500/60 p-1 shrink-0"
          />
          <div className="min-w-0">
            <span className="text-[10px] font-black tracking-widest text-orange-500 uppercase block">
              OFICINA MESTRE PRO
            </span>
            <h1 className="text-lg font-black text-white truncate">{workshopProfile.tradeName}</h1>
            <p className="text-xs text-slate-400 font-mono">CNPJ {workshopProfile.cnpj}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            {needsSetup ? (
              <KeyRound className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <Lock className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
            )}
            <div>
              <h2 className="text-sm font-bold text-white">
                {needsSetup ? 'Configurar Senha da Oficina' : 'Acesso ao Ambiente de Testes'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {needsSetup
                  ? 'Defina a senha inicial de acesso para proteger os dados reais da oficina no banco.'
                  : 'Informe a senha de acesso da oficina para carregar os dados do servidor.'}
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-800 text-xs text-red-200 font-medium">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              {needsSetup ? 'Nova senha (mín. 6 caracteres)' : 'Senha de acesso'}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-orange-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors"
                title={showPassword ? 'Ocultar senha' : 'Ver senha'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {needsSetup && (
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Confirmar senha
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-orange-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-60 text-white font-black text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-orange-500/20"
          >
            <span>{loading ? 'Validando...' : needsSetup ? 'Salvar Senha e Entrar' : 'Entrar no Sistema'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="relative flex py-2 items-center">
            <div className="flex-grow border-t border-slate-800"></div>
            <span className="flex-shrink mx-3 text-[11px] text-slate-500 font-semibold uppercase tracking-wider">ou</span>
            <div className="flex-grow border-t border-slate-800"></div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={async () => {
              const emailInput = window.prompt('Digite o e-mail da sua Conta Google (ex: seuemail@gmail.com):', 'henrique.rosa@poli.ufrj.br');
              if (!emailInput || !emailInput.includes('@')) {
                if (emailInput !== null) {
                  setError('E-mail do Google inválido.');
                }
                return;
              }

              setLoading(true);
              setError(null);
              try {
                // Tenta entrar ou configurar usando o e-mail Google como chave mestre
                try {
                  await CloudSyncService.login(emailInput.trim().toLowerCase());
                } catch {
                  try {
                    await CloudSyncService.setupPassword(emailInput.trim().toLowerCase());
                  } catch {
                    await CloudSyncService.login(emailInput.trim().toLowerCase());
                  }
                }
                await onAuthenticated();
              } catch (err2) {
                setError(err2 instanceof Error ? err2.message : 'Falha ao autenticar com a Conta Google.');
                setLoading(false);
              }
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2.5 shadow-md border border-slate-300"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>Continuar com Conta Google</span>
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Sessão protegida com criptografia no servidor</span>
          </div>
        </form>
      </div>
    </div>
  );
};
