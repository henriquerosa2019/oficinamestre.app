import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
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
  Copy,
  Building2,
  CheckCheck,
  Info,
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
  Edit,
  Trash2,
} from 'lucide-react';
import { WhatsAppService } from '../services/whatsapp';
import { StorageService } from '../services/storage';
import { getOrderStatusVisual } from '../utils/orderStatusBadge';

// Informações Oficiais de Recebimento Pix da Oficina (Itaú - Henrique César Madureira Arantes)
const getWorkshopPixData = () => {
  const p = StorageService.getWorkshopProfile();
  return {
    recipient: p.banking.pixBeneficiaryName || p.corporateName,
    cnpjKey: p.banking.pixKey || p.cnpj,
    pixKeyType: p.banking.pixKeyType || 'cnpj',
    phoneKey: p.phone,
    bank: `${p.banking.bankName} • Agência: ${p.banking.agency} • C/C: ${p.banking.accountNumber}`,
    city: p.banking.pixCity || 'RIO DE JANEIRO',
  };
};

// Normaliza chave Pix conforme especificação BR Code do Banco Central
function normalizePixKey(
  rawKey: string,
  keyType?: 'cnpj' | 'cpf' | 'telefone' | 'email' | 'aleatoria'
): string {
  const trimmed = (rawKey || '').trim();
  if (!trimmed) return '';

  if (keyType === 'email' || trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }

  if (
    keyType === 'aleatoria' ||
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)
  ) {
    return trimmed.toLowerCase();
  }

  const digits = trimmed.replace(/\D/g, '');
  const looksLikePhone =
    keyType === 'telefone' ||
    trimmed.startsWith('+') ||
    /[()]/.test(trimmed);

  if (looksLikePhone) {
    if (!digits) return '';
    if (trimmed.startsWith('+')) {
      return `+${digits}`;
    }
    if (digits.length === 10 || digits.length === 11) {
      return `+55${digits}`;
    }
    if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
      return `+${digits}`;
    }
    return `+${digits}`;
  }

  // CNPJ ou CPF: somente dígitos (sem pontos, barras ou traços)
  if (keyType === 'cnpj' || keyType === 'cpf' || digits.length === 14 || digits.length === 11) {
    return digits;
  }

  return trimmed;
}

// Gerador de Payload Pix EMVCo (Padrão BCB BR Code) com Checksum CRC16-CCITT
function generatePixCode(
  pixKey: string,
  recipientName: string,
  city: string,
  amount: number,
  txid: string = 'OFICINA',
  keyType?: 'cnpj' | 'cpf' | 'telefone' | 'email' | 'aleatoria'
): string {
  const cleanKey = normalizePixKey(pixKey, keyType);
  const cleanName =
    recipientName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 25)
      .trim()
      .toUpperCase() || 'OFICINA';
  const cleanCity =
    city
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9 ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 15)
      .trim()
      .toUpperCase() || 'RIO DE JANEIRO';
  const cleanTxId = (txid || '***').replace(/[^a-zA-Z0-9]/g, '').slice(0, 25) || '***';

  const formatField = (id: string, val: string) => {
    const len = val.length.toString().padStart(2, '0');
    return `${id}${len}${val}`;
  };

  const merchantAccountInfo = formatField('00', 'br.gov.bcb.pix') + formatField('01', cleanKey);
  const amountField = amount > 0 ? formatField('54', amount.toFixed(2)) : '';
  const additionalData = formatField('05', cleanTxId);

  const payload =
    formatField('00', '01') +
    formatField('26', merchantAccountInfo) +
    formatField('52', '0000') +
    formatField('53', '986') +
    amountField +
    formatField('58', 'BR') +
    formatField('59', cleanName) +
    formatField('60', cleanCity) +
    formatField('62', additionalData) +
    '6304';

  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  const crcHex = crc.toString(16).toUpperCase().padStart(4, '0');
  return payload + crcHex;
}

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

  // Informações Oficiais Dinâmicas do Perfil da Oficina
  const WORKSHOP_PIX_INFO = getWorkshopPixData();

  // Estado local da O.S. para edição rápida
  const [order, setOrder] = useState<ServiceOrder>(() => {
    const rawParts = Array.isArray(initialOrder?.parts)
      ? initialOrder.parts
      : typeof initialOrder?.parts === 'string'
      ? (() => {
          try {
            const p = JSON.parse(initialOrder.parts);
            return Array.isArray(p) ? p : [];
          } catch {
            return [];
          }
        })()
      : [];

    const rawServices = Array.isArray(initialOrder?.services)
      ? initialOrder.services
      : typeof initialOrder?.services === 'string'
      ? (() => {
          try {
            const s = JSON.parse(initialOrder.services);
            return Array.isArray(s) ? s : [];
          } catch {
            return [];
          }
        })()
      : [];

    return {
      ...initialOrder,
      parts: rawParts,
      services: rawServices,
    };
  });
  
  // Estado para formulário de adicionar peça rápida / achado extra
  const [showAddPartForm, setShowAddPartForm] = useState(false);
  const [extraPartName, setExtraPartName] = useState('');
  const [extraPartQty, setExtraPartQty] = useState(1);
  const [extraPartPrice, setExtraPartPrice] = useState(0);

  // Estado para edição inline de peça existente (Orçamento / Aprovação / Execução)
  const [editingPartId, setEditingPartId] = useState<string | null>(null);
  const [editPartDescription, setEditPartDescription] = useState('');
  const [editPartQty, setEditPartQty] = useState<number>(1);
  const [editPartUnitPrice, setEditPartUnitPrice] = useState<string>('');

  // Estado para formulário de adicionar serviço rápido
  const [showAddServiceForm, setShowAddServiceForm] = useState(false);
  const [extraServiceName, setExtraServiceName] = useState('');
  const [extraServicePrice, setExtraServicePrice] = useState(0);

  // Estado de inspeção de saída (para 'pronto') — inicia desmarcado para conferência real no pátio
  const [exitInspection, setExitInspection] = useState<ExitInspection>(
    order.exitInspection || {
      testDriveDone: false,
      noLeaksOrTools: false,
      cabinClean: false,
      fluidsChecked: false,
      notesForReception: '',
    }
  );

  // Estado do Modal de Confirmação & Revisão da Liberação / Entrega WhatsApp
  const [showReleaseModal, setShowReleaseModal] = useState(false);
  const [paymentChoice, setPaymentChoice] = useState<'pix' | 'cartao' | 'dinheiro' | 'pendente'>('pix');
  const [releaseIsPaid, setReleaseIsPaid] = useState<boolean>(order.isPaid || false);
  const [releasePaymentMethod, setReleasePaymentMethod] = useState<PaymentMethod>(order.paymentMethod || 'pix');
  
  // Pix States
  const [pixConfirmed, setPixConfirmed] = useState<boolean>(order.isPaid && order.paymentMethod === 'pix');
  const [pixAccount, setPixAccount] = useState<'oficina_cnpj' | 'oficina_celular'>('oficina_cnpj');
  const [copiedPix, setCopiedPix] = useState<boolean>(false);
  const [pixQrDataUrl, setPixQrDataUrl] = useState<string>('');

  const currentPixKey = pixAccount === 'oficina_cnpj' ? WORKSHOP_PIX_INFO.cnpjKey : WORKSHOP_PIX_INFO.phoneKey;
  const currentPixKeyType = pixAccount === 'oficina_cnpj' ? WORKSHOP_PIX_INFO.pixKeyType : 'telefone';
  const currentPixPayload = generatePixCode(
    currentPixKey,
    WORKSHOP_PIX_INFO.recipient,
    WORKSHOP_PIX_INFO.city,
    order.netTotal,
    '***',
    currentPixKeyType
  );

  useEffect(() => {
    let active = true;
    if (!showReleaseModal || paymentChoice !== 'pix' || !currentPixPayload) {
      return;
    }
    QRCode.toDataURL(currentPixPayload, {
      width: 360,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setPixQrDataUrl(url);
      })
      .catch((err) => {
        console.error('Erro ao gerar QR Code Pix:', err);
        if (active) setPixQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [showReleaseModal, paymentChoice, currentPixPayload]);

  // Cartão States
  const [cardType, setCardType] = useState<'debito' | 'credito'>(order.paymentMethod === 'cartao_debito' ? 'debito' : 'credito');
  const [cardInstallments, setCardInstallments] = useState<number>(order.installments || 1);

  // Dinheiro States
  const [cashGiven, setCashGiven] = useState<string>('');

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

  const worksheetBodyRef = useRef<HTMLDivElement | null>(null);
  const releaseBodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const resetScroll = () => {
      if (worksheetBodyRef.current) worksheetBodyRef.current.scrollTop = 0;
    };
    resetScroll();
    const rafId = requestAnimationFrame(resetScroll);
    return () => cancelAnimationFrame(rafId);
  }, [status, isOpen]);

  useEffect(() => {
    if (!showReleaseModal) return;
    const resetScroll = () => {
      if (releaseBodyRef.current) releaseBodyRef.current.scrollTop = 0;
    };
    resetScroll();
    const rafId = requestAnimationFrame(resetScroll);
    return () => cancelAnimationFrame(rafId);
  }, [showReleaseModal]);

  // Métricas de progresso de execução
  const completedServicesCount = order.services.filter((s) => s.completed).length;
  const totalServicesCount = order.services.length;
  const isExecutionComplete = totalServicesCount === 0 || completedServicesCount >= totalServicesCount;

  // Métricas de disponibilidade de peças
  const separatedPartsCount = order.parts.filter((p) => p.status === 'separada').length;
  const pendingPartsCount = order.parts.length - separatedPartsCount;

  // Verifica se o veículo já foi liberado ou WhatsApp já enviado
  const isAlreadyReleased = !!order.deliveryWhatsappSentAt || !!order.releasedAt || status === 'finalizado';

  // Conferência obrigatória do checklist rápido de saída (4 itens)
  const exitChecklistItemsDone = [
    exitInspection.testDriveDone,
    exitInspection.noLeaksOrTools,
    exitInspection.cabinClean,
    exitInspection.fluidsChecked,
  ].filter(Boolean).length;
  const isExitChecklistComplete = exitChecklistItemsDone === 4;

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

    const unitPrice = extraPartPrice > 0 ? extraPartPrice : (matchedPart?.sellPrice ?? 0);
    const unitCost = matchedPart?.costPrice ?? (unitPrice * 0.6);
    const total = Math.round(unitPrice * extraPartQty * 100) / 100;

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

  // 4.1 Recalcular totais da O.S. após editar ou excluir peça
  const recalcOrderWithParts = (updatedParts: OrderPartItem[]): ServiceOrder => {
    const partsTotal = updatedParts.reduce(
      (acc, p) => acc + (Number(p.total) || Number(p.unitPrice || 0) * Number(p.quantity || 1)),
      0
    );
    const partsCostTotal = updatedParts.reduce(
      (acc, p) => acc + Number(p.unitCost || 0) * Number(p.quantity || 1),
      0
    );
    const grossTotal = partsTotal + (Number(order.servicesTotal) || 0);
    const netTotal = Math.max(0, grossTotal - (Number(order.discount) || 0));
    const netProfit = netTotal - partsCostTotal - (Number(order.mechanicsCommissionTotal) || 0);
    const profitMarginPercent = netTotal > 0 ? (netProfit / netTotal) * 100 : 0;

    return {
      ...order,
      parts: updatedParts,
      partsTotal: Math.round(partsTotal * 100) / 100,
      partsCostTotal: Math.round(partsCostTotal * 100) / 100,
      grossTotal: Math.round(grossTotal * 100) / 100,
      netTotal: Math.round(netTotal * 100) / 100,
      netProfit: Math.round(netProfit * 100) / 100,
      profitMarginPercent,
      updatedAt: new Date().toISOString(),
    };
  };

  const handleStartEditPart = (part: OrderPartItem) => {
    setEditingPartId(part.id);
    setEditPartDescription(part.description);
    setEditPartQty(Math.max(1, Number(part.quantity) || 1));
    setEditPartUnitPrice(String(Number(part.unitPrice) || 0));
  };

  const handleSaveEditedPart = (partId: string) => {
    const desc = editPartDescription.trim();
    if (!desc) return;
    const qty = Math.max(1, Number(editPartQty) || 1);
    const cleanedPriceStr = editPartUnitPrice.trim().replace(/[^\d.,]/g, '');
    const parsedPrice = cleanedPriceStr.includes(',')
      ? parseFloat(cleanedPriceStr.replace(/\./g, '').replace(',', '.'))
      : parseFloat(cleanedPriceStr);
    const unitPrice = Math.max(0, isNaN(parsedPrice) ? 0 : parsedPrice);
    const total = Math.round(unitPrice * qty * 100) / 100;

    const updatedParts = order.parts.map((p) =>
      p.id === partId
        ? {
            ...p,
            description: desc,
            quantity: qty,
            unitPrice,
            total,
          }
        : p
    );

    const updatedOrder = recalcOrderWithParts(updatedParts);
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
    setEditingPartId(null);
  };

  const handleDeletePartFromWorksheet = (partId: string) => {
    const updatedParts = order.parts.filter((p) => p.id !== partId);
    const updatedOrder = recalcOrderWithParts(updatedParts);
    setOrder(updatedOrder);
    onSaveOrder(updatedOrder);
    if (editingPartId === partId) {
      setEditingPartId(null);
    }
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

  // Helper para atualizar texto do WhatsApp em tempo real com detalhes de pagamento
  const refreshWhatsAppMessage = (
    choice: 'pix' | 'cartao' | 'dinheiro' | 'pendente',
    isPaid: boolean,
    method: PaymentMethod,
    cType: 'debito' | 'credito',
    inst: number,
    cashVal: number,
    accKey: 'oficina_cnpj' | 'oficina_celular'
  ) => {
    if (!vehicle || !client) return;

    const now = new Date();
    const releaseTimeStr = `${now.toLocaleDateString('pt-BR')} às ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    const change = cashVal > order.netTotal ? cashVal - order.netTotal : 0;
    const accountName = accKey === 'oficina_cnpj'
      ? `${WORKSHOP_PIX_INFO.recipient} / CNPJ ${WORKSHOP_PIX_INFO.cnpjKey}`
      : `${WORKSHOP_PIX_INFO.recipient} / Celular ${WORKSHOP_PIX_INFO.phoneKey}`;

    const updatedMsg = WhatsAppService.generateCarReleaseMessage(order, client, vehicle, {
      releaseTime: releaseTimeStr,
      customNotes: releaseCustomNotes,
      isPaidOverride: isPaid,
      paymentMethodOverride: method,
      paymentDetails: {
        cardType: cType,
        installments: inst,
        cashGiven: cashVal > 0 ? cashVal : undefined,
        change: change > 0 ? change : undefined,
        pixConfirmed: isPaid,
        accountName,
      },
    });
    setEditableReleaseMessage(updatedMsg);
  };

  // Ação 2: Abrir Modal de Liberação & Revisão de Mensagem WhatsApp
  const handleOpenReleaseConfirmation = () => {
    if (!vehicle || !client) {
      alert('Dados do veículo ou cliente incompletos.');
      return;
    }

    if (!isAlreadyReleased && !isExitChecklistComplete) {
      alert(`Confira todos os 4 itens do Checklist Rápido de Saída do Pátio antes de liberar o veículo (Falta ${4 - exitChecklistItemsDone}).`);
      return;
    }

    // Inicializa escolhas baseadas no estado da OS
    const initialPaid = order.isPaid || false;
    const initialMethod = order.paymentMethod || 'pix';
    let initChoice: 'pix' | 'cartao' | 'dinheiro' | 'pendente' = 'pix';

    if (initialPaid) {
      if (initialMethod === 'pix') initChoice = 'pix';
      else if (initialMethod === 'cartao_credito' || initialMethod === 'cartao_debito') initChoice = 'cartao';
      else if (initialMethod === 'dinheiro') initChoice = 'dinheiro';
    } else {
      initChoice = 'pix';
    }

    const initPixConfirmed = initialPaid && initialMethod === 'pix';
    setPaymentChoice(initChoice);
    setReleaseIsPaid(initialPaid);
    setReleasePaymentMethod(initialMethod);
    setPixConfirmed(initPixConfirmed);

    refreshWhatsAppMessage(
      initChoice,
      initialPaid,
      initialMethod,
      cardType,
      cardInstallments,
      Number(cashGiven) || 0,
      pixAccount
    );

    setShowReleaseModal(true);
  };

  // 1. Ao Clicar em Pix: exibe QR Code da oficina e aguarda confirmação no extrato
  const handleSelectPixTab = () => {
    setPaymentChoice('pix');
    setReleasePaymentMethod('pix');
    setReleaseIsPaid(pixConfirmed);
    refreshWhatsAppMessage('pix', pixConfirmed, 'pix', cardType, cardInstallments, Number(cashGiven) || 0, pixAccount);
  };

  // Alternar chave Pix da oficina
  const handleSwitchPixAccount = (acc: 'oficina_cnpj' | 'oficina_celular') => {
    setPixAccount(acc);
    refreshWhatsAppMessage('pix', pixConfirmed, 'pix', cardType, cardInstallments, Number(cashGiven) || 0, acc);
  };

  // Regra de segurança no Pix: confirmar no extrato bancário da oficina
  const handleTogglePixConfirmation = () => {
    const nextState = !pixConfirmed;
    setPixConfirmed(nextState);
    setReleaseIsPaid(nextState);
    refreshWhatsAppMessage('pix', nextState, 'pix', cardType, cardInstallments, Number(cashGiven) || 0, pixAccount);
  };

  // Copiar código Copia e Cola do Pix
  const handleCopyPixCode = async () => {
    const code = currentPixPayload;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        throw new Error('Clipboard API indisponível');
      }
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = code;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedPix(true);
    setTimeout(() => setCopiedPix(false), 3000);
  };

  // 2. Ao Clicar em Cartão: 1 clique para registrar, com opção rápida de débito/crédito e parcelas
  const handleSelectCardTab = () => {
    setPaymentChoice('cartao');
    const method: PaymentMethod = cardType === 'debito' ? 'cartao_debito' : 'cartao_credito';
    setReleasePaymentMethod(method);
    setReleaseIsPaid(true); // 1 clique marca como quitado
    refreshWhatsAppMessage('cartao', true, method, cardType, cardInstallments, 0, pixAccount);
  };

  const handleSwitchCardType = (type: 'debito' | 'credito') => {
    setCardType(type);
    const method: PaymentMethod = type === 'debito' ? 'cartao_debito' : 'cartao_credito';
    setReleasePaymentMethod(method);
    setReleaseIsPaid(true);
    refreshWhatsAppMessage('cartao', true, method, type, cardInstallments, 0, pixAccount);
  };

  const handleSwitchCardInstallments = (inst: number) => {
    setCardInstallments(inst);
    refreshWhatsAppMessage('cartao', true, 'cartao_credito', 'credito', inst, 0, pixAccount);
  };

  // 3. Ao Clicar em Dinheiro: 1 clique para registrar, com calculadora de troco opcional
  const handleSelectCashTab = () => {
    setPaymentChoice('dinheiro');
    setReleasePaymentMethod('dinheiro');
    setReleaseIsPaid(true); // 1 clique marca como quitado
    refreshWhatsAppMessage('dinheiro', true, 'dinheiro', cardType, cardInstallments, Number(cashGiven) || 0, pixAccount);
  };

  const handleCashGivenChange = (valStr: string) => {
    setCashGiven(valStr);
    const num = parseFloat(valStr) || 0;
    refreshWhatsAppMessage('dinheiro', true, 'dinheiro', cardType, cardInstallments, num, pixAccount);
  };

  // 4. Ao Clicar em Pendente: veículo liberado para acerto posterior na recepção
  const handleSelectPendingTab = () => {
    setPaymentChoice('pendente');
    setReleaseIsPaid(false);
    refreshWhatsAppMessage('pendente', false, order.paymentMethod || 'pix', cardType, cardInstallments, 0, pixAccount);
  };

  // Ação 2.1: Confirmar Liberação / Carro Entregue com Envio no WhatsApp
  const handleConfirmReleaseWithWhatsApp = () => {
    if (!isAlreadyReleased && !isExitChecklistComplete) {
      alert(`Confira todos os 4 itens do Checklist Rápido de Saída do Pátio antes de liberar o veículo (Falta ${4 - exitChecklistItemsDone}).`);
      return;
    }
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
      installments: paymentChoice === 'cartao' && cardType === 'credito' ? cardInstallments : 1,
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
    if (!isAlreadyReleased && !isExitChecklistComplete) {
      alert(`Confira todos os 4 itens do Checklist Rápido de Saída do Pátio antes de liberar o veículo (Falta ${4 - exitChecklistItemsDone}).`);
      return;
    }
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
      installments: paymentChoice === 'cartao' && cardType === 'credito' ? cardInstallments : 1,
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
      <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[94vh] flex flex-col shadow-2xl overflow-hidden text-slate-800">
        
        {/* CABEÇALHO FIXO: Leitura Rápida sem Ruído */}
        <div className="p-4 sm:p-5 bg-white border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            {/* Placa Destacada Preto e Amarelo */}
            <div
              className="min-w-[70px] px-2 h-11 rounded-lg flex flex-col items-center justify-center font-mono shadow-sm shrink-0"
              style={{
                backgroundColor: '#000000',
                border: '1px solid rgba(253, 224, 71, 0.55)',
                color: '#fde047',
              }}
            >
              <span className="text-[9px] font-black leading-none tracking-widest" style={{ color: '#fde047', opacity: 0.85 }}>
                BR
              </span>
              <span className="text-sm font-black tracking-wider mt-0.5" style={{ color: '#fde047' }}>
                {vehicle?.plate || 'S/PLACA'}
              </span>
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-black px-2 py-0.5 rounded shadow-sm inline-flex items-center" style={{ backgroundColor: "#000000", color: "#fde047", border: "1px solid rgba(253, 224, 71, 0.4)" }}>
                  {order.orderNumber}
                </span>
                <h2 className="text-base sm:text-lg font-black text-slate-900 leading-tight">
                  {vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Veículo'}
                </h2>
                {vehicle?.year && (
                  <span className="text-xs text-slate-400">({vehicle.year})</span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-600 mt-1 flex-wrap">
                <span className="flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <strong className="text-slate-900">{client?.name || 'Cliente'}</strong>
                </span>
                {client?.phone && (
                  <span className="text-slate-500 text-[11px] font-mono">
                    • Tel: {client.phone}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Badge de Status e Botões de Topo */}
          <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
            {/* Status Visual com cores oficiais */}
            {(() => {
              const statusVisual = getOrderStatusVisual(status);
              return (
                <span
                  className="px-3 py-1 rounded-lg text-xs font-black inline-flex items-center gap-1.5 shadow-sm"
                  style={{
                    backgroundColor: statusVisual.backgroundColor,
                    color: statusVisual.color,
                    border: `1px solid ${statusVisual.borderColor}`,
                  }}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${statusVisual.pulse ? 'animate-pulse' : ''}`}
                    style={{ backgroundColor: statusVisual.color }}
                  ></span>
                  {statusVisual.label}
                </span>
              );
            })()}

            {/* Alternar para Edição Administrativa Completa */}
            <button
              type="button"
              onClick={() => onOpenFullOrderModal(order)}
              className="p-1.5 text-xs text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg border border-slate-200 transition-colors flex items-center gap-1"
              title="Abrir formulário administrativo completo da O.S."
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="hidden md:inline">O.S. Completa</span>
            </button>

            {/* Fechar */}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* CORPO DO MODAL - ROLÁVEL */}
        <div ref={worksheetBodyRef} className="flex-1 overflow-y-auto p-4 sm:p-5 pb-8 space-y-5 bg-[#f8fafc]">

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
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                    <div className="p-3 rounded-lg flex items-center justify-between mb-3.5 shadow-sm" style={{ backgroundColor: "#000000", color: "#fde047", border: "1px solid rgba(253, 224, 71, 0.5)" }}>
                      <h3 className="text-xs sm:text-sm font-black flex items-center gap-2" style={{ color: "#fde047" }}>
                        <CheckSquare className="w-4 h-4 text-yellow-300" style={{ color: "#fde047" }} />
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
                                ? 'bg-emerald-50 border-2 border-emerald-400 text-emerald-950 font-bold'
                                : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-sm'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <button
                                type="button"
                                className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors shrink-0 mt-0.5 ${
                                  svc.completed
                                    ? 'bg-emerald-600 text-white font-black'
                                    : 'border-2 border-slate-300 hover:border-slate-800 bg-white'
                                }`}
                              >
                                {svc.completed ? <CheckCircle2 className="w-4 h-4" /> : null}
                              </button>
                              <div>
                                <span className={`text-sm font-bold block ${svc.completed ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                                  {svc.description}
                                </span>
                                
                                {/* Registro de Tempo e Mecânico Executor */}
                                {svc.completed ? (
                                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded border border-emerald-300">
                                      <Clock className="w-3 h-3 text-emerald-700" />
                                      Concluído às {svc.completedAt || 'Hoje'}
                                    </span>
                                    {svc.completedBy && (
                                      <span className="text-[11px] text-slate-600">
                                        por <strong className="text-slate-900">{svc.completedBy}</strong>
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <div className="text-[11px] text-slate-500 mt-0.5">
                                    Responsável: {mechanic?.name || 'Mecânico da Oficina'}
                                  </div>
                                )}
                              </div>
                            </div>

                            <span className={`text-[10px] font-black px-2 py-0.5 rounded shrink-0 ${
                              svc.completed ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}>
                              {svc.completed ? 'CONCLUÍDO' : 'PENDENTE'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Seção 1.2: Lista de Peças com Indicador de Disponibilidade */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                    {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
                    <div
                      className="p-3 rounded-lg flex items-center justify-between gap-2 mb-3.5 shadow-sm"
                      style={{ backgroundColor: "#000000", color: "#fde047", border: "1px solid rgba(253, 224, 71, 0.5)" }}
                    >
                      <h3 className="text-xs sm:text-sm font-black flex items-center gap-2" style={{ color: "#fde047" }}>
                        <Package className="w-4 h-4 text-yellow-300" style={{ color: "#fde047" }} />
                        Peças da Ordem de Serviço
                      </h3>
                      
                      {/* Indicador Rápido de Disponibilidade de Peças */}
                      {order.parts.length > 0 && (
                        pendingPartsCount > 0 ? (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 text-slate-950" />
                            {pendingPartsCount} pendente{pendingPartsCount > 1 ? 's' : ''}
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-slate-950" />
                            Todas no box ({separatedPartsCount}/{order.parts.length})
                          </span>
                        )
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2 mb-3">
                      {pendingPartsCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllPartsSeparated}
                          className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 px-2.5 py-1 rounded-md transition-colors flex items-center gap-1"
                          title="Marcar todas as peças como já separadas no box"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Separar Todas
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowAddPartForm(!showAddPartForm)}
                        className="text-xs font-bold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-300 px-2.5 py-1 rounded-md flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Pedir Peça Extra
                      </button>
                    </div>

                    {/* Formulário Rápido de Peça Extra */}
                    {showAddPartForm && (
                      <div className="mb-3 p-3 bg-slate-900 border border-amber-500/30 rounded-lg animate-fadeIn">
                        <h4 className="text-xs font-bold text-amber-400 mb-2">Solicitar Peça Extra / Insumo</h4>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <div className="sm:col-span-2">
                            <input
                              type="text"
                              placeholder="Nome da peça (ex.: Fluido de Freio DOT4)"
                              value={extraPartName}
                              onChange={(e) => setExtraPartName(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-white"
                            />
                          </div>
                          <div className="flex gap-2 sm:col-span-2">
                            <input
                              type="number"
                              min="1"
                              placeholder="Qtd"
                              value={extraPartQty}
                              onChange={(e) => setExtraPartQty(parseInt(e.target.value) || 1)}
                              className="w-16 px-2 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-white text-center"
                            />
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              inputMode="decimal"
                              placeholder="Valor (R$)"
                              value={extraPartPrice || ''}
                              onChange={(e) => setExtraPartPrice(parseFloat(e.target.value) || 0)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && extraPartName.trim()) {
                                  e.preventDefault();
                                  handleAddExtraPart();
                                }
                              }}
                              className="w-24 px-2 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-white text-right"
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
                          const isEditingThis = editingPartId === p.id;
                          const unitVal = Number(p.unitPrice) || 0;
                          const totalVal = p.total || unitVal * (Number(p.quantity) || 1);
                          return (
                            <div
                              key={p.id}
                              className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg shadow-xs"
                            >
                              {isEditingThis ? (
                                <div className="space-y-2">
                                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                    <input
                                      type="text"
                                      value={editPartDescription}
                                      onChange={(e) => setEditPartDescription(e.target.value)}
                                      placeholder="Descrição da peça"
                                      aria-label="Descrição da peça"
                                      className="sm:col-span-6 w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 font-semibold"
                                    />
                                    <div className="sm:col-span-3 flex items-center gap-1">
                                      <span className="text-[11px] font-bold text-slate-600">Qtd:</span>
                                      <input
                                        type="number"
                                        min="1"
                                        inputMode="numeric"
                                        value={editPartQty}
                                        onChange={(e) => setEditPartQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                                        aria-label="Quantidade"
                                        className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 text-center font-bold"
                                      />
                                    </div>
                                    <div className="sm:col-span-3 flex items-center gap-1">
                                      <span className="text-[11px] font-bold text-slate-600">R$</span>
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        value={editPartUnitPrice}
                                        onChange={(e) => setEditPartUnitPrice(e.target.value.replace(/[^\d.,]/g, ''))}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleSaveEditedPart(p.id);
                                          }
                                        }}
                                        placeholder="Valor unit."
                                        aria-label="Valor unitário"
                                        className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 text-right font-bold"
                                      />
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setEditingPartId(null)}
                                      className="px-2.5 py-1 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-200 rounded"
                                    >
                                      Cancelar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSaveEditedPart(p.id)}
                                      className="px-3 py-1 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-black rounded flex items-center gap-1"
                                    >
                                      <Check className="w-3.5 h-3.5" /> Salvar
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-black text-amber-700 font-mono bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                        {p.quantity}x
                                      </span>
                                      <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                                        {p.description}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono mt-0.5 flex-wrap">
                                      <span>Código: {p.code || 'N/A'}</span>
                                      <span>•</span>
                                      <span>Unit.: R$ {unitVal.toFixed(2)}</span>
                                      <span>•</span>
                                      <span className="font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-200">
                                        Total: R$ {(totalVal || 0).toFixed(2)}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {/* Botão de Toggle do Status da Peça */}
                                    <button
                                      type="button"
                                      onClick={() => handleTogglePartStatus(p.id)}
                                      className={`px-2.5 py-1.5 rounded-lg text-xs font-black transition-all border shrink-0 ${
                                        isSeparada
                                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200'
                                          : 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200'
                                      }`}
                                      title="Clique para alternar o status da peça"
                                    >
                                      {isSeparada ? '✓ Separada no estoque' : '⏳ Aguardando chegada'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditPart(p)}
                                      title="Editar peça, quantidade e valor"
                                      aria-label={`Editar ${p.description}`}
                                      className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:text-amber-700 hover:border-amber-400 transition-colors"
                                    >
                                      <Edit className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePartFromWorksheet(p.id)}
                                      title="Excluir peça"
                                      aria-label={`Excluir ${p.description}`}
                                      className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700 transition-colors"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                </div>

                {/* Coluna 2: Observação / Achado do Mecânico (Lado Direito em Destaque) */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col justify-between h-full">
                    <div>
                      {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
                      <div
                        className="p-3 rounded-lg flex items-center justify-between mb-3 shadow-sm"
                        style={{ backgroundColor: "#000000", color: "#fde047", border: "1px solid rgba(253, 224, 71, 0.5)" }}
                      >
                        <h3 className="text-xs sm:text-sm font-black flex items-center gap-2" style={{ color: "#fde047" }}>
                          <Lightbulb className="w-4 h-4 text-yellow-300" style={{ color: "#fde047" }} />
                          Achados do Mecânico (Upsell & Preventiva)
                        </h3>
                        <span className="text-[10px] font-bold opacity-80" style={{ color: "#fde047" }}>Preventiva</span>
                      </div>

                      <p className="text-[11px] text-slate-500 mb-2.5">
                        Registrar desgastes extras gera orçamentos complementares aprovados pelo cliente e evita retrabalho.
                      </p>

                      <textarea
                        rows={4}
                        value={order.mechanicNotes || ''}
                        onChange={(e) => handleUpdateMechanicNotes(e.target.value)}
                        placeholder="Ex.: Ao desmontar as rodas dianteiras, notei desgaste acentuado na pastilha traseira e coifa rasgada..."
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:bg-white focus:border-slate-800 focus:outline-none placeholder:text-slate-400 mb-3 shadow-inner"
                      />

                      {/* Chips de Atalhos Rápidos com Ortografia Padronizada */}
                      <div>
                        <span className="text-[11px] font-bold text-slate-700 block mb-1.5">
                          Toque para inserir achado comum:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_FINDINGS.map((chip, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleAppendFindingChip(chip)}
                              className="text-[10px] px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-md transition-colors text-left"
                            >
                              + {chip}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Dica de Segurança Operacional */}
                    <div className="mt-4 p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 flex items-start gap-2">
                      <span className="text-amber-700 font-bold shrink-0">🛡️ Dica:</span>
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
                <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl flex items-center justify-between gap-3 animate-fadeIn">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div>
                      <h4 className="text-xs font-black text-emerald-950">
                        Veículo Liberado & Comprovante Enviado
                      </h4>
                      <p className="text-[11px] text-emerald-700 font-medium">
                        Disparado via WhatsApp {order.deliveryWhatsappSentAt || 'recentemente'}.
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-black px-2.5 py-1 bg-emerald-600 text-white rounded-md shrink-0 shadow-sm">
                    ✓ ENVIADO
                  </span>
                </div>
              )}

              {/* TÓPICO 1: Resumo de Serviços e Peças Executadas */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3.5">
                
                {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
                <div
                  className="p-3 sm:p-3.5 rounded-lg flex items-center justify-between gap-2 shadow-sm"
                  style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.5)' }}
                >
                  <h3 className="text-xs sm:text-sm font-black flex items-center gap-2" style={{ color: '#fde047' }}>
                    <CheckCircle2 className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
                    Resumo de Serviços e Peças Executadas
                  </h3>
                  <div className="text-xs font-mono font-black" style={{ color: '#fde047' }}>
                    Total: R$ {order.netTotal.toFixed(2)} {order.isPaid ? '(PAGO)' : '(A RECEBER)'}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div>
                    <h4 className="text-xs font-black text-slate-600 uppercase tracking-wider mb-2 flex items-center justify-between">
                      <span>Serviços Realizados ({order.services.length})</span>
                      <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        100% Concluídos
                      </span>
                    </h4>
                    <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 space-y-2 max-h-44 overflow-y-auto">
                      {order.services.map((s) => (
                        <div key={s.id} className="text-xs text-slate-800 flex items-center justify-between gap-2 py-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-emerald-600 font-black">✓</span>
                            <span className="font-bold">{s.description}</span>
                          </div>
                          {s.completedAt && (
                            <span className="text-[10px] text-slate-500 font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200 shrink-0">
                              {s.completedAt}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-black text-slate-600 uppercase tracking-wider mb-2 flex items-center justify-between">
                      <span>Peças e Insumos Aplicados ({order.parts.length})</span>
                      <span className="text-[10px] font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        Separadas no Box
                      </span>
                    </h4>
                    <div className="bg-slate-50 rounded-lg p-3 border border-slate-200 space-y-2 max-h-44 overflow-y-auto">
                      {order.parts.map((p) => {
                        const partVal = typeof p.total === 'number' && p.total > 0
                          ? p.total
                          : (Number(p.unitPrice || 0) * Number(p.quantity || 1));
                        return (
                          <div key={p.id} className="text-xs text-slate-800 flex items-center justify-between py-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-emerald-600 font-black">•</span>
                              <span className="font-bold">{p.quantity}x {p.description}</span>
                            </div>
                            <span className="font-mono font-bold text-slate-700 text-[11px] bg-slate-200/60 px-1.5 py-0.2 rounded">
                              R$ {partVal.toFixed(2)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* TÓPICO 2: Checklist Rápido de Saída do Pátio */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
                
                {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
                <div
                  className="p-3 sm:p-3.5 rounded-lg flex items-center justify-between gap-2 shadow-sm"
                  style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.5)' }}
                >
                  <h3 className="text-xs sm:text-sm font-black flex items-center gap-2" style={{ color: '#fde047' }}>
                    <Car className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
                    Checklist Rápido de Saída do Pátio
                  </h3>
                  <span className="text-[11px] font-bold opacity-90 font-mono" style={{ color: '#fde047' }}>
                    {exitChecklistItemsDone}/4 conferidos
                  </span>
                </div>

                <p className="text-xs text-slate-500 font-medium">
                  Conferência final obrigatória: marque todos os 4 itens antes de liberar o veículo para o cliente.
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
                      onClick={() => {
                        const nextInspection: ExitInspection = {
                          ...exitInspection,
                          [item.key]: !item.checked,
                        };
                        setExitInspection(nextInspection);
                        const updatedOrder: ServiceOrder = {
                          ...order,
                          exitInspection: nextInspection,
                          updatedAt: new Date().toISOString(),
                        };
                        setOrder(updatedOrder);
                        onSaveOrder(updatedOrder);
                      }}
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center gap-3 ${
                        item.checked
                          ? 'bg-emerald-50 border-2 border-emerald-500 text-emerald-950 font-bold shadow-sm'
                          : 'bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        className={`w-5 h-5 rounded flex items-center justify-center shrink-0 ${
                          item.checked ? 'bg-emerald-600 text-white font-black' : 'border-2 border-slate-300 bg-white'
                        }`}
                      >
                        {item.checked && <CheckCircle2 className="w-3.5 h-3.5" />}
                      </button>
                      <span className="text-xs sm:text-sm font-semibold">{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* TÓPICO 3: Observação para a Recepção / Entrega ao Cliente */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
                
                {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
                <div
                  className="p-3 sm:p-3.5 rounded-lg flex items-center gap-2 shadow-sm"
                  style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.5)' }}
                >
                  <User className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
                  <h3 className="text-xs sm:text-sm font-black" style={{ color: '#fde047' }}>
                    Observação para a Recepção / Entrega ao Cliente
                  </h3>
                </div>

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
                  className="w-full px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-medium focus:border-slate-900 focus:bg-white focus:outline-none placeholder:text-slate-400"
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
              {(() => {
                const statusVisual = getOrderStatusVisual(status);
                return (
                  <div
                    className="p-3.5 rounded-xl flex items-center gap-3 shadow-sm"
                    style={{
                      backgroundColor: statusVisual.backgroundColor,
                      border: `1px solid ${statusVisual.borderColor}`,
                    }}
                  >
                    <Clock className="w-5 h-5 shrink-0" style={{ color: statusVisual.color }} />
                    <div>
                      <h4 className="text-xs sm:text-sm font-black" style={{ color: statusVisual.color }}>
                        {status === 'orcamento'
                          ? 'Em Orçamento — Aguardando Autorização do Cliente'
                          : 'Aguardando Autorização do Cliente'}
                      </h4>
                      <p className="text-[11px] font-medium" style={{ color: '#f1f5f9' }}>
                        O orçamento foi formulado. Envie a proposta pelo WhatsApp para autorização.
                      </p>
                    </div>
                  </div>
                );
              })()}

              {/* Seção 3.1: Diagnóstico e Queixa Inicial */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
                <div
                  className="p-3 rounded-lg flex items-center justify-between mb-3 shadow-sm"
                  style={{ backgroundColor: "#000000", color: "#fde047", border: "1px solid rgba(253, 224, 71, 0.5)" }}
                >
                  <h3 className="text-xs sm:text-sm font-black flex items-center gap-2" style={{ color: "#fde047" }}>
                    <Wrench className="w-4 h-4 text-yellow-300" style={{ color: "#fde047" }} />
                    Queixa do Cliente & Diagnóstico Técnico
                  </h3>
                </div>

                <div className="mb-3 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-slate-800">
                  <span className="font-black text-amber-700 block mb-0.5">Sintoma Relatado:</span>
                  {order.complaintDescription || 'Nenhum sintoma inicial relatado.'}
                </div>

                <div>
                  <label className="text-[11px] text-slate-600 block mb-1 font-bold">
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
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:bg-white focus:border-slate-800 focus:outline-none placeholder:text-slate-400 shadow-inner"
                  />

                  {/* Tags Rápidas de Sintomas */}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {QUICK_SYMPTOMS.map((tag, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAppendSymptomTag(tag)}
                        className="text-[11px] px-2 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded transition-colors"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Seção 3.2: Peças e Serviços Sugeridos (SEM MARGENS DE LUCRO NEM CUSTOS) */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
                <div
                  className="p-3 rounded-lg flex items-center justify-between mb-3 shadow-sm"
                  style={{ backgroundColor: "#000000", color: "#fde047", border: "1px solid rgba(253, 224, 71, 0.5)" }}
                >
                  <h3 className="text-xs sm:text-sm font-black flex items-center gap-2" style={{ color: "#fde047" }}>
                    <Layers className="w-4 h-4 text-yellow-300" style={{ color: "#fde047" }} />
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
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          placeholder="Descrição da peça"
                          value={extraPartName}
                          onChange={(e) => setExtraPartName(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-white"
                        />
                      </div>
                      <div className="flex gap-2 sm:col-span-2">
                        <input
                          type="number"
                          min="1"
                          placeholder="Qtd"
                          value={extraPartQty}
                          onChange={(e) => setExtraPartQty(parseInt(e.target.value) || 1)}
                          className="w-16 px-2 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-white text-center"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          inputMode="decimal"
                          placeholder="Valor (R$)"
                          value={extraPartPrice || ''}
                          onChange={(e) => setExtraPartPrice(parseFloat(e.target.value) || 0)}
                          className="w-24 px-2 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-white text-right"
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
                <div className="divide-y divide-slate-200 bg-slate-50 rounded-lg border border-slate-200 overflow-hidden">
                  {order.services.map((s) => (
                    <div key={s.id} className="p-2.5 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 bg-sky-100 text-sky-800 border border-sky-200 text-[10px] font-bold rounded">
                          Serviço
                        </span>
                        <span className="font-bold text-slate-900">{s.description}</span>
                      </div>
                      <span className="font-mono font-bold text-slate-900">
                        R$ {s.price.toFixed(2)}
                      </span>
                    </div>
                  ))}

                  {order.parts.length === 0 ? (
                    <div className="p-2.5 text-xs text-slate-400 italic">
                      Nenhuma peça cadastrada nesta O.S.
                    </div>
                  ) : (
                    order.parts.map((p) => {
                      const isEditingThis = editingPartId === p.id;
                      const unitVal = Number(p.unitPrice || 0);
                      const partVal = typeof p.total === 'number' && p.total > 0
                        ? p.total
                        : (unitVal * Number(p.quantity || 1));
                      return (
                        <div key={p.id} className="p-2.5 text-xs">
                          {isEditingThis ? (
                            <div className="space-y-2">
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                <input
                                  type="text"
                                  value={editPartDescription}
                                  onChange={(e) => setEditPartDescription(e.target.value)}
                                  placeholder="Descrição da peça"
                                  aria-label="Descrição da peça"
                                  className="sm:col-span-6 w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 font-semibold"
                                />
                                <div className="sm:col-span-3 flex items-center gap-1">
                                  <span className="text-[11px] font-bold text-slate-600">Qtd:</span>
                                  <input
                                    type="number"
                                    min="1"
                                    inputMode="numeric"
                                    value={editPartQty}
                                    onChange={(e) => setEditPartQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                                    aria-label="Quantidade"
                                    className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 text-center font-bold"
                                  />
                                </div>
                                <div className="sm:col-span-3 flex items-center gap-1">
                                  <span className="text-[11px] font-bold text-slate-600">R$</span>
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    value={editPartUnitPrice}
                                    onChange={(e) => setEditPartUnitPrice(e.target.value.replace(/[^\d.,]/g, ''))}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveEditedPart(p.id);
                                      }
                                    }}
                                    placeholder="Valor unit."
                                    aria-label="Valor unitário"
                                    className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 text-right font-bold"
                                  />
                                </div>
                              </div>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingPartId(null)}
                                  className="px-2.5 py-1 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-200 rounded"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditedPart(p.id)}
                                  className="px-3 py-1 text-xs font-bold bg-amber-500 hover:bg-amber-600 text-black rounded flex items-center gap-1"
                                >
                                  <Check className="w-3.5 h-3.5" /> Salvar
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold rounded shrink-0">
                                  Peça ({p.quantity}x)
                                </span>
                                <span className="font-bold text-slate-900 truncate">{p.description}</span>
                                <span className="text-[10px] text-slate-500 font-mono shrink-0">
                                  (R$ {unitVal.toFixed(2)} un.)
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="font-mono font-bold text-slate-900 mr-1">
                                  R$ {partVal.toFixed(2)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditPart(p)}
                                  title="Editar peça, quantidade e valor"
                                  aria-label={`Editar ${p.description}`}
                                  className="p-1 rounded border border-slate-300 bg-white text-slate-700 hover:text-amber-700 hover:border-amber-400 transition-colors"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePartFromWorksheet(p.id)}
                                  title="Excluir peça"
                                  aria-label={`Excluir ${p.description}`}
                                  className="p-1 rounded border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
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
                className="w-full sm:w-auto px-3 py-2 sm:py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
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

            {/* FASE: PRONTO PARA ENTREGA - Botão explícito de Liberação / Carro Entregue (bloqueado até 4/4 no checklist de saída) */}
            {isReady && (
              !isAlreadyReleased && !isExitChecklistComplete ? (
                <button
                  type="button"
                  disabled
                  className="w-full sm:w-auto px-5 py-2.5 sm:py-3 rounded-xl bg-slate-800/90 text-slate-400 border border-slate-700 font-bold text-xs sm:text-sm cursor-not-allowed flex items-center justify-center gap-2 shadow-none select-none"
                  title="Marque todos os 4 itens do Checklist Rápido de Saída do Pátio antes de liberar o veículo"
                >
                  <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                  Conferir Checklist de Saída (Falta {4 - exitChecklistItemsDone})
                </button>
              ) : (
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
              )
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
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-800">
            
            {/* Header do Diálogo de Liberação */}
            <div className="p-4 bg-white border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg border border-emerald-200">
                  <Car className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900">
                    Confirmar Liberação & Envio do Comprovante
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    O.S. #{order.orderNumber} • {vehicle?.brand} {vehicle?.model} ({vehicle?.plate})
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowReleaseModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Conteúdo do Diálogo */}
            <div ref={releaseBodyRef} className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 bg-[#f8fafc]">
              
              {/* Status do Cliente e Retirada */}
              <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between text-xs shadow-sm">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Cliente / Retirada</span>
                  <span className="font-bold text-slate-900 text-sm">{client?.name || 'Cliente'}</span>
                  {client?.phone && (
                    <span className="text-slate-500 block text-[11px] font-mono">
                      WhatsApp: {client.phone}
                    </span>
                  )}
                </div>
                <div className="text-right font-mono">
                  <span className="text-slate-400 block text-[10px] uppercase font-bold">Valor da O.S.</span>
                  <span className="text-base font-black text-amber-600">
                    R$ {order.netTotal.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* TÓPICO: Forma de Pagamento no Ato da Entrega */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3.5 shadow-sm">
                
                {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
                <div
                  className="p-2.5 sm:p-3 rounded-lg flex items-center justify-between gap-2 shadow-sm"
                  style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.5)' }}
                >
                  <label className="text-xs font-black flex items-center gap-1.5" style={{ color: '#fde047' }}>
                    <Banknote className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
                    Forma de Pagamento no Ato da Entrega:
                  </label>
                  <span
                    className={`text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider ${
                      releaseIsPaid
                        ? 'bg-emerald-500 text-slate-950 font-black'
                        : 'bg-amber-400 text-slate-950 font-black'
                    }`}
                  >
                    {releaseIsPaid ? '✓ Quitado / Pago' : '⏳ Pendente / A Prazo'}
                  </span>
                </div>

                {/* 4 Tabs Principais de Pagamento */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {/* Tab 1: Pix Oficial */}
                  <button
                    type="button"
                    onClick={handleSelectPixTab}
                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      paymentChoice === 'pix'
                        ? 'bg-cyan-50 border-2 border-cyan-600 text-cyan-950 shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <QrCode className={`w-4 h-4 ${paymentChoice === 'pix' ? 'text-cyan-700' : 'text-slate-400'}`} />
                      {paymentChoice === 'pix' && pixConfirmed && (
                        <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                      )}
                    </div>
                    <div>
                      <span className="block text-xs font-black">Pix Oficina</span>
                      <span className="block text-[10px] text-slate-500">QR Code Oficial</span>
                    </div>
                  </button>

                  {/* Tab 2: Cartão */}
                  <button
                    type="button"
                    onClick={handleSelectCardTab}
                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      paymentChoice === 'cartao'
                        ? 'bg-emerald-50 border-2 border-emerald-600 text-emerald-950 shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <CreditCard className={`w-4 h-4 ${paymentChoice === 'cartao' ? 'text-emerald-700' : 'text-slate-400'}`} />
                      {paymentChoice === 'cartao' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                    </div>
                    <div>
                      <span className="block text-xs font-black">Cartão</span>
                      <span className="block text-[10px] text-slate-500">1 Clique / Déb/Créd</span>
                    </div>
                  </button>

                  {/* Tab 3: Dinheiro */}
                  <button
                    type="button"
                    onClick={handleSelectCashTab}
                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      paymentChoice === 'dinheiro'
                        ? 'bg-amber-50 border-2 border-amber-600 text-amber-950 shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <Banknote className={`w-4 h-4 ${paymentChoice === 'dinheiro' ? 'text-amber-700' : 'text-slate-400'}`} />
                      {paymentChoice === 'dinheiro' && <Check className="w-3.5 h-3.5 text-emerald-600" />}
                    </div>
                    <div>
                      <span className="block text-xs font-black">Dinheiro</span>
                      <span className="block text-[10px] text-slate-500">1 Clique / Troco</span>
                    </div>
                  </button>

                  {/* Tab 4: Pendente */}
                  <button
                    type="button"
                    onClick={handleSelectPendingTab}
                    className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      paymentChoice === 'pendente'
                        ? 'bg-purple-50 border-2 border-purple-600 text-purple-950 shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full mb-1">
                      <Clock className={`w-4 h-4 ${paymentChoice === 'pendente' ? 'text-purple-700' : 'text-slate-400'}`} />
                    </div>
                    <div>
                      <span className="block text-xs font-black">Pendente</span>
                      <span className="block text-[10px] text-slate-500">Recepção / Faturar</span>
                    </div>
                  </button>
                </div>

                {/* PAINEL DETALHADO CONFORME A FORMA ESCOLHIDA */}

                {/* 1. PAINEL PIX OFICIAL DA OFICINA */}
                {paymentChoice === 'pix' && (
                    <div className="bg-slate-50 border border-cyan-200 rounded-xl p-3 sm:p-4 space-y-3.5 animate-fadeIn">
                      
                      {/* Cabeçalho da Conta da Oficina */}
                      <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2.5">
                        <div className="flex items-center gap-2">
                          <div className="p-1.5 bg-cyan-100 text-cyan-800 rounded-lg border border-cyan-200">
                            <Building2 className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-black text-slate-900">{WORKSHOP_PIX_INFO.recipient}</span>
                              <span className="text-[9px] px-1.5 py-0.5 bg-cyan-600 text-white font-bold rounded">Conta Oficial</span>
                            </div>
                            <span className="text-[11px] text-slate-600 block">{WORKSHOP_PIX_INFO.bank}</span>
                          </div>
                        </div>
                      </div>

                      {/* Seleção de Chave Pix da Oficina */}
                      <div>
                        <span className="text-[11px] font-bold text-slate-700 block mb-1.5">Chave Pix Cadastrada para Recebimento:</span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => handleSwitchPixAccount('oficina_cnpj')}
                            className={`p-2 rounded-lg border text-left transition-all ${
                              pixAccount === 'oficina_cnpj'
                                ? 'bg-cyan-50 border-2 border-cyan-600 text-cyan-950 font-bold'
                                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            <span className="block text-[10px] text-slate-500">Chave Principal (CNPJ)</span>
                            <span className="block text-xs font-mono font-bold">{WORKSHOP_PIX_INFO.cnpjKey}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSwitchPixAccount('oficina_celular')}
                            className={`p-2 rounded-lg border text-left transition-all ${
                              pixAccount === 'oficina_celular'
                                ? 'bg-cyan-50 border-2 border-cyan-600 text-cyan-950 font-bold'
                                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                            }`}
                          >
                            <span className="block text-[10px] text-slate-500">Chave Celular / WhatsApp</span>
                            <span className="block text-xs font-mono font-bold">{WORKSHOP_PIX_INFO.phoneKey}</span>
                          </button>
                        </div>
                      </div>

                      {/* QR Code Real + Copia e Cola */}
                      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row items-center gap-4 shadow-sm">
                        {/* Imagem Real do QR Code Pix */}
                        <div className="shrink-0 flex flex-col items-center">
                          {pixQrDataUrl ? (
                            <img
                              src={pixQrDataUrl}
                              alt={`QR Code Pix de R$ ${order.netTotal.toFixed(2)}`}
                              className="w-44 h-44 sm:w-48 sm:h-48 bg-white p-2 rounded-xl shadow-md border border-slate-300 object-contain"
                            />
                          ) : (
                            <div className="w-44 h-44 sm:w-48 sm:h-48 bg-slate-100 rounded-xl border border-slate-200 flex items-center justify-center text-slate-400">
                              <QrCode className="w-10 h-10 animate-pulse" />
                            </div>
                          )}
                          <span className="text-[10px] text-slate-500 mt-1 font-mono">Aponte a câmera</span>
                        </div>

                        {/* Informações de Copia e Cola */}
                        <div className="flex-1 w-full space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] text-slate-500 font-bold uppercase">Código Pix Copia e Cola:</span>
                            <span className="text-xs font-black text-amber-600 font-mono">
                              R$ {order.netTotal.toFixed(2)}
                            </span>
                          </div>

                          <div className="bg-slate-50 p-2 rounded-lg border border-slate-200 font-mono text-[10px] text-slate-800 break-all select-all max-h-16 overflow-y-auto">
                            {currentPixPayload}
                          </div>

                          <button
                            type="button"
                            onClick={handleCopyPixCode}
                            className={`w-full py-2 px-3 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 transition-all shadow-md ${
                              copiedPix
                                ? 'bg-emerald-600 text-white'
                                : 'bg-cyan-600 hover:bg-cyan-500 text-white'
                            }`}
                          >
                            {copiedPix ? (
                              <>
                                <CheckCheck className="w-3.5 h-3.5" />
                                ✓ Código Copiado para a Área de Transferência!
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                📋 Copiar Código Pix Copia-e-Cola
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* REGRA DE SEGURANÇA NO PIX: NÃO MARCAR AUTOMATICAMENTE COMO PAGO */}
                      <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 space-y-2.5">
                        <div className="flex items-start gap-2 text-amber-900">
                          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                          <div className="text-[11px] leading-tight">
                            <strong className="block text-amber-950">Regra de Segurança do Pix:</strong>
                            O QR Code foi exibido ao cliente. Para segurança fiscal e evitar desencontro de caixa, a O.S. só é baixada como Paga após o recebimento no aplicativo bancário da oficina.
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleTogglePixConfirmation}
                          className={`w-full p-2.5 rounded-xl border text-xs font-black flex items-center justify-center gap-2 transition-all shadow-sm ${
                            pixConfirmed
                              ? 'bg-emerald-600 text-white border-emerald-700'
                              : 'bg-white hover:bg-amber-100 border-amber-400 text-amber-900'
                          }`}
                        >
                          {pixConfirmed ? (
                            <>
                              <CheckCheck className="w-4 h-4 text-white" />
                              ✅ Pix Confirmado no Extrato Bancário da Oficina!
                            </>
                          ) : (
                            <>
                              <Clock className="w-4 h-4 text-amber-700 animate-pulse" />
                              [ Clique Aqui ] Confirmar Recebimento no Extrato da Oficina
                            </>
                          )}
                        </button>
                      </div>

                    </div>
                )}

                {/* 2. PAINEL CARTÃO (DÉBITO / CRÉDITO COM PARCELAS EM 1 CLIQUE) */}
                {paymentChoice === 'cartao' && (
                  <div className="bg-slate-50 border border-emerald-200 rounded-xl p-3 sm:p-4 space-y-3 animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-emerald-100 text-emerald-800 rounded-lg">
                          <CreditCard className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-black text-slate-900">Cartão na Maquininha (1 Clique)</span>
                      </div>
                      <span className="text-[11px] font-black text-emerald-700">
                        Total: R$ {order.netTotal.toFixed(2)}
                      </span>
                    </div>

                    {/* Seleção Rápida: Débito ou Crédito */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleSwitchCardType('debito')}
                        className={`p-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                          cardType === 'debito'
                            ? 'bg-emerald-600 text-white border-emerald-700 font-black shadow-sm'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        💳 Cartão de Débito (À Vista)
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSwitchCardType('credito')}
                        className={`p-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                          cardType === 'credito'
                            ? 'bg-emerald-600 text-white border-emerald-700 font-black shadow-sm'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        💳 Cartão de Crédito
                      </button>
                    </div>

                    {/* Se Crédito: Seleção Rápida de Parcelas */}
                    {cardType === 'credito' && (
                      <div className="pt-2 border-t border-slate-200 space-y-1.5">
                        <span className="text-[11px] text-slate-600 block font-bold">
                          Quantidade de Parcelas na Maquininha (Opcional):
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {[1, 2, 3, 4, 5, 6, 10, 12].map((inst) => {
                            const valPerInst = (order.netTotal / inst).toFixed(2);
                            return (
                              <button
                                key={inst}
                                type="button"
                                onClick={() => handleSwitchCardInstallments(inst)}
                                className={`p-1.5 rounded-lg border text-[11px] font-mono font-bold text-center transition-all ${
                                  cardInstallments === inst
                                    ? 'bg-emerald-600 text-white border-emerald-700 font-black shadow-sm'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                {inst}x de R$ {valPerInst}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 3. PAINEL DINHEIRO (1 CLIQUE + CALCULADORA DE TROCO OPCIONAL) */}
                {paymentChoice === 'dinheiro' && (
                  <div className="bg-slate-50 border border-amber-200 rounded-xl p-3 sm:p-4 space-y-3 animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 bg-amber-100 text-amber-800 rounded-lg">
                          <Banknote className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-black text-slate-900">Pagamento em Dinheiro (1 Clique)</span>
                      </div>
                      <span className="text-xs font-black text-amber-700">
                        Total O.S.: R$ {order.netTotal.toFixed(2)}
                      </span>
                    </div>

                    {/* Calculadora de Troco Opcional */}
                    <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2 shadow-sm">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-slate-700">
                          Valor entregue pelo cliente (Opcional):
                        </label>
                        <span className="text-[10px] text-slate-500">
                          Calcula o troco na hora
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-500 font-mono">R$</span>
                        <input
                          type="number"
                          step="0.01"
                          placeholder={order.netTotal.toFixed(2)}
                          value={cashGiven}
                          onChange={(e) => handleCashGivenChange(e.target.value)}
                          className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 font-mono focus:border-slate-800 focus:bg-white focus:outline-none"
                        />
                      </div>

                      {/* Atalhos Rápidos de Dinheiro */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {[
                          order.netTotal,
                          Math.ceil(order.netTotal / 50) * 50,
                          (Math.ceil(order.netTotal / 50) + 1) * 50,
                          Math.ceil(order.netTotal / 100) * 100,
                        ]
                          .filter((v, idx, arr) => arr.indexOf(v) === idx && v >= order.netTotal)
                          .map((val) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => handleCashGivenChange(val.toFixed(2))}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded border border-slate-300 text-[10px] font-mono text-slate-700"
                            >
                              R$ {val.toFixed(2)}
                            </button>
                          ))}
                      </div>

                      {/* Resultado do Troco */}
                      {Number(cashGiven) > order.netTotal && (
                        <div className="p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg flex items-center justify-between text-emerald-900">
                          <span className="text-xs font-black flex items-center gap-1.5">
                            <Banknote className="w-4 h-4 text-emerald-700" />
                            Troco a Devolver:
                          </span>
                          <span className="text-sm font-black font-mono text-emerald-800">
                            R$ {(Number(cashGiven) - order.netTotal).toFixed(2)}
                          </span>
                        </div>
                      )}

                      {Number(cashGiven) > 0 && Number(cashGiven) < order.netTotal && (
                        <div className="p-2 bg-amber-50 border border-amber-300 rounded-lg text-[11px] text-amber-800 font-bold">
                          ⚠️ Faltam R$ {(order.netTotal - Number(cashGiven)).toFixed(2)} para completar o total.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 4. PAINEL PENDENTE */}
                {paymentChoice === 'pendente' && (
                  <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 sm:p-4 space-y-1.5 animate-fadeIn">
                    <div className="flex items-center gap-2 text-purple-800">
                      <Clock className="w-4 h-4" />
                      <span className="text-xs font-black text-purple-950">Liberação sem Quitação Imediata</span>
                    </div>
                    <p className="text-[11px] text-purple-900 leading-relaxed">
                      O veículo será liberado com o pagamento <strong className="text-purple-950">a acertar na recepção</strong> ou <strong className="text-purple-950">faturado a prazo</strong>. Essa condição constará formalmente no comprovante enviado ao cliente.
                    </p>
                  </div>
                )}

              </div>

              {/* TÓPICO: Prévia e Revisão Editável da Mensagem WhatsApp */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2 shadow-sm">
                
                {/* BARRA DE TÓPICO: FUNDO PRETO COM FONTES AMARELAS */}
                <div
                  className="p-2.5 sm:p-3 rounded-lg flex items-center justify-between gap-2 shadow-sm"
                  style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.5)' }}
                >
                  <label className="text-xs font-black flex items-center gap-1.5" style={{ color: '#fde047' }}>
                    <MessageCircle className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
                    Revisão da Mensagem de WhatsApp:
                  </label>
                  <span className="text-[10px] text-yellow-300/80 font-medium" style={{ color: '#fde047' }}>
                    Editável antes de enviar
                  </span>
                </div>

                <textarea
                  rows={8}
                  value={editableReleaseMessage}
                  onChange={(e) => setEditableReleaseMessage(e.target.value)}
                  className="w-full p-3 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono leading-relaxed focus:border-slate-800 focus:bg-white focus:outline-none placeholder:text-slate-400 shadow-inner"
                />
              </div>

            </div>

            {/* Ações do Diálogo de Liberação */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowReleaseModal(false)}
                className="w-full sm:w-auto px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors order-3 sm:order-1"
              >
                Voltar
              </button>

              <div className="flex items-center gap-2 w-full sm:w-auto order-1 sm:order-2 flex-col sm:flex-row">
                <button
                  type="button"
                  onClick={handleConfirmReleaseOnly}
                  className="w-full sm:w-auto px-3.5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                  title="Libera o veículo do pátio sem disparar mensagem de WhatsApp"
                >
                  <Check className="w-3.5 h-3.5" />
                  Apenas Liberar (Sem WhatsApp)
                </button>

                <button
                  type="button"
                  onClick={handleConfirmReleaseWithWhatsApp}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm shadow-lg shadow-emerald-600/25 transition-all flex items-center justify-center gap-2 transform active:scale-95"
                >
                  <Send className="w-4 h-4 text-white shrink-0" />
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
