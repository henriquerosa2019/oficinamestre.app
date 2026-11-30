import React, { useState } from 'react';
import {
  Building2,
  MapPin,
  Landmark,
  Phone,
  Mail,
  ShieldCheck,
  Save,
  RotateCcw,
  CheckCircle2,
  QrCode,
  Sparkles,
  Info,
  Car,
  Wrench,
  Copy,
  ExternalLink,
} from 'lucide-react';
import { WorkshopProfile } from '../types';
import logoImg from '../assets/logo.png';

interface WorkshopProfileViewProps {
  profile: WorkshopProfile;
  onSave: (updatedProfile: WorkshopProfile) => void;
  onReset: () => void;
}

export const WorkshopProfileView: React.FC<WorkshopProfileViewProps> = ({
  profile,
  onSave,
  onReset,
}) => {
  const [formData, setFormData] = useState<WorkshopProfile>(profile);
  const [showSavedFeedback, setShowSavedFeedback] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);

  // Manipuladores de alteração
  const handleChange = (field: keyof WorkshopProfile, value: any) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleAddressChange = (field: keyof WorkshopProfile['address'], value: string) => {
    setFormData((prev) => {
      const updatedAddr = {
        ...prev.address,
        [field]: value,
      };
      // Atualiza o formato amigável completo
      updatedAddr.formatted = `${updatedAddr.street}, ${updatedAddr.number}${
        updatedAddr.complement ? ` (${updatedAddr.complement})` : ''
      } - ${updatedAddr.neighborhood}, ${updatedAddr.city} - ${updatedAddr.state}`;
      return {
        ...prev,
        address: updatedAddr,
      };
    });
  };

  const handleBankingChange = (field: keyof WorkshopProfile['banking'], value: string) => {
    setFormData((prev) => ({
      ...prev,
      banking: {
        ...prev.banking,
        [field]: value,
      },
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
    setShowSavedFeedback(true);
    setTimeout(() => setShowSavedFeedback(false), 3500);
  };

  const handleResetConfirm = () => {
    if (window.confirm('Deseja restaurar os dados oficiais padrão da oficina?')) {
      onReset();
      // Atualiza o estado local imediatamente
      setTimeout(() => {
        setFormData(profile);
      }, 50);
    }
  };

  const handleCopyPix = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(formData.banking.pixKey);
    }
    setCopiedPix(true);
    setTimeout(() => setCopiedPix(false), 2500);
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 space-y-6 animate-fadeIn text-slate-800">
      
      {/* Título da Página com Banner Institucional */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="text-[11px] font-black px-2.5 py-0.5 rounded shadow-sm inline-flex items-center uppercase tracking-wider"
              style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.4)' }}
            >
              🏢 Perfil Institucional
            </span>
            <span className="text-xs text-slate-500 font-mono">
              CNPJ: {formData.cnpj}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Gestão de Dados da Oficina
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Configure a razão social, titular, banco Itaú, chave Pix, telefone e endereço exibidos na logo e nos comprovantes.
          </p>
        </div>

        {/* Ações Rápidas de Topo */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetConfirm}
            className="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
            title="Restaurar dados padrão oficiais"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            <span>Restaurar Padrão</span>
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm transition-all shadow-md shadow-emerald-600/20 flex items-center gap-2"
          >
            <Save className="w-4 h-4 text-white" />
            <span>Salvar Alterações</span>
          </button>
        </div>
      </div>

      {/* Alerta de Sucesso ao Salvar */}
      {showSavedFeedback && (
        <div className="p-3.5 bg-emerald-50 border-2 border-emerald-500 rounded-xl flex items-center justify-between gap-3 shadow-sm animate-fadeIn">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <h4 className="text-xs sm:text-sm font-black text-emerald-950">
                Dados da Oficina Atualizados com Sucesso!
              </h4>
              <p className="text-[11px] text-emerald-800 font-medium">
                As alterações já estão ativas na logo do cabeçalho, no Pix Copia-e-Cola do Itaú e nos comprovantes de entrega.
              </p>
            </div>
          </div>
          <span className="text-[10px] font-black px-2 py-0.5 bg-emerald-600 text-white rounded">
            ✓ ATUALIZADO
          </span>
        </div>
      )}

      {/* CARD DE PRÉ-VISUALIZAÇÃO AO VIVO: Como Aparece na Logo e Cabeçalho */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <h2 className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-wider">
              Pré-Visualização em Tempo Real (Logo & Cabeçalho da Oficina)
            </h2>
          </div>
          <span className="text-[10px] font-bold text-slate-500">
            Exibido no topo de todas as telas
          </span>
        </div>

        {/* Simulação do Header Sticky */}
        <div className="p-3.5 sm:p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-inner">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={logoImg}
              alt="Logo da Oficina"
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-contain bg-slate-900 border-2 border-amber-500/70 p-1 shrink-0 shadow-lg"
            />
            <div className="min-w-0">
              <span className="text-[10px] font-black tracking-widest text-orange-500 uppercase leading-none block mb-0.5">
                OFICINA MESTRE PRO
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-base sm:text-lg font-black text-white leading-tight">
                  {formData.tradeName || 'Rico Auto Mecânica'}
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded font-black shadow-sm" style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.4)' }}>
                  {formData.corporateName}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300 mt-1 flex-wrap">
                <span className="flex items-center gap-1 font-semibold text-amber-400">
                  <Phone className="w-3 h-3 text-amber-400" />
                  {formData.phone || '(21) 96463-2820'}
                </span>
                <span className="text-slate-600">•</span>
                <span className="flex items-center gap-1 text-slate-300">
                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="truncate">{formData.address.formatted || `${formData.address.street}, ${formData.address.number} - ${formData.address.neighborhood}, ${formData.address.city} - ${formData.address.state}`}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="hidden lg:flex flex-col items-end text-right font-mono text-[11px] text-slate-400 shrink-0 border-l border-slate-800 pl-4">
            <span className="text-slate-500 text-[10px] uppercase font-bold">Chave Pix da Oficina:</span>
            <span className="font-bold text-amber-400 text-xs">{formData.banking.pixKey}</span>
            <span className="text-[10px] text-slate-400">{formData.banking.bankName} • {formData.banking.pixBeneficiaryName}</span>
          </div>
        </div>
      </div>

      {/* FORMULÁRIO DE GESTÃO DO PERFIL ESTRUTURADO POR TÓPICOS */}
      <form onSubmit={handleSubmit} className="space-y-5">
        
        {/* TÓPICO 1: Identificação & Marca da Oficina */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
          
          {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
          <div
            className="p-3 sm:p-3.5 rounded-lg flex items-center justify-between gap-2 shadow-sm"
            style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.5)' }}
          >
            <h3 className="text-xs sm:text-sm font-black flex items-center gap-2" style={{ color: '#fde047' }}>
              <Building2 className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
              1. Identificação & Marca da Oficina
            </h3>
            <span className="text-[10px] font-mono font-bold opacity-80" style={{ color: '#fde047' }}>
              Padrão Oficial
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Razão Social / Titular */}
            <div className="sm:col-span-2">
              <label className="text-xs font-black text-slate-700 block mb-1">
                Razão Social / Nome do Titular da Oficina: <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.corporateName}
                onChange={(e) => handleChange('corporateName', e.target.value)}
                placeholder="Ex.: Henrique César Madureira Arantes"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-semibold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
              <span className="text-[10px] text-slate-500 block mt-0.5">
                Nome completo que constará no Pix, contratos e notas de serviço.
              </span>
            </div>

            {/* CNPJ */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                CNPJ da Oficina: <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.cnpj}
                onChange={(e) => handleChange('cnpj', e.target.value)}
                placeholder="49.430.991/0001-31"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono font-bold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Nome Fantasia */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                Nome Fantasia / Marca Comercial:
              </label>
              <input
                type="text"
                value={formData.tradeName}
                onChange={(e) => handleChange('tradeName', e.target.value)}
                placeholder="Ex.: Rico Auto Mecânica"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-semibold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Inscrição Estadual / Municipal */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                Inscrição Estadual / Municipal:
              </label>
              <input
                type="text"
                value={formData.stateRegistration || ''}
                onChange={(e) => handleChange('stateRegistration', e.target.value)}
                placeholder="Ex.: Isento ou 12.345.678"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Responsável Técnico */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                Mecânico Responsável Técnico:
              </label>
              <input
                type="text"
                value={formData.technicalResponsible}
                onChange={(e) => handleChange('technicalResponsible', e.target.value)}
                placeholder="Ex.: Henrique César / Rico"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-semibold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* TÓPICO 2: Endereço & Localização (Exibido na Logo) */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
          
          {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
          <div
            className="p-3 sm:p-3.5 rounded-lg flex items-center justify-between gap-2 shadow-sm"
            style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.5)' }}
          >
            <h3 className="text-xs sm:text-sm font-black flex items-center gap-2" style={{ color: '#fde047' }}>
              <MapPin className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
              2. Endereço & Localização (Exibido Junto à Logo)
            </h3>
            <span className="text-[10px] font-mono font-bold opacity-80" style={{ color: '#fde047' }}>
              📍 Visível no Cabeçalho
            </span>
          </div>

          <p className="text-xs text-slate-500 font-medium">
            Este endereço é exibido imediatamente abaixo do nome da oficina na barra superior e no cabeçalho dos orçamentos impressos.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Logradouro / Rua */}
            <div className="sm:col-span-2">
              <label className="text-xs font-black text-slate-700 block mb-1">
                Rua / Avenida / Logradouro: <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.address.street}
                onChange={(e) => handleAddressChange('street', e.target.value)}
                placeholder="Ex.: Rua Barão do Bom Retiro"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-semibold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Número */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                Número: <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.address.number}
                onChange={(e) => handleAddressChange('number', e.target.value)}
                placeholder="Ex.: 1406"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Complemento */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                Complemento (Opcional):
              </label>
              <input
                type="text"
                value={formData.address.complement || ''}
                onChange={(e) => handleAddressChange('complement', e.target.value)}
                placeholder="Ex.: Loja e Galpão"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Bairro */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                Bairro: <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.address.neighborhood}
                onChange={(e) => handleAddressChange('neighborhood', e.target.value)}
                placeholder="Ex.: Engenho Novo"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-semibold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Cidade */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                Cidade: <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.address.city}
                onChange={(e) => handleAddressChange('city', e.target.value)}
                placeholder="Ex.: Rio de Janeiro"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-semibold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* UF / Estado */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                Estado (UF): <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                maxLength={2}
                required
                value={formData.address.state}
                onChange={(e) => handleAddressChange('state', e.target.value.toUpperCase())}
                placeholder="RJ"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold uppercase focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* CEP */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                CEP:
              </label>
              <input
                type="text"
                value={formData.address.zipCode}
                onChange={(e) => handleAddressChange('zipCode', e.target.value)}
                placeholder="20715-005"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* TÓPICO 3: Dados Bancários & Chave Pix Oficial */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
          
          {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
          <div
            className="p-3 sm:p-3.5 rounded-lg flex items-center justify-between gap-2 shadow-sm"
            style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.5)' }}
          >
            <h3 className="text-xs sm:text-sm font-black flex items-center gap-2" style={{ color: '#fde047' }}>
              <Landmark className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
              3. Dados Bancários & Chave Pix Oficial (Itaú)
            </h3>
            <span className="text-[10px] font-mono font-bold opacity-80" style={{ color: '#fde047' }}>
              Banco Itaú • Favorecido Oficial
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Banco */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                Instituição Bancária: <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.banking.bankName}
                onChange={(e) => handleBankingChange('bankName', e.target.value)}
                placeholder="Itaú (Itaú Unibanco 341)"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Favorecido no Pix */}
            <div className="sm:col-span-2">
              <label className="text-xs font-black text-slate-700 block mb-1">
                Nome do Favorecido no Pix / Conta: <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.banking.pixBeneficiaryName}
                onChange={(e) => handleBankingChange('pixBeneficiaryName', e.target.value)}
                placeholder="Henrique César Madureira Arantes"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
              <span className="text-[10px] text-slate-500 block mt-0.5">
                Nome que aparecerá na tela do cliente ao escanear o QR Code no app do banco.
              </span>
            </div>

            {/* Chave Pix Principal */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-black text-slate-700">
                  Chave Pix Principal: <span className="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={handleCopyPix}
                  className="text-[10px] text-cyan-700 font-bold hover:underline flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" />
                  {copiedPix ? 'Copiada!' : 'Copiar'}
                </button>
              </div>
              <input
                type="text"
                required
                value={formData.banking.pixKey}
                onChange={(e) => handleBankingChange('pixKey', e.target.value)}
                placeholder="49.430.991/0001-31"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono font-bold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Agência e Conta */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                Agência Bancária:
              </label>
              <input
                type="text"
                value={formData.banking.agency}
                onChange={(e) => handleBankingChange('agency', e.target.value)}
                placeholder="0001"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                Conta Corrente:
              </label>
              <input
                type="text"
                value={formData.banking.accountNumber}
                onChange={(e) => handleBankingChange('accountNumber', e.target.value)}
                placeholder="12345-6"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* TÓPICO 4: Contatos, Atendimento & Especialidades */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm space-y-4">
          
          {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
          <div
            className="p-3 sm:p-3.5 rounded-lg flex items-center justify-between gap-2 shadow-sm"
            style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.5)' }}
          >
            <h3 className="text-xs sm:text-sm font-black flex items-center gap-2" style={{ color: '#fde047' }}>
              <Phone className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
              4. Canais de Atendimento & Especialidades
            </h3>
            <span className="text-[10px] font-mono font-bold opacity-80" style={{ color: '#fde047' }}>
              📱 WhatsApp & Suporte
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Telefone / WhatsApp */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                Telefone / WhatsApp Comercial: <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.phone}
                onChange={(e) => handleChange('phone', e.target.value)}
                placeholder="(21) 96463-2820"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:border-slate-900 focus:bg-white focus:outline-none"
              />
              <span className="text-[10px] text-slate-500 block mt-0.5">
                Exibido diretamente ao lado da logo no cabeçalho.
              </span>
            </div>

            {/* E-mail */}
            <div>
              <label className="text-xs font-black text-slate-700 block mb-1">
                E-mail Institucional:
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => handleChange('email', e.target.value)}
                placeholder="contato@oficinamestre.com.br"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Especialidades / Slogan */}
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="text-xs font-black text-slate-700 block mb-1">
                Especialidades da Oficina:
              </label>
              <input
                type="text"
                value={formData.specialties || ''}
                onChange={(e) => handleChange('specialties', e.target.value)}
                placeholder="Freios, Injeção Eletrônica & Motores"
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Barra Inferior Fixa com Botão de Ação */}
        <div className="p-4 bg-white border border-slate-200 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Última alteração salva em: <strong className="font-mono text-slate-800">{new Date(formData.updatedAt).toLocaleString('pt-BR')}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleResetConfirm}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all"
            >
              Restaurar Padrão
            </button>

            <button
              type="submit"
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm transition-all shadow-md shadow-emerald-600/25 flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4 text-white" />
              <span>Salvar Alterações do Perfil</span>
            </button>
          </div>
        </div>

      </form>

    </div>
  );
};
