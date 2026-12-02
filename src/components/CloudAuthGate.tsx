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
  const [username, setUsername] = useState('rico');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!password.trim()) {
      setError('Informe a senha.');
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
              Usuário
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Ex: rico"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-orange-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">
              {needsSetup ? 'Nova senha (mín. 6 caracteres)' : 'Senha de acesso'}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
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

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Sessão protegida com criptografia no servidor</span>
          </div>
        </form>
      </div>
    </div>
  );
};
