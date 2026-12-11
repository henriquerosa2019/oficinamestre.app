import React, { useMemo, useState } from 'react';
import {
  Search,
  X,
  Wrench,
  CheckCircle2,
  ShieldCheck,
  Printer,
  MessageCircle,
  ExternalLink,
  Calendar,
  User,
  Car,
  DollarSign,
} from 'lucide-react';
import { Client, Mechanic, ServiceOrder, Vehicle } from '../types';
import { formatPhone } from './ClientsView';
import { getOrderWarranty, formatBrDate } from '../utils/warranty';
import { getOrderStatusVisual } from '../utils/orderStatusBadge';
import { WhatsAppService } from '../services/whatsapp';

export type OrderLookupTabMode = 'em_execucao' | 'concluidas' | 'garantias';

interface OrderStatusOrdersTabProps {
  mode: OrderLookupTabMode;
  orders: ServiceOrder[];
  clients: Client[];
  vehicles: Vehicle[];
  mechanics: Mechanic[];
  currentOrderId?: string;
  onSelectOrder?: (order: ServiceOrder) => void;
  onPrintReceipt?: (order: ServiceOrder) => void;
}

const normalizeText = (val: string) =>
  (val || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const formatCurrency = (val: number) =>
  Number(val || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const OrderStatusOrdersTab: React.FC<OrderStatusOrdersTabProps> = ({
  mode,
  orders,
  clients,
  vehicles,
  mechanics,
  currentOrderId,
  onSelectOrder,
  onPrintReceipt,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [warrantyFilter, setWarrantyFilter] = useState<'todas' | 'ativas' | 'vencendo' | 'vencidas'>('todas');

  const clientMap = useMemo(() => {
    const map: Record<string, Client> = {};
    clients.forEach((c) => {
      map[c.id] = c;
    });
    return map;
  }, [clients]);

  const vehicleMap = useMemo(() => {
    const map: Record<string, Vehicle> = {};
    vehicles.forEach((v) => {
      map[v.id] = v;
    });
    return map;
  }, [vehicles]);

  const mechanicMap = useMemo(() => {
    const map: Record<string, Mechanic> = {};
    mechanics.forEach((m) => {
      map[m.id] = m;
    });
    return map;
  }, [mechanics]);

  const baseOrders = useMemo(() => {
    const list = orders.filter((o) => {
      if (mode === 'em_execucao') {
        return o.status === 'em_andamento';
      }
      if (mode === 'concluidas') {
        return o.status === 'finalizado';
      }
      // Garantias: OS com garantia iniciada/vigente (aprovada, em execução, pronta ou finalizada)
      return (
        o.status !== 'cancelado' &&
        (['aprovado', 'em_andamento', 'pronto', 'finalizado'].includes(o.status) ||
          Boolean(o.warrantyExpiresAt || o.serviceDate || o.finishedAt))
      );
    });

    if (mode === 'garantias') {
      return [...list].sort((a, b) => {
        const wa = getOrderWarranty(a);
        const wb = getOrderWarranty(b);
        if (wa.isExpired !== wb.isExpired) return wa.isExpired ? 1 : -1;
        return wa.daysRemaining - wb.daysRemaining;
      });
    }

    return [...list].sort((a, b) => {
      const da = new Date(a.finishedAt || a.updatedAt || a.createdAt).getTime();
      const db = new Date(b.finishedAt || b.updatedAt || b.createdAt).getTime();
      return db - da;
    });
  }, [orders, mode]);

  const filteredOrders = useMemo(() => {
    const rawTerm = searchTerm.trim();
    const normTerm = normalizeText(rawTerm);
    const digitsTerm = rawTerm.replace(/\D/g, '');
    const plateTerm = rawTerm.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

    return baseOrders.filter((ord) => {
      if (mode === 'garantias' && warrantyFilter !== 'todas') {
        const w = getOrderWarranty(ord);
        if (warrantyFilter === 'ativas' && w.isExpired) return false;
        if (warrantyFilter === 'vencendo' && (w.isExpired || w.daysRemaining > 15)) return false;
        if (warrantyFilter === 'vencidas' && !w.isExpired) return false;
      }

      if (!rawTerm) return true;

      const client = clientMap[ord.clientId];
      const vehicle = vehicleMap[ord.vehicleId];

      const orderNumNorm = normalizeText(ord.orderNumber || '');
      const clientNameNorm = normalizeText(client?.name || '');
      const clientPhoneDigits = (client?.phone || '').replace(/\D/g, '');
      const clientPhoneNorm = normalizeText(client?.phone || '');
      const vehiclePlateClean = (vehicle?.plate || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      const vehicleModelNorm = normalizeText(`${vehicle?.brand || ''} ${vehicle?.model || ''}`);

      const matchesOrderNumber = orderNumNorm.includes(normTerm);
      const matchesName = clientNameNorm.includes(normTerm);
      const matchesVehicleModel = vehicleModelNorm.includes(normTerm);
      const matchesPlate = plateTerm.length >= 2 && vehiclePlateClean.includes(plateTerm);
      const matchesPhone =
        (digitsTerm.length >= 2 && clientPhoneDigits.includes(digitsTerm)) ||
        clientPhoneNorm.includes(normTerm);

      return matchesOrderNumber || matchesName || matchesPlate || matchesPhone || matchesVehicleModel;
    });
  }, [baseOrders, searchTerm, mode, warrantyFilter, clientMap, vehicleMap]);

  const meta =
    mode === 'em_execucao'
      ? {
          icon: Wrench,
          title: 'Ordens de Serviço em Execução',
          subtitle: 'Acompanhe os veículos atualmente em trabalho no pátio, mecânico alocado e itens lançados.',
          emptyLabel: 'Nenhuma O.S. com status Em Execução no momento.',
        }
      : mode === 'concluidas'
      ? {
          icon: CheckCircle2,
          title: 'Ordens de Serviço Concluídas',
          subtitle: 'Histórico de serviços finalizados, valores faturados, pagamentos e comprovantes.',
          emptyLabel: 'Nenhuma O.S. Concluída encontrada.',
        }
      : {
          icon: ShieldCheck,
          title: 'Controle de Garantias (90 dias CDC)',
          subtitle: 'Consulte prazos de garantia ativa, vencimentos próximos e histórico coberto por placa ou cliente.',
          emptyLabel: 'Nenhuma O.S. com registro de garantia encontrada.',
        };

  const HeadingIcon = meta.icon;

  const getPaymentLabel = (method?: string) => {
    switch (method) {
      case 'pix':
        return 'Pix';
      case 'cartao_credito':
        return 'Cartão Crédito';
      case 'cartao_debito':
        return 'Cartão Débito';
      case 'dinheiro':
        return 'Dinheiro';
      case 'a_prazo':
        return 'A Prazo';
      case 'boleto':
        return 'Boleto';
      default:
        return 'A definir';
    }
  };

  return (
    <div className="panel proposal-panel space-y-4">
      <div className="panel-heading">
        <div>
          <HeadingIcon size={18} />
          <h2>{meta.title}</h2>
        </div>
        <span className="font-mono text-xs tabular-nums" style={{ color: '#687d91' }}>
          {filteredOrders.length} de {baseOrders.length} O.S.
        </span>
      </div>
      <p className="subcopy !my-1">{meta.subtitle}</p>

      {/* Barra de Busca (Placa, Nome, Telefone ou Número da O.S.) */}
      <div className="bg-white border border-[#dfe6ec] rounded-xl p-3 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: '#687d91' }}
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por Placa, Nome do cliente, Telefone ou Nº da O.S. (ex: OS-4895)..."
              className="w-full pl-9 pr-9 py-2.5 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] focus:bg-white focus:border-[#f45b0b] text-sm outline-none transition-colors"
              style={{ color: '#17191d' }}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-[#e2e8f0]"
                style={{ color: '#475569' }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          {mode === 'garantias' && (
            <div className="inline-flex items-center gap-1 p-1 bg-[#f1f4f6] border border-[#dfe6ec] rounded-lg shrink-0 flex-wrap">
              {(
                [
                  { id: 'todas', label: 'Todas' },
                  { id: 'ativas', label: 'Ativas' },
                  { id: 'vencendo', label: 'Vencendo (15d)' },
                  { id: 'vencidas', label: 'Vencidas' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setWarrantyFilter(opt.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                    warrantyFilter === opt.id ? 'bg-white shadow-xs' : ''
                  }`}
                  style={{
                    color: warrantyFilter === opt.id ? '#f45b0b' : '#475569',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Lista de Ordens de Serviço */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white border border-[#dfe6ec] rounded-xl p-8 text-center space-y-3">
          <p className="text-sm font-semibold" style={{ color: '#475569' }}>
            {searchTerm || warrantyFilter !== 'todas'
              ? 'Nenhuma Ordem de Serviço encontrada com os filtros informados.'
              : meta.emptyLabel}
          </p>
          {(searchTerm || warrantyFilter !== 'todas') && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setWarrantyFilter('todas');
              }}
              className="px-4 py-2 rounded-lg text-xs font-bold transition-colors"
              style={{ backgroundColor: '#f45b0b', color: '#ffffff' }}
            >
              Limpar Filtros
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((ord) => {
            const client = clientMap[ord.clientId];
            const vehicle = vehicleMap[ord.vehicleId];
            const mechanic = mechanicMap[ord.mechanicId];
            const statusVis = getOrderStatusVisual(ord.status);
            const warranty = getOrderWarranty(ord);
            const isCurrent = ord.id === currentOrderId;

            const warrantyColor = warranty.isExpired
              ? '#b91c1c'
              : warranty.daysRemaining <= 15
              ? '#b45309'
              : '#15803d';

            const warrantyText = warranty.isExpired
              ? `Garantia venceu em ${warranty.formattedExpiryDate} (há ${Math.abs(warranty.daysRemaining)} dia(s))`
              : warranty.daysRemaining === 0
              ? `Garantia vence HOJE (${warranty.formattedExpiryDate})`
              : `Garantia ativa até ${warranty.formattedExpiryDate} (${warranty.daysRemaining} dias restantes)`;

            const servicesList = Array.isArray(ord.services) ? ord.services : [];
            const partsList = Array.isArray(ord.parts) ? ord.parts : [];

            return (
              <article
                key={ord.id}
                className="bg-white border rounded-xl p-4 space-y-3 transition-colors"
                style={{
                  borderColor: isCurrent ? '#f45b0b' : '#dfe6ec',
                }}
              >
                {/* Linha Superior: OS + Status + Placa/Veículo + Total */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#eef2f6]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className="text-base font-extrabold font-mono tabular-nums"
                      style={{ color: '#17191d' }}
                    >
                      {ord.orderNumber}
                    </span>
                    <span
                      className="text-[11px] font-bold px-2 py-0.5 rounded border"
                      style={{
                        color: statusVis.color,
                        backgroundColor: statusVis.backgroundColor,
                        borderColor: statusVis.borderColor,
                      }}
                    >
                      {statusVis.label}
                    </span>
                    {isCurrent && (
                      <span
                        className="text-[11px] font-bold px-2 py-0.5 rounded"
                        style={{ backgroundColor: '#fff5ef', color: '#f45b0b' }}
                      >
                        O.S. em exibição
                      </span>
                    )}
                    <span
                      className="font-mono font-black text-xs px-2 py-0.5 rounded"
                      style={{
                        backgroundColor: '#000000',
                        color: '#fde047',
                        border: '1px solid rgba(253, 224, 71, 0.55)',
                      }}
                    >
                      {vehicle?.plate || 'SEM PLACA'}
                    </span>
                    <span className="text-xs font-bold inline-flex items-center gap-1" style={{ color: '#334155' }}>
                      <Car size={13} style={{ color: '#687d91' }} />
                      {vehicle ? `${vehicle.brand} ${vehicle.model}${vehicle.year ? ` (${vehicle.year})` : ''}` : 'Veículo não identificado'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <span className="text-[11px] block" style={{ color: '#687d91' }}>
                        Total Líquido
                      </span>
                      <span
                        className="text-base font-extrabold font-mono tabular-nums"
                        style={{ color: '#f45b0b' }}
                      >
                        R$ {formatCurrency(ord.netTotal)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Dados do Cliente, Mecânico e Datas */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                  <div className="space-y-0.5">
                    <span className="inline-flex items-center gap-1 font-bold" style={{ color: '#687d91' }}>
                      <User size={12} /> Cliente & Contato
                    </span>
                    <p className="font-bold" style={{ color: '#17191d' }}>
                      {client?.name || 'Cliente não informado'}
                    </p>
                    <p className="font-mono" style={{ color: '#475569' }}>
                      {client?.phone ? formatPhone(client.phone) : 'Telefone não cadastrado'}
                    </p>
                  </div>

                  <div className="space-y-0.5">
                    <span className="inline-flex items-center gap-1 font-bold" style={{ color: '#687d91' }}>
                      <Calendar size={12} /> Datas & Mecânico
                    </span>
                    <p style={{ color: '#17191d' }}>
                      Entrada: <b>{formatBrDate(ord.entryDate || ord.createdAt)}</b>
                      {ord.serviceDate && (
                        <>
                          {' '}· Aprov.: <b>{formatBrDate(ord.serviceDate)}</b>
                        </>
                      )}
                    </p>
                    <p style={{ color: '#475569' }}>
                      Mecânico: <b>{mechanic?.name || 'A definir'}</b>
                      {ord.finishedAt && ` · Fim: ${formatBrDate(ord.finishedAt)}`}
                    </p>
                  </div>

                  <div className="space-y-0.5">
                    <span className="inline-flex items-center gap-1 font-bold" style={{ color: '#687d91' }}>
                      <DollarSign size={12} /> Financeiro & Garantia
                    </span>
                    <p style={{ color: '#17191d' }}>
                      {ord.isPaid ? (
                        <span className="font-bold" style={{ color: '#15803d' }}>
                          Pago ({getPaymentLabel(ord.paymentMethod)})
                        </span>
                      ) : (
                        <span className="font-bold" style={{ color: '#b45309' }}>
                          Pagamento Pendente ({getPaymentLabel(ord.paymentMethod)})
                        </span>
                      )}
                      {ord.discount > 0 && (
                        <span style={{ color: '#687d91' }}> · Desc: R$ {formatCurrency(ord.discount)}</span>
                      )}
                    </p>
                    <p className="font-bold" style={{ color: warrantyColor }}>
                      {warrantyText}
                    </p>
                  </div>
                </div>

                {/* Resumo Técnico: Queixa, Serviços e Peças */}
                <div className="bg-[#f8fafc] border border-[#e2e8f0] rounded-lg p-2.5 text-xs space-y-1">
                  {ord.complaintDescription && (
                    <p style={{ color: '#334155' }}>
                      <strong style={{ color: '#17191d' }}>Queixa / Diagnóstico:</strong>{' '}
                      {ord.complaintDescription}
                    </p>
                  )}
                  <p style={{ color: '#334155' }}>
                    <strong style={{ color: '#17191d' }}>Serviços ({servicesList.length}):</strong>{' '}
                    {servicesList.length > 0
                      ? servicesList.map((s) => `${s.description} (R$ ${formatCurrency(s.price)})`).join(' · ')
                      : 'Nenhum serviço lançado'}
                  </p>
                  <p style={{ color: '#334155' }}>
                    <strong style={{ color: '#17191d' }}>Peças ({partsList.length}):</strong>{' '}
                    {partsList.length > 0
                      ? partsList.map((p) => `${p.quantity}x ${p.description} (R$ ${formatCurrency(p.total)})`).join(' · ')
                      : 'Nenhuma peça lançada'}
                  </p>
                </div>

                {/* Ações */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {client?.phone && (
                    <button
                      type="button"
                      onClick={() => {
                        const msg =
                          mode === 'garantias'
                            ? `Olá ${client.name}! Referente à ${ord.orderNumber} (${vehicle?.plate || 'veículo'}): sua garantia de ${warranty.warrantyDays} dias é válida até ${warranty.formattedExpiryDate}. Qualquer dúvida, estamos à disposição na Oficina Mestre!`
                            : WhatsAppService.getMessageForOrder(ord, client, vehicle!, mechanic?.name);
                        WhatsAppService.openWhatsAppChat(client.phone, msg);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#bbf7d0] bg-[#f0fdf4] hover:bg-[#dcfce7] text-xs font-bold transition-colors whitespace-nowrap"
                      style={{ color: '#15803d' }}
                    >
                      <MessageCircle size={14} />
                      WhatsApp
                    </button>
                  )}

                  {onPrintReceipt && (
                    <button
                      type="button"
                      onClick={() => onPrintReceipt(ord)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] text-xs font-bold transition-colors whitespace-nowrap"
                      style={{ color: '#0f172a' }}
                    >
                      <Printer size={14} />
                      Recibo / Imprimir
                    </button>
                  )}

                  {onSelectOrder && (
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => onSelectOrder(ord)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-50"
                      style={{ backgroundColor: '#f45b0b', color: '#ffffff' }}
                    >
                      <ExternalLink size={14} />
                      {isCurrent ? 'Em exibição' : 'Abrir O.S.'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
