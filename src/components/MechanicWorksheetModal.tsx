import React, { useState } from 'react';
import {
  ServiceOrder,
  Client,
  Vehicle,
  Mechanic,
  OrderPartItem,
  OrderServiceItem,
  ExitInspection,
  Part,
} from '../types';
import {
  X,
  Wrench,
  CheckCircle2,
  Clock,
  Car,
  User,
  Plus,
  AlertTriangle,
  RotateCcw,
  CheckSquare,
  MessageCircle,
  Settings,
  ArrowLeft,
  Package,
  Layers,
} from 'lucide-react';
import { WhatsAppService } from '../services/whatsapp';

interface MechanicWorksheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: ServiceOrder;
  client?: Client;
  vehicle?: Vehicle;
  mechanic?: Mechanic;
  availableParts?: Part[];
  onSaveOrder: (order: ServiceOrder) => void;
  onOpenFullOrderModal: (order: ServiceOrder) => void;
}

export const MechanicWorksheetModal: React.FC<MechanicWorksheetModalProps> = ({
  isOpen,
  onClose,
  order: initialOrder,
  client,
  vehicle,
  mechanic,
  availableParts = [],
  onSaveOrder,
  onOpenFullOrderModal,
}) => {
  if (!isOpen) return null;

  // Estado local da O.S. para edicao rapida
  const [order, setOrder] = useState<ServiceOrder>(initialOrder);
  
  // Estado para formulario de adicionar peca rapida / achado extra
  const [showAddPartForm, setShowAddPartForm] = useState(false);
  const [extraPartName, setExtraPartName] = useState('');
  const [extraPartQty, setExtraPartQty] = useState(1);
  const [extraPartPrice, setExtraPartPrice] = useState(0);

  // Estado para formulario de adicionar servico rapido
  const [showAddServiceForm, setShowAddServiceForm] = useState(false);
  const [extraServiceName, setExtraServiceName] = useState('');
  const [extraServicePrice, setExtraServicePrice] = useState(0);

  // Estado de inspecao de saida (para 'pronto')
  const [exitInspection, setExitInspection] = useState<ExitInspection>(
    order.exitInspection || {
      testDriveDone: true,
      noLeaksOrTools: true,
      cabinClean: true,
      fluidsChecked: true,
      notesForReception: '',
    }
  );

  // Sugestoes rapidas de achados do mecanico
  const QUICK_FINDINGS = [
    'Pastilha dianteira proxima do fim',
    'Vazamento leve no retentor',
    'Correia de acessorios ressecada',
    'Nivel de arrefecimento abaixo do minimo',
    'Bieleta da barra estabilizadora com folga',
    'Pneus dianteiros proximos ao TWI',
  ];

  // Tags rapidas de sintomas para diagnostico (Aguardando Aprovacao)
  const QUICK_SYMPTOMS = [
    '#barulho_suspensao',
    '#freio_chiando',
    '#falha_motor',
    '#revisao_oleo',
    '#vazamento_oleo',
    '#luz_injecao_acesa',
  ];

  // Status atual
  const status = order.status;
  const isExecution = status === 'em_andamento' || status === 'aprovado';
  const isReady = status === 'pronto';
  const isWaitingApproval = status === 'aguardando_aprovacao' || status === 'orcamento';

  // --- Handlers de Modificacao Operacional ---

  // 1. Alternar checklist de servico concluido
  const handleToggleService = (serviceId: string) => {
    const updatedServices = order.services.map((s) => {
      if (s.id === serviceId) {
        return { ...s, completed: !s.completed };
      }
      return s;
    });

    const updatedOrder = { ...order, services: updatedServices, updatedAt: new Date().toISOString() };
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // 2. Alternar status da peca (Separada no estoque vs Aguardando chegada)
  const handleTogglePartStatus = (partId: string) => {
    const updatedParts = order.parts.map((p) => {
      if (p.id === partId) {
        const nextStatus = (p.status === 'separada' ? 'aguardando' : 'separada') as 'separada' | 'aguardando';
        return { ...p, status: nextStatus };
      }
      return p;
    });

    const updatedOrder = { ...order, parts: updatedParts, updatedAt: new Date().toISOString() };
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // 3. Atualizar anotacao do mecanico
  const handleUpdateMechanicNotes = (notes: string) => {
    const updatedOrder = { ...order, mechanicNotes: notes, updatedAt: new Date().toISOString() };
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // Inserir chip de achado na anotacao
  const handleAppendFindingChip = (chipText: string) => {
    const current = order.mechanicNotes ? order.mechanicNotes.trim() : '';
    const newNotes = current ? `${current}\n• ${chipText}` : `• ${chipText}`;
    handleUpdateMechanicNotes(newNotes);
  };

  // Inserir tag de sintoma no diagnostico
  const handleAppendSymptomTag = (tag: string) => {
    const current = order.technicalDiagnostic ? order.technicalDiagnostic.trim() : '';
    const newDiag = current ? `${current} ${tag}` : tag;
    const updatedOrder = { ...order, technicalDiagnostic: newDiag, updatedAt: new Date().toISOString() };
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // 4. Adicionar Peca Extra / Achado
  const handleAddExtraPart = () => {
    if (!extraPartName.trim()) return;

    const matchedPart = availableParts.find(
      (p) => p.description.toLowerCase().includes(extraPartName.toLowerCase()) || p.code.toLowerCase() === extraPartName.toLowerCase()
    );

    const unitPrice = extraPartPrice > 0 ? extraPartPrice : (matchedPart?.sellPrice || 50);
    const unitCost = matchedPart?.costPrice || unitPrice * 0.6;
    const total = unitPrice * extraPartQty;

    const newPartItem: OrderPartItem = {
      id: 'poi-' + Date.now(),
      partId: matchedPart?.id,
      code: matchedPart?.code || 'EXTRA',
      description: extraPartName.trim(),
      quantity: extraPartQty,
      unitCost,
      unitPrice,
      total,
      status: 'aguardando',
    };

    const updatedParts = [...order.parts, newPartItem];
    const partsTotal = updatedParts.reduce((acc, p) => acc + p.total, 0);
    const partsCostTotal = updatedParts.reduce((acc, p) => acc + p.unitCost * p.quantity, 0);
    const grossTotal = partsTotal + order.servicesTotal;
    const netTotal = grossTotal - order.discount;
    const netProfit = netTotal - partsCostTotal - order.mechanicsCommissionTotal;
    const profitMarginPercent = netTotal > 0 ? (netProfit / netTotal) * 100 : 0;

    const updatedOrder: ServiceOrder = {
      ...order,
      parts: updatedParts,
      partsTotal,
      partsCostTotal,
      grossTotal,
      netTotal,
      netProfit,
      profitMarginPercent,
      updatedAt: new Date().toISOString(),
    };

    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
    setExtraPartName('');
    setExtraPartQty(1);
    setExtraPartPrice(0);
    setShowAddPartForm(false);
  };

  // 5. Adicionar Servico Rapido (para orcamento / aprovacao)
  const handleAddExtraService = () => {
    if (!extraServiceName.trim()) return;

    const price = extraServicePrice > 0 ? extraServicePrice : 80;
    const commRate = 15;
    const commVal = price * (commRate / 100);

    const newServiceItem: OrderServiceItem = {
      id: 'soi-' + Date.now(),
      description: extraServiceName.trim(),
      mechanicId: order.mechanicId || mechanic?.id || '',
      price,
      commissionRate: commRate,
      commissionValue: commVal,
      completed: false,
    };

    const updatedServices = [...order.services, newServiceItem];
    const servicesTotal = updatedServices.reduce((acc, s) => acc + s.price, 0);
    const mechanicsCommissionTotal = updatedServices.reduce((acc, s) => acc + s.commissionValue, 0);
    const grossTotal = order.partsTotal + servicesTotal;
    const netTotal = grossTotal - order.discount;
    const netProfit = netTotal - order.partsCostTotal - mechanicsCommissionTotal;
    const profitMarginPercent = netTotal > 0 ? (netProfit / netTotal) * 100 : 0;

    const updatedOrder: ServiceOrder = {
      ...order,
      services: updatedServices,
      servicesTotal,
      mechanicsCommissionTotal,
      grossTotal,
      netTotal,
      netProfit,
      profitMarginPercent,
      updatedAt: new Date().toISOString(),
    };

    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
    setExtraServiceName('');
    setExtraServicePrice(0);
    setShowAddServiceForm(false);
  };

  // --- Acoes Principais de Transicao de Status ---

  // Acao 1: Concluir e Mover para Pronto para Entrega
  const handleFinishExecution = () => {
    // Marca todos os servicos como concluidos
    const completedServices = order.services.map((s) => ({ ...s, completed: true }));
    const updatedOrder: ServiceOrder = {
      ...order,
      status: 'pronto',
      services: completedServices,
      updatedAt: new Date().toISOString(),
    };

    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // Acao 2: Confirmar Liberacao para Entrega (Pronto)
  const handleConfirmReadyRelease = () => {
    const updatedOrder: ServiceOrder = {
      ...order,
      exitInspection,
      updatedAt: new Date().toISOString(),
    };
    onSaveOrder(updatedOrder);

    // Dispara notificacao WhatsApp se cliente tiver telefone
    if (client?.phone && vehicle) {
      const msg = WhatsAppService.generateCarReadyMessage(updatedOrder, client, vehicle);
      WhatsAppService.openWhatsAppChat(client.phone, msg);
    }

    onClose();
  };

  // Acao 3: Reabrir em Execucao (Caso precise mexer em algo)
  const handleReopenExecution = () => {
    const updatedOrder: ServiceOrder = {
      ...order,
      status: 'em_andamento',
      updatedAt: new Date().toISOString(),
    };
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // Acao 4: Enviar Orcamento no WhatsApp (Aguardando Aprovacao)
  const handleSendBudgetWhatsApp = () => {
    if (client?.phone && vehicle) {
      const msg = WhatsAppService.generateBudgetMessage(order, client, vehicle);
      WhatsAppService.openWhatsAppChat(client.phone, msg);
    }
  };

  // Acao 5: Cliente Aprovou -> Iniciar Execucao Imediata
  const handleApproveAndStart = () => {
    const updatedOrder: ServiceOrder = {
      ...order,
      status: 'em_andamento',
      serviceDate: order.serviceDate || new Date().toISOString().split('T')[0],
      updatedAt: new Date().toISOString(),
    };
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // Calculo de progresso de servicos em execucao
  const completedServicesCount = order.services.filter((s) => s.completed).length;
  const totalServicesCount = order.services.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* CABECALHO FIXO: Leitura Rapida sem Ruido */}
        <div className="p-4 sm:p-5 bg-slate-950 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            {/* Placa Padrao Mercosul */}
            <div className="w-14 h-11 rounded-lg bg-slate-900 border-2 border-slate-700 flex flex-col items-center justify-center font-mono shadow-inner shrink-0">
              <span className="text-[9px] text-sky-400 font-black leading-none tracking-widest">BR</span>
              <span className="text-sm font-black text-white tracking-wider">
                {vehicle?.plate || 'S/PLACA'}
              </span>
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-black text-amber-400 px-2 py-0.5 bg-amber-400/10 border border-amber-400/30 rounded">
                  {order.orderNumber}
                </span>
                <h2 className="text-base sm:text-lg font-black text-white leading-tight">
                  {vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Veículo'}
                </h2>
                {vehicle?.year && (
                  <span className="text-xs text-slate-400">({vehicle.year})</span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-300 mt-1 flex-wrap">
                <span className="flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <strong className="text-white">{client?.name || 'Cliente'}</strong>
                </span>
                {client?.phone && (
                  <span className="text-slate-400 text-[11px] font-mono">
                    • Tel: {client.phone}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Badge de Status e Botoes de Topo */}
          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            {/* Status Visual com cores oficiais */}
            {isExecution && (
              <span
                className="px-3 py-1 rounded-lg text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                style={{ backgroundColor: '#000000', color: '#fb923c', border: '1px solid #f97316' }}
              >
                <span className="w-2 h-2 rounded-full bg-orange-400 animate-pulse"></span>
                Em Execução
              </span>
            )}
            {isReady && (
              <span
                className="px-3 py-1 rounded-lg text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                style={{ backgroundColor: '#000000', color: '#34d399', border: '1px solid #10b981' }}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                Pronto para Entrega
              </span>
            )}
            {isWaitingApproval && (
              <span
                className="px-3 py-1 rounded-lg text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid #fde047' }}
              >
                <span className="w-2 h-2 rounded-full bg-yellow-300"></span>
                Aguardando Aprovação
              </span>
            )}

            {/* Alternar para Edicao Administrativa Completa */}
            <button
              type="button"
              onClick={() => onOpenFullOrderModal(order)}
              className="p-1.5 text-xs text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg border border-slate-700 transition-colors flex items-center gap-1"
              title="Abrir formulário administrativo completo da O.S."
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden md:inline">O.S. Completa</span>
            </button>

            {/* Fechar */}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* CORPO DO MODAL - ROLAVEL */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">

          {/* ======================================================== */}
          {/* TELA 1: EM EXECUCAO (Checklist, Pecas, Achados)          */}
          {/* ======================================================== */}
          {isExecution && (
            <>
              {/* Secao 1.1: Checklist de Servicos com Caixas Grandes */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-emerald-400" />
                    Checklist de Serviços / Tarefas
                  </h3>
                  <span className="text-xs font-mono font-bold text-amber-400 bg-amber-400/10 px-2.5 py-0.5 rounded-full border border-amber-400/20">
                    {completedServicesCount} de {totalServicesCount} concluídos
                  </span>
                </div>

                <div className="space-y-2">
                  {order.services.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">Nenhum serviço registrado nesta O.S.</p>
                  ) : (
                    order.services.map((svc) => (
                      <div
                        key={svc.id}
                        onClick={() => handleToggleService(svc.id)}
                        className={`p-3 rounded-lg border cursor-pointer transition-all flex items-center justify-between gap-3 ${
                          svc.completed
                            ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200'
                            : 'bg-slate-900/80 hover:bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors shrink-0 ${
                              svc.completed
                                ? 'bg-emerald-500 text-black font-black'
                                : 'border-2 border-slate-500 hover:border-amber-400'
                            }`}
                          >
                            {svc.completed ? <CheckCircle2 className="w-4 h-4" /> : null}
                          </button>
                          <div>
                            <span className={`text-sm font-bold ${svc.completed ? 'line-through text-slate-400' : 'text-white'}`}>
                              {svc.description}
                            </span>
                            <div className="text-[11px] text-slate-400">
                              Responsável: {mechanic?.name || 'Mecânico da Oficina'}
                            </div>
                          </div>
                        </div>

                        <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                          svc.completed ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'
                        }`}>
                          {svc.completed ? 'CONCLUÍDO' : 'PENDENTE'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Secao 1.2: Lista de Pecas com Status Simples */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <Package className="w-4 h-4 text-sky-400" />
                    Peças da Ordem de Serviço
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddPartForm(!showAddPartForm)}
                    className="text-xs font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Pedir Peça Extra
                  </button>
                </div>

                {/* Formulario Rapido de Peca Extra */}
                {showAddPartForm && (
                  <div className="mb-3 p-3 bg-slate-900 border border-amber-500/30 rounded-lg animate-fadeIn">
                    <h4 className="text-xs font-bold text-amber-400 mb-2">Solicitar Peça Extra / Insumo</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          placeholder="Nome da peça (ex.: Fluido de Freio DOT4)"
                          value={extraPartName}
                          onChange={(e) => setExtraPartName(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-white"
                        />
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min="1"
                          placeholder="Qtd"
                          value={extraPartQty}
                          onChange={(e) => setExtraPartQty(parseInt(e.target.value) || 1)}
                          className="w-16 px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-white text-center"
                        />
                        <button
                          type="button"
                          onClick={handleAddExtraPart}
                          className="flex-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-black font-bold text-xs rounded transition-colors"
                        >
                          Adicionar
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  {order.parts.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">Nenhuma peça cadastrada nesta O.S.</p>
                  ) : (
                    order.parts.map((p) => {
                      const isSeparada = p.status === 'separada';
                      return (
                        <div
                          key={p.id}
                          className="p-3 bg-slate-900/80 border border-slate-700/60 rounded-lg flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-amber-400 font-mono">
                                {p.quantity}x
                              </span>
                              <span className="text-sm font-bold text-white">
                                {p.description}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-400 font-mono">
                              Código: {p.code || 'N/A'}
                            </span>
                          </div>

                          {/* Botao de Toggle do Status da Peca */}
                          <button
                            type="button"
                            onClick={() => handleTogglePartStatus(p.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                              isSeparada
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
                                : 'bg-amber-500/15 text-amber-300 border-amber-500/40 hover:bg-amber-500/25'
                            }`}
                            title="Clique para alternar o status da peça"
                          >
                            {isSeparada ? '✓ Separada no estoque' : '⏳ Aguardando chegada'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Secao 1.3: Observacao / Achado do Mecanico */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4">
                <h3 className="text-sm font-black text-white flex items-center gap-2 mb-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  Observação / Achado do Mecânico
                </h3>

                <textarea
                  rows={3}
                  value={order.mechanicNotes || ''}
                  onChange={(e) => handleUpdateMechanicNotes(e.target.value)}
                  placeholder="Ex.: Ao desmontar, notei desgaste acentuado na pastilha traseira e coifa rasgada..."
                  className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white focus:border-amber-400 focus:outline-none placeholder:text-slate-500"
                />

                {/* Chips de Atalhos Rapidos */}
                <div className="mt-2">
                  <span className="text-[11px] text-slate-400 block mb-1">
                    Atalhos rápidos para preenchimento:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_FINDINGS.map((chip, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAppendFindingChip(chip)}
                        className="text-[11px] px-2 py-1 bg-slate-900 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-md transition-colors"
                      >
                        + {chip}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ======================================================== */}
          {/* TELA 2: PRONTO PARA ENTREGA (Conferencia & Checklist)     */}
          {/* ======================================================== */}
          {isReady && (
            <>
              {/* Secao 2.1: Resumo de Conferencia */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4">
                <h3 className="text-sm font-black text-white flex items-center gap-2 mb-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  Resumo de Serviços e Peças Executadas
                </h3>

                <div className="space-y-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      Serviços Realizados ({order.services.length})
                    </h4>
                    <div className="bg-slate-900/80 rounded-lg p-2.5 border border-slate-700/50 space-y-1">
                      {order.services.map((s) => (
                        <div key={s.id} className="text-xs text-white flex items-center gap-2">
                          <span className="text-emerald-400 font-black">✓</span>
                          <span>{s.description}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      Peças e Insumos Aplicados ({order.parts.length})
                    </h4>
                    <div className="bg-slate-900/80 rounded-lg p-2.5 border border-slate-700/50 space-y-1">
                      {order.parts.map((p) => (
                        <div key={p.id} className="text-xs text-white flex items-center gap-2">
                          <span className="text-emerald-400 font-black">•</span>
                          <span>{p.quantity}x {p.description}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Secao 2.2: Checklist Rapido de Saida (4 itens essenciais) */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4">
                <h3 className="text-sm font-black text-white flex items-center gap-2 mb-1">
                  <Car className="w-4 h-4 text-emerald-400" />
                  Checklist Rápido de Saída do Pátio
                </h3>
                <p className="text-xs text-slate-400 mb-3">
                  Conferência final de segurança antes de liberar o veículo para o cliente.
                </p>

                <div className="space-y-2">
                  {[
                    {
                      key: 'testDriveDone',
                      label: '1. Teste de rodagem realizado e luzes de advertência apagadas',
                      checked: !!exitInspection.testDriveDone,
                    },
                    {
                      key: 'noLeaksOrTools',
                      label: '2. Ferramentas retiradas do cofre do motor e ausência de vazamentos',
                      checked: !!exitInspection.noLeaksOrTools,
                    },
                    {
                      key: 'cabinClean',
                      label: '3. Cabine, volante e tapetes limpos e higienizados',
                      checked: !!exitInspection.cabinClean,
                    },
                    {
                      key: 'fluidsChecked',
                      label: '4. Nível de fluidos e calibragem dos pneus conferidos',
                      checked: !!exitInspection.fluidsChecked,
                    },
                  ].map((item) => (
                    <div
                      key={item.key}
                      onClick={() =>
                        setExitInspection({
                          ...exitInspection,
                          [item.key]: !item.checked,
                        })
                      }
                      className={`p-3 rounded-lg border cursor-pointer transition-all flex items-center gap-3 ${
                        item.checked
                          ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200'
                          : 'bg-slate-900 border-slate-700 text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        className={`w-5 h-5 rounded flex items-center justify-center shrink-0 ${
                          item.checked ? 'bg-emerald-500 text-black font-black' : 'border border-slate-500'
                        }`}
                      >
                        {item.checked && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </button>
                      <span className="text-xs sm:text-sm font-bold">{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Secao 2.3: Observacao para a Recepcao / Atendimento */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4">
                <h3 className="text-sm font-black text-white flex items-center gap-2 mb-2">
                  <User className="w-4 h-4 text-sky-400" />
                  Observação para a Recepção / Atendimento
                </h3>

                <input
                  type="text"
                  value={exitInspection.notesForReception || ''}
                  onChange={(e) =>
                    setExitInspection({
                      ...exitInspection,
                      notesForReception: e.target.value,
                    })
                  }
                  placeholder="Ex.: Carro testado até 80 km/h, freio 100%, estacionado na vaga 2 com chave na recepção."
                  className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white focus:border-emerald-400 focus:outline-none placeholder:text-slate-500"
                />
              </div>
            </>
          )}

          {/* ======================================================== */}
          {/* TELA 3: AGUARDANDO APROVACAO (Diagnostico & Orcamento)     */}
          {/* ======================================================== */}
          {isWaitingApproval && (
            <>
              {/* Banner de Status */}
              <div className="p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-xl flex items-center gap-3">
                <Clock className="w-5 h-5 text-yellow-400 shrink-0" />
                <div>
                  <h4 className="text-xs font-bold text-yellow-300">Aguardando Autorização do Cliente</h4>
                  <p className="text-[11px] text-yellow-200/80">
                    O orçamento foi formulado. Envie a proposta pelo WhatsApp para autorização.
                  </p>
                </div>
              </div>

              {/* Secao 3.1: Diagnostico e Queixa Inicial */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4">
                <h3 className="text-sm font-black text-white flex items-center gap-2 mb-2">
                  <Wrench className="w-4 h-4 text-amber-400" />
                  Queixa do Cliente & Diagnóstico Técnico
                </h3>

                <div className="mb-3 text-xs bg-slate-900 p-2.5 rounded-lg border border-slate-700 text-slate-300">
                  <span className="font-bold text-amber-400 block mb-0.5">Sintoma Relatado:</span>
                  {order.complaintDescription || 'Nenhum sintoma inicial relatado.'}
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">
                    Parecer Preliminar do Mecânico:
                  </label>
                  <textarea
                    rows={2}
                    value={order.technicalDiagnostic || ''}
                    onChange={(e) => {
                      const updatedOrder = { ...order, technicalDiagnostic: e.target.value };
                      setOrder(updatedOrder);
                      onSaveOrder(updatedOrder);
                    }}
                    placeholder="Descreva o diagnóstico inicial..."
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white focus:border-amber-400 focus:outline-none placeholder:text-slate-500"
                  />

                  {/* Tags Rapidas de Sintomas */}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_SYMPTOMS.map((tag, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAppendSymptomTag(tag)}
                        className="text-[11px] px-2 py-0.5 bg-slate-900 hover:bg-slate-700 text-amber-300 border border-amber-400/30 rounded transition-colors"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Secao 3.2: Pecas e Servicos Sugeridos (SEM MARGENS DE LUCRO NEM CUSTOS) */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-sky-400" />
                    Itens Sugeridos no Orçamento (Valores ao Cliente)
                  </h3>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddServiceForm(!showAddServiceForm)}
                      className="text-xs font-bold text-sky-400 hover:text-sky-300 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Serviço
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddPartForm(!showAddPartForm)}
                      className="text-xs font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Peça
                    </button>
                  </div>
                </div>

                {/* Formulario Rapido de Adicionar Servico */}
                {showAddServiceForm && (
                  <div className="mb-3 p-3 bg-slate-900 border border-sky-500/30 rounded-lg animate-fadeIn">
                    <h4 className="text-xs font-bold text-sky-400 mb-2">Adicionar Serviço ao Orçamento</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          placeholder="Nome do serviço (ex.: Alinhamento e Balanceamento)"
                          value={extraServiceName}
                          onChange={(e) => setExtraServiceName(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-white"
                        />
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          placeholder="Preço (R$)"
                          value={extraServicePrice || ''}
                          onChange={(e) => setExtraServicePrice(parseFloat(e.target.value) || 0)}
                          className="w-20 px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-white text-right"
                        />
                        <button
                          type="button"
                          onClick={handleAddExtraService}
                          className="flex-1 px-3 py-1.5 bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs rounded transition-colors"
                        >
                          Salvar
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Formulario Rapido de Peca */}
                {showAddPartForm && (
                  <div className="mb-3 p-3 bg-slate-900 border border-amber-500/30 rounded-lg animate-fadeIn">
                    <h4 className="text-xs font-bold text-amber-400 mb-2">Adicionar Peça ao Orçamento</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          placeholder="Descrição da peça"
                          value={extraPartName}
                          onChange={(e) => setExtraPartName(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-white"
                        />
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          placeholder="Preço (R$)"
                          value={extraPartPrice || ''}
                          onChange={(e) => setExtraPartPrice(parseFloat(e.target.value) || 0)}
                          className="w-20 px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-white text-right"
                        />
                        <button
                          type="button"
                          onClick={handleAddExtraPart}
                          className="flex-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-black font-bold text-xs rounded transition-colors"
                        >
                          Salvar
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Tabela de Itens para o Cliente */}
                <div className="divide-y divide-slate-700/60 bg-slate-900/60 rounded-lg border border-slate-700/60 overflow-hidden">
                  {order.services.map((s) => (
                    <div key={s.id} className="p-2.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 bg-sky-500/10 text-sky-400 text-[10px] font-bold rounded">
                          Serviço
                        </span>
                        <span className="font-bold text-white">{s.description}</span>
                      </div>
                      <span className="font-mono font-bold text-slate-200">
                        R$ {s.price.toFixed(2)}
                      </span>
                    </div>
                  ))}

                  {order.parts.map((p) => (
                    <div key={p.id} className="p-2.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 bg-amber-500/10 text-amber-400 text-[10px] font-bold rounded">
                          Peça ({p.quantity}x)
                        </span>
                        <span className="font-bold text-white">{p.description}</span>
                      </div>
                      <span className="font-mono font-bold text-slate-200">
                        R$ {p.total.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Total do Orcamento em Evidencia */}
                <div className="mt-3 p-3 bg-slate-950 rounded-lg border border-slate-700 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300">
                    Total do Orçamento ao Cliente:
                  </span>
                  <span className="text-lg font-black text-amber-400 font-mono">
                    R$ {order.netTotal.toFixed(2)}
                  </span>
                </div>
              </div>
            </>
          )}

        </div>

        {/* RODAPE FIXO: 1 Botao Principal em Destaque + Secundarios Discretos */}
        <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          
          {/* Botoes Secundarios */}
          <div className="flex items-center gap-2 w-full sm:w-auto order-2 sm:order-1">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar para o Pátio
            </button>

            {isExecution && (
              <button
                type="button"
                onClick={() => setShowAddPartForm(true)}
                className="hidden sm:inline-flex px-3 py-2.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-amber-400 text-xs font-bold transition-colors items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Peça Extra
              </button>
            )}

            {isReady && (
              <button
                type="button"
                onClick={handleReopenExecution}
                className="w-full sm:w-auto px-3 py-2.5 rounded-xl border border-orange-500/40 hover:bg-orange-500/10 text-orange-400 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reabrir em Execução
              </button>
            )}

            {isWaitingApproval && (
              <button
                type="button"
                onClick={handleApproveAndStart}
                className="w-full sm:w-auto px-3 py-2.5 rounded-xl border border-sky-500/40 hover:bg-sky-500/10 text-sky-400 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                title="Iniciar execução imediatamente no pátio"
              >
                ▶️ Iniciar Execução
              </button>
            )}
          </div>

          {/* BOTAO PRINCIPAL (DESTAQUE GRANDE) */}
          <div className="w-full sm:w-auto order-1 sm:order-2">
            {isExecution && (
              <button
                type="button"
                onClick={handleFinishExecution}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 transform active:scale-95"
              >
                <CheckCircle2 className="w-5 h-5 text-slate-950" />
                ✓ Concluir e Mover para Pronto para Entrega
              </button>
            )}

            {isReady && (
              <button
                type="button"
                onClick={handleConfirmReadyRelease}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 transform active:scale-95"
              >
                <Car className="w-5 h-5 text-slate-950" />
                🚗 Confirmar Liberação para Entrega
              </button>
            )}

            {isWaitingApproval && (
              <button
                type="button"
                onClick={handleSendBudgetWhatsApp}
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 transform active:scale-95"
              >
                <MessageCircle className="w-5 h-5 text-slate-950" />
                📲 Enviar Orçamento no WhatsApp
              </button>
            )}
          </div>

        </div>

      </div>
    </div>
  );
};
