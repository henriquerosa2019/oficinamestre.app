import React, { useState } from 'react';
import {
  ServiceOrder,
  Client,
  Vehicle,
  Mechanic,
  OrderPartItem,
  OrderServiceItem,
  ExitInspection,
  PaymentMethod,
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
  Lock,
  Lightbulb,
  Send,
  CreditCard,
  Banknote,
  QrCode,
  ShieldCheck,
  Check,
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

  // Estado local da O.S. para edição rápida
  const [order, setOrder] = useState<ServiceOrder>(initialOrder);
  
  // Estado para formulário de adicionar peça rápida / achado extra
  const [showAddPartForm, setShowAddPartForm] = useState(false);
  const [extraPartName, setExtraPartName] = useState('');
  const [extraPartQty, setExtraPartQty] = useState(1);
  const [extraPartPrice, setExtraPartPrice] = useState(0);

  // Estado para formulário de adicionar serviço rápido
  const [showAddServiceForm, setShowAddServiceForm] = useState(false);
  const [extraServiceName, setExtraServiceName] = useState('');
  const [extraServicePrice, setExtraServicePrice] = useState(0);

  // Estado de inspeção de saída (para 'pronto')
  const [exitInspection, setExitInspection] = useState<ExitInspection>(
    order.exitInspection || {
      testDriveDone: true,
      noLeaksOrTools: true,
      cabinClean: true,
      fluidsChecked: true,
      notesForReception: '',
    }
  );

  // Estado do Modal de Confirmação & Revisão da Liberação / Entrega WhatsApp
  const [showReleaseModal, setShowReleaseModal] = useState(false);
  const [releaseIsPaid, setReleaseIsPaid] = useState<boolean>(order.isPaid || false);
  const [releasePaymentMethod, setReleasePaymentMethod] = useState<PaymentMethod>(order.paymentMethod || 'pix');
  const [releaseCustomNotes, setReleaseCustomNotes] = useState<string>(
    order.exitInspection?.notesForReception || order.mechanicNotes || ''
  );
  const [editableReleaseMessage, setEditableReleaseMessage] = useState<string>('');

  // Sugestões rápidas de achados do mecânico com acentuação correta
  const QUICK_FINDINGS = [
    'Pastilha dianteira próxima do fim',
    'Vazamento leve no retentor',
    'Correia de acessórios ressecada',
    'Nível de arrefecimento abaixo do mínimo',
    'Bieleta da barra estabilizadora com folga',
    'Pneus dianteiros próximos ao TWI',
    'Disco de freio com rebarba acentuada',
    'Filtro de cabine / ar condicionado saturado',
  ];

  // Tags rápidas de sintomas para diagnóstico (Aguardando Aprovação)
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

  // Métricas de progresso de execução
  const completedServicesCount = order.services.filter((s) => s.completed).length;
  const totalServicesCount = order.services.length;
  const isExecutionComplete = totalServicesCount === 0 || completedServicesCount >= totalServicesCount;

  // Métricas de disponibilidade de peças
  const separatedPartsCount = order.parts.filter((p) => p.status === 'separada').length;
  const pendingPartsCount = order.parts.length - separatedPartsCount;

  // Verifica se o veículo já foi liberado ou WhatsApp já enviado
  const isAlreadyReleased = !!order.deliveryWhatsappSentAt || !!order.releasedAt || status === 'finalizado';

  // --- Handlers de Modificação Operacional ---

  // 1. Alternar checklist de serviço concluído com registro de tempo e mecânico
  const handleToggleService = (serviceId: string) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const mechanicName = mechanic?.name ? mechanic.name.split(' ')[0] : 'Mecânico';

    const updatedServices = order.services.map((s) => {
      if (s.id === serviceId) {
        const nextCompleted = !s.completed;
        return {
          ...s,
          completed: nextCompleted,
          completedAt: nextCompleted ? timeStr : undefined,
          completedBy: nextCompleted ? (s.completedBy || mechanicName) : undefined,
        };
      }
      return s;
    });

    const updatedOrder = { ...order, services: updatedServices, updatedAt: new Date().toISOString() };
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // 2. Alternar status individual da peça (Separada no estoque vs Aguardando chegada)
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

  // 2.1 Marcar todas as peças como Separadas no box em 1 toque
  const handleMarkAllPartsSeparated = () => {
    const updatedParts = order.parts.map((p) => ({
      ...p,
      status: 'separada' as const,
    }));
    const updatedOrder = { ...order, parts: updatedParts, updatedAt: new Date().toISOString() };
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // 3. Atualizar anotação do mecânico
  const handleUpdateMechanicNotes = (notes: string) => {
    const updatedOrder = { ...order, mechanicNotes: notes, updatedAt: new Date().toISOString() };
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // Inserir chip de achado na anotação
  const handleAppendFindingChip = (chipText: string) => {
    const current = order.mechanicNotes ? order.mechanicNotes.trim() : '';
    const newNotes = current ? `${current}\n• ${chipText}` : `• ${chipText}`;
    handleUpdateMechanicNotes(newNotes);
  };

  // Inserir tag de sintoma no diagnóstico
  const handleAppendSymptomTag = (tag: string) => {
    const current = order.technicalDiagnostic ? order.technicalDiagnostic.trim() : '';
    const newDiag = current ? `${current} ${tag}` : tag;
    const updatedOrder = { ...order, technicalDiagnostic: newDiag, updatedAt: new Date().toISOString() };
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // 4. Adicionar Peça Extra / Achado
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

  // 5. Adicionar Serviço Rápido (para orçamento / aprovação)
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

  // --- Ações Principais de Transição de Status ---

  // Ação 1: Concluir e Mover para Pronto para Entrega (Com validação estrita)
  const handleFinishExecution = () => {
    if (!isExecutionComplete) {
      alert(`Não é possível liberar o veículo. Existem ${totalServicesCount - completedServicesCount} serviço(s) pendente(s) no checklist.`);
      return;
    }

    const completedServices = order.services.map((s) => ({
      ...s,
      completed: true,
      completedAt: s.completedAt || new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      completedBy: s.completedBy || (mechanic?.name ? mechanic.name.split(' ')[0] : 'Mecânico'),
    }));

    const updatedOrder: ServiceOrder = {
      ...order,
      status: 'pronto',
      services: completedServices,
      updatedAt: new Date().toISOString(),
    };

    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // Ação 2: Abrir Modal de Liberação & Revisão de Mensagem WhatsApp
  const handleOpenReleaseConfirmation = () => {
    if (!vehicle || !client) {
      alert('Dados do veículo ou cliente incompletos.');
      return;
    }

    const now = new Date();
    const releaseTimeStr = `${now.toLocaleDateString('pt-BR')} às ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

    const generatedMsg = WhatsAppService.generateCarReleaseMessage(order, client, vehicle, {
      releaseTime: releaseTimeStr,
      customNotes: exitInspection.notesForReception || order.mechanicNotes,
      isPaidOverride: releaseIsPaid,
      paymentMethodOverride: releasePaymentMethod,
    });

    setEditableReleaseMessage(generatedMsg);
    setShowReleaseModal(true);
  };

  // Atualizar mensagem gerada quando muda o status de pagamento ou observação
  const handlePaymentToggle = (isPaid: boolean, method?: PaymentMethod) => {
    setReleaseIsPaid(isPaid);
    if (method) setReleasePaymentMethod(method);

    if (vehicle && client) {
      const now = new Date();
      const releaseTimeStr = `${now.toLocaleDateString('pt-BR')} às ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
      const updatedMsg = WhatsAppService.generateCarReleaseMessage(order, client, vehicle, {
        releaseTime: releaseTimeStr,
        customNotes: releaseCustomNotes,
        isPaidOverride: isPaid,
        paymentMethodOverride: method || releasePaymentMethod,
      });
      setEditableReleaseMessage(updatedMsg);
    }
  };

  // Ação 2.1: Confirmar Liberação / Carro Entregue com Envio no WhatsApp
  const handleConfirmReleaseWithWhatsApp = () => {
    const now = new Date();
    const timeStr = `Hoje às ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    const nowIso = now.toISOString();

    const updatedExitInspection: ExitInspection = {
      ...exitInspection,
      releasedAt: nowIso,
      deliveryWhatsappSentAt: timeStr,
      notesForReception: releaseCustomNotes,
    };

    const updatedOrder: ServiceOrder = {
      ...order,
      status: 'finalizado',
      isPaid: releaseIsPaid,
      paymentMethod: releaseIsPaid ? releasePaymentMethod : order.paymentMethod,
      paidAt: releaseIsPaid ? (order.paidAt || nowIso) : order.paidAt,
      exitInspection: updatedExitInspection,
      releasedAt: nowIso,
      deliveryWhatsappSentAt: timeStr,
      finishedAt: nowIso,
      updatedAt: nowIso,
    };

    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);

    // Dispara WhatsApp com o texto revisado
    if (client?.phone) {
      WhatsAppService.openWhatsAppChat(client.phone, editableReleaseMessage);
    }

    setShowReleaseModal(false);
    onClose();
  };

  // Ação 2.2: Apenas Liberar no Pátio (Sem WhatsApp)
  const handleConfirmReleaseOnly = () => {
    const now = new Date();
    const nowIso = now.toISOString();

    const updatedExitInspection: ExitInspection = {
      ...exitInspection,
      releasedAt: nowIso,
      notesForReception: releaseCustomNotes,
    };

    const updatedOrder: ServiceOrder = {
      ...order,
      status: 'finalizado',
      isPaid: releaseIsPaid,
      paymentMethod: releaseIsPaid ? releasePaymentMethod : order.paymentMethod,
      paidAt: releaseIsPaid ? (order.paidAt || nowIso) : order.paidAt,
      exitInspection: updatedExitInspection,
      releasedAt: nowIso,
      finishedAt: nowIso,
      updatedAt: nowIso,
    };

    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
    setShowReleaseModal(false);
    onClose();
  };

  // Ação 3: Reabrir em Execução (Caso precise mexer em algo)
  const handleReopenExecution = () => {
    const updatedOrder: ServiceOrder = {
      ...order,
      status: 'em_andamento',
      updatedAt: new Date().toISOString(),
    };
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
  };

  // Ação 4: Enviar Orçamento no WhatsApp (Aguardando Aprovação)
  const handleSendBudgetWhatsApp = () => {
    if (client?.phone && vehicle) {
      const msg = WhatsAppService.generateBudgetMessage(order, client, vehicle);
      WhatsAppService.openWhatsAppChat(client.phone, msg);
    }
  };

  // Ação 5: Cliente Aprovou -> Iniciar Execução Imediata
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl max-w-4xl w-full max-h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* CABEÇALHO FIXO: Leitura Rápida sem Ruído */}
        <div className="p-4 sm:p-5 bg-slate-950 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            {/* Placa Padrão Mercosul */}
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

          {/* Badge de Status e Botões de Topo */}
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

            {/* Alternar para Edição Administrativa Completa */}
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

        {/* CORPO DO MODAL - ROLÁVEL */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">

          {/* ======================================================== */}
          {/* TELA 1: EM EXECUÇÃO (Checklist, Peças, Achados)          */}
          {/* ======================================================== */}
          {isExecution && (
            <div className="space-y-4">
              
              {/* Layout em 2 colunas no desktop para manter Achados visíveis */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                
                {/* Coluna 1: Checklist de Serviços & Peças (Lado Esquerdo) */}
                <div className="lg:col-span-7 space-y-4">
                  
                  {/* Seção 1.1: Checklist de Serviços com Caixas Grandes e Registro de Tempo */}
                  <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-black text-white flex items-center gap-2">
                        <CheckSquare className="w-4 h-4 text-emerald-400" />
                        Checklist de Serviços / Tarefas
                      </h3>
                      <span className={`text-xs font-mono font-bold px-2.5 py-0.5 rounded-full border ${
                        isExecutionComplete
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-400/10 text-amber-400 border-amber-400/30'
                      }`}>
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
                            className={`p-3 rounded-lg border cursor-pointer transition-all flex items-start justify-between gap-3 ${
                              svc.completed
                                ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200'
                                : 'bg-slate-900/80 hover:bg-slate-900 border-slate-700 text-slate-200 hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <button
                                type="button"
                                className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors shrink-0 mt-0.5 ${
                                  svc.completed
                                    ? 'bg-emerald-500 text-black font-black'
                                    : 'border-2 border-slate-500 hover:border-amber-400'
                                }`}
                              >
                                {svc.completed ? <CheckCircle2 className="w-4 h-4" /> : null}
                              </button>
                              <div>
                                <span className={`text-sm font-bold block ${svc.completed ? 'line-through text-slate-400' : 'text-white'}`}>
                                  {svc.description}
                                </span>
                                
                                {/* Registro de Tempo e Mecânico Executor */}
                                {svc.completed ? (
                                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                                      <Clock className="w-3 h-3 text-emerald-400" />
                                      Concluído às {svc.completedAt || 'Hoje'}
                                    </span>
                                    {svc.completedBy && (
                                      <span className="text-[11px] text-slate-300">
                                        por <strong className="text-white">{svc.completedBy}</strong>
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-[11px] text-slate-400 mt-0.5">
                                    Responsável: {mechanic?.name || 'Mecânico da Oficina'}
                                  </div>
                                )}
                              </div>
                            </div>

                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                              svc.completed ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'
                            }`}>
                              {svc.completed ? 'CONCLUÍDO' : 'PENDENTE'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Seção 1.2: Lista de Peças com Indicador de Disponibilidade */}
                  <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-sky-400" />
                        <h3 className="text-sm font-black text-white">Peças da Ordem de Serviço</h3>
                        
                        {/* Indicador Rápido de Disponibilidade de Peças */}
                        {order.parts.length > 0 && (
                          pendingPartsCount > 0 ? (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 text-amber-400" />
                              {pendingPartsCount} pendente{pendingPartsCount > 1 ? 's' : ''}
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                              Todas no box ({separatedPartsCount}/{order.parts.length})
                            </span>
                          )
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {pendingPartsCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllPartsSeparated}
                            className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 px-2.5 py-1 rounded-md transition-colors flex items-center gap-1"
                            title="Marcar todas as peças como já separadas no box"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Separar Todas
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowAddPartForm(!showAddPartForm)}
                          className="text-xs font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Pedir Peça Extra
                        </button>
                      </div>
                    </div>

                    {/* Formulário Rápido de Peça Extra */}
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
                              className="p-2.5 bg-slate-900/80 border border-slate-700/60 rounded-lg flex items-center justify-between gap-3"
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-amber-400 font-mono">
                                    {p.quantity}x
                                  </span>
                                  <span className="text-xs sm:text-sm font-bold text-white">
                                    {p.description}
                                  </span>
                                </div>
                                <span className="text-[10px] text-slate-400 font-mono">
                                  Código: {p.code || 'N/A'}
                                </span>
                              </div>

                              {/* Botão de Toggle do Status da Peça */}
                              <button
                                type="button"
                                onClick={() => handleTogglePartStatus(p.id)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all border shrink-0 ${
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

                </div>

                {/* Coluna 2: Observação / Achado do Mecânico (Lado Direito em Destaque) */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="bg-slate-800/60 border border-amber-500/30 rounded-xl p-4 shadow-sm flex flex-col justify-between h-full">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-sm font-black text-amber-400 flex items-center gap-2">
                          <Lightbulb className="w-4 h-4 text-amber-400" />
                          Achados do Mecânico (Upsell & Preventiva)
                        </h3>
                      </div>

                      <p className="text-[11px] text-slate-400 mb-2.5">
                        Registrar desgastes extras gera orçamentos complementares aprovados pelo cliente e evita retrabalho.
                      </p>

                      <textarea
                        rows={4}
                        value={order.mechanicNotes || ''}
                        onChange={(e) => handleUpdateMechanicNotes(e.target.value)}
                        placeholder="Ex.: Ao desmontar as rodas dianteiras, notei desgaste acentuado na pastilha traseira e coifa rasgada..."
                        className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white focus:border-amber-400 focus:outline-none placeholder:text-slate-500 mb-3"
                      />

                      {/* Chips de Atalhos Rápidos com Ortografia Padronizada */}
                      <div>
                        <span className="text-[11px] font-bold text-slate-300 block mb-1.5">
                          Toque para inserir achado comum:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_FINDINGS.map((chip, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleAppendFindingChip(chip)}
                              className="text-[10px] px-2 py-1 bg-slate-900 hover:bg-slate-700 text-amber-300/90 border border-slate-700 hover:border-amber-400/50 rounded-md transition-colors text-left"
                            >
                              + {chip}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Dica de Segurança Operacional */}
                    <div className="mt-4 p-2.5 bg-slate-950/70 border border-slate-800 rounded-lg text-[11px] text-slate-400 flex items-start gap-2">
                      <span className="text-amber-400 font-bold shrink-0">🛡️ Dica:</span>
                      <span>Antes de liberar o carro, confira se o cliente foi avisado de qualquer item de desgaste futuro identificado.</span>
                    </div>
                  </div>
                </div>

              </div>

            </div>
          )}

          {/* ======================================================== */}
          {/* TELA 2: PRONTO PARA ENTREGA (Conferência & Checklist)     */}
          {/* ======================================================== */}
          {isReady && (
            <div className="space-y-4">
              
              {/* Alerta / Selo se a entrega já foi registrada ou comprovante enviado */}
              {isAlreadyReleased && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-between gap-3 animate-fadeIn">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                    <div>
                      <h4 className="text-xs font-bold text-emerald-300">
                        Veículo Liberado & Comprovante Enviado
                      </h4>
                      <p className="text-[11px] text-emerald-200/80">
                        Disparado via WhatsApp {order.deliveryWhatsappSentAt || 'recentemente'}.
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-1 bg-emerald-500/20 text-emerald-300 rounded border border-emerald-500/30 shrink-0">
                    ✓ ENVIADO
                  </span>
                </div>
              )}

              {/* Seção 2.1: Resumo de Conferência */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Resumo de Serviços e Peças Executadas
                  </h3>
                  <div className="text-xs font-mono font-bold text-amber-400">
                    Total: R$ {order.netTotal.toFixed(2)} {order.isPaid ? '(PAGO)' : '(A RECEBER)'}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      Serviços Realizados ({order.services.length})
                    </h4>
                    <div className="bg-slate-900/80 rounded-lg p-2.5 border border-slate-700/50 space-y-1 max-h-36 overflow-y-auto">
                      {order.services.map((s) => (
                        <div key={s.id} className="text-xs text-white flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="text-emerald-400 font-black">✓</span>
                            <span>{s.description}</span>
                          </div>
                          {s.completedAt && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              {s.completedAt}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      Peças e Insumos Aplicados ({order.parts.length})
                    </h4>
                    <div className="bg-slate-900/80 rounded-lg p-2.5 border border-slate-700/50 space-y-1 max-h-36 overflow-y-auto">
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

              {/* Seção 2.2: Checklist Rápido de Saída (4 itens essenciais) */}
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

              {/* Seção 2.3: Observação para a Recepção / Atendimento */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-4">
                <h3 className="text-sm font-black text-white flex items-center gap-2 mb-2">
                  <User className="w-4 h-4 text-sky-400" />
                  Observação para a Recepção / Entrega ao Cliente
                </h3>

                <input
                  type="text"
                  value={exitInspection.notesForReception || ''}
                  onChange={(e) => {
                    const notes = e.target.value;
                    setExitInspection({
                      ...exitInspection,
                      notesForReception: notes,
                    });
                    setReleaseCustomNotes(notes);
                  }}
                  placeholder="Ex.: Chave entregue ao cliente, teste de rodagem ok, vaga 2 do pátio."
                  className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-700 rounded-lg text-white focus:border-emerald-400 focus:outline-none placeholder:text-slate-500"
                />
              </div>
            </div>
          )}

          {/* ======================================================== */}
          {/* TELA 3: AGUARDANDO APROVAÇÃO (Diagnóstico & Orçamento)     */}
          {/* ======================================================== */}
          {isWaitingApproval && (
            <div className="space-y-4">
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

              {/* Seção 3.1: Diagnóstico e Queixa Inicial */}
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

                  {/* Tags Rápidas de Sintomas */}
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

              {/* Seção 3.2: Peças e Serviços Sugeridos (SEM MARGENS DE LUCRO NEM CUSTOS) */}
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

                {/* Formulário Rápido de Adicionar Serviço */}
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

                {/* Formulário Rápido de Peça */}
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

                {/* Total do Orçamento em Evidência */}
                <div className="mt-3 p-3 bg-slate-950 rounded-lg border border-slate-700 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-300">
                    Total do Orçamento ao Cliente:
                  </span>
                  <span className="text-lg font-black text-amber-400 font-mono">
                    R$ {order.netTotal.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* RODAPÉ FIXO: 1 Botão Principal em Destaque + Secundários Discretos */}
        <div className="p-3.5 sm:p-4 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          
          {/* Botões Secundários */}
          <div className="flex items-center gap-2 w-full sm:w-auto order-2 sm:order-1">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2 sm:py-2.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Voltar para o Pátio
            </button>

            {isExecution && (
              <button
                type="button"
                onClick={() => setShowAddPartForm(true)}
                className="hidden sm:inline-flex px-3 py-2 sm:py-2.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-amber-400 text-xs font-bold transition-colors items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Peça Extra
              </button>
            )}

            {isReady && (
              <button
                type="button"
                onClick={handleReopenExecution}
                className="w-full sm:w-auto px-3 py-2 sm:py-2.5 rounded-xl border border-orange-500/40 hover:bg-orange-500/10 text-orange-400 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reabrir em Execução
              </button>
            )}

            {isWaitingApproval && (
              <button
                type="button"
                onClick={handleApproveAndStart}
                className="w-full sm:w-auto px-3 py-2 sm:py-2.5 rounded-xl border border-sky-500/40 hover:bg-sky-500/10 text-sky-400 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                title="Iniciar execução imediatamente no pátio"
              >
                ▶️ Iniciar Execução
              </button>
            )}
          </div>

          {/* BOTÃO PRINCIPAL (DESTAQUE GRANDE) */}
          <div className="w-full sm:w-auto order-1 sm:order-2">
            {isExecution && (
              !isExecutionComplete ? (
                <button
                  type="button"
                  disabled
                  className="w-full sm:w-auto px-5 py-2.5 sm:py-3 rounded-xl bg-slate-800/90 text-slate-400 border border-slate-700 font-bold text-xs sm:text-sm cursor-not-allowed flex items-center justify-center gap-2 shadow-none select-none"
                  title="Conclua todos os itens do checklist antes de liberar o veículo para entrega"
                >
                  <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                  Concluir e Mover p/ Entrega (Falta {totalServicesCount - completedServicesCount})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishExecution}
                  className="w-full sm:w-auto px-6 py-2.5 sm:py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2 transform active:scale-95"
                >
                  <CheckCircle2 className="w-5 h-5 text-slate-950 shrink-0" />
                  ✓ Concluir e Mover p/ Entrega
                </button>
              )
            )}

            {/* FASE: PRONTO PARA ENTREGA - Botão explícito de Liberação / Carro Entregue */}
            {isReady && (
              <button
                type="button"
                onClick={handleOpenReleaseConfirmation}
                className="w-full sm:w-auto px-6 py-2.5 sm:py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2 transform active:scale-95"
              >
                {isAlreadyReleased ? (
                  <>
                    <MessageCircle className="w-5 h-5 text-slate-950 shrink-0" />
                    📲 Reenviar Comprovante de Entrega
                  </>
                ) : (
                  <>
                    <Car className="w-5 h-5 text-slate-950 shrink-0" />
                    🚗 Confirmar Liberação / Carro Entregue
                  </>
                )}
              </button>
            )}

            {isWaitingApproval && (
              <button
                type="button"
                onClick={handleSendBudgetWhatsApp}
                className="w-full sm:w-auto px-6 py-2.5 sm:py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2 transform active:scale-95"
              >
                <MessageCircle className="w-5 h-5 text-slate-950 shrink-0" />
                📲 Enviar Orçamento no WhatsApp
              </button>
            )}
          </div>

        </div>

      </div>

      {/* ========================================================================= */}
      {/* MODAL DE CONFIRMAÇÃO & REVISÃO DA LIBERAÇÃO / COMPROVANTE WHATSAPP         */}
      {/* ========================================================================= */}
      {showReleaseModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            
            {/* Header do Diálogo de Liberação */}
            <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg border border-emerald-500/20">
                  <Car className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">
                    Confirmar Liberação & Envio do Comprovante
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    O.S. #{order.orderNumber} • {vehicle?.brand} {vehicle?.model} ({vehicle?.plate})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowReleaseModal(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Conteúdo do Diálogo */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
              
              {/* Status do Cliente e Retirada */}
              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl flex items-center justify-between text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Cliente / Retirada</span>
                  <span className="font-bold text-white text-sm">{client?.name || 'Cliente'}</span>
                  {client?.phone && (
                    <span className="text-slate-400 block text-[11px] font-mono">
                      WhatsApp: {client.phone}
                    </span>
                  )}
                </div>
                <div className="text-right font-mono">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Valor da O.S.</span>
                  <span className="text-base font-black text-amber-400">
                    R$ {order.netTotal.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Status de Pagamento na Retirada */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <Banknote className="w-4 h-4 text-amber-400" />
                    Status do Pagamento na Entrega:
                  </label>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    releaseIsPaid ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-300'
                  }`}>
                    {releaseIsPaid ? 'QUITADO / PAGO' : 'PENDENTE'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handlePaymentToggle(true, releasePaymentMethod)}
                    className={`p-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      releaseIsPaid
                        ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    ✓ Já Pago / Acertou Agora
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePaymentToggle(false)}
                    className={`p-2.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                      !releaseIsPaid
                        ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                        : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Pendente p/ Acerto
                  </button>
                </div>

                {/* Seletor de forma de pagamento quando marcado como pago */}
                {releaseIsPaid && (
                  <div className="pt-2 border-t border-slate-700/60 animate-fadeIn">
                    <span className="text-[11px] text-slate-400 block mb-1.5">Forma de pagamento realizada:</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { id: 'pix', label: 'Pix', icon: QrCode },
                        { id: 'cartao_credito', label: 'Cartão', icon: CreditCard },
                        { id: 'dinheiro', label: 'Dinheiro', icon: Banknote },
                      ].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handlePaymentToggle(true, item.id as PaymentMethod)}
                          className={`px-2 py-1.5 rounded-md border text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
                            releasePaymentMethod === item.id
                              ? 'bg-emerald-500 text-black border-emerald-400 font-black'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          <item.icon className="w-3 h-3" />
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Prévia e Revisão Editável da Mensagem WhatsApp */}
              <div className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <MessageCircle className="w-4 h-4 text-emerald-400" />
                    Revisão da Mensagem de WhatsApp:
                  </label>
                  <span className="text-[10px] text-slate-400">
                    Você pode editar ou adicionar qualquer aviso antes de enviar
                  </span>
                </div>

                <textarea
                  rows={8}
                  value={editableReleaseMessage}
                  onChange={(e) => setEditableReleaseMessage(e.target.value)}
                  className="w-full p-2.5 text-xs bg-slate-950 border border-slate-700 rounded-lg text-emerald-300 font-mono leading-relaxed focus:border-emerald-400 focus:outline-none placeholder:text-slate-600"
                />
              </div>

            </div>

            {/* Ações do Diálogo de Liberação */}
            <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowReleaseModal(false)}
                className="w-full sm:w-auto px-3.5 py-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold transition-colors order-3 sm:order-1"
              >
                Voltar
              </button>

              <div className="flex items-center gap-2 w-full sm:w-auto order-1 sm:order-2 flex-col sm:flex-row">
                <button
                  type="button"
                  onClick={handleConfirmReleaseOnly}
                  className="w-full sm:w-auto px-3.5 py-2.5 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                  title="Libera o veículo do pátio sem disparar mensagem de WhatsApp"
                >
                  <Check className="w-3.5 h-3.5" />
                  Apenas Liberar (Sem WhatsApp)
                </button>

                <button
                  type="button"
                  onClick={handleConfirmReleaseWithWhatsApp}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2 transform active:scale-95"
                >
                  <Send className="w-4 h-4 text-slate-950 shrink-0" />
                  Confirmar Entrega & Enviar WhatsApp
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
