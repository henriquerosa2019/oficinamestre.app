import React from 'react';
import {
  ServiceOrder,
  Part,
  Client,
  Vehicle,
  OrderStatus,
  SupplierPurchase,
} from '../types';
import {
  DollarSign,
  TrendingUp,
  Car,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Package,
  Wrench,
  ArrowRight,
  ExternalLink,
  MessageCircle,
} from 'lucide-react';
import { WhatsAppService } from '../services/whatsapp';
import { getPurchaseDueAnalysis } from '../utils/invoiceAlerts';

interface DashboardViewProps {
  orders: ServiceOrder[];
  parts: Part[];
  clients: Client[];
  vehicles: Vehicle[];
  purchases?: SupplierPurchase[];
  onOpenOrder: (order: ServiceOrder) => void;
  onNavigateTab: (tab: 'orders' | 'parts' | 'clients' | 'financial') => void;
  onNewOrder: () => void;
  onPayPurchaseInstallment?: (purchaseId: string, installmentNumber: number, customPaidDate?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  orders,
  parts,
  clients,
  vehicles,
  purchases = [],
  onOpenOrder,
  onNavigateTab,
  onNewOrder,
  onPayPurchaseInstallment,
}) => {
  // Análise de Vencimento de Notas de Fornecedores (NF-e)
  const urgentInvoices = (purchases || [])
    .map((p) => ({ purchase: p, analysis: getPurchaseDueAnalysis(p) }))
    .filter(
      (item) =>
        item.analysis.isOverdue ||
        item.analysis.isToday ||
        item.analysis.isTomorrow ||
        (item.analysis.diffDays !== null && item.analysis.diffDays <= 1)
    )
    .sort((a, b) => (a.analysis.diffDays ?? 999) - (b.analysis.diffDays ?? 999));

  const overdueCount = urgentInvoices.filter((i) => i.analysis.isOverdue).length;
  const todayCount = urgentInvoices.filter((i) => i.analysis.isToday).length;
  // Cálculos Gerenciais
  const totalFaturamento = orders
    .filter((o) => o.status === 'finalizado' || o.isPaid)
    .reduce((acc, o) => acc + o.netTotal, 0);

  const totalLucroReal = orders
    .filter((o) => o.status === 'finalizado' || o.isPaid)
    .reduce((acc, o) => acc + o.netProfit, 0);

  const totalOSFinalizadas = orders.filter((o) => o.status === 'finalizado' || o.isPaid).length;
  const ticketMedio = totalOSFinalizadas > 0 ? totalFaturamento / totalOSFinalizadas : 0;

  // Carros no Pátio (Em andamento, aguardando aprovação, prontos)
  const activeOrders = orders.filter(
    (o) => o.status !== 'finalizado' && o.status !== 'cancelado'
  );

  // Peças com estoque baixo
  const lowStockParts = parts.filter((p) => p.currentStock <= p.minStock);

  // Mapeadores auxiliares
  const getClient = (clientId: string) => clients.find((c) => c.id === clientId);
  const getVehicle = (vehicleId: string) => vehicles.find((v) => v.id === vehicleId);

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'orcamento':
        return (
          <span
            className="bg-black text-slate-300 border border-slate-700 text-xs px-2.5 py-1 rounded-md font-semibold shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000' }}
          >
            Orçamento
          </span>
        );
      case 'aguardando_aprovacao':
        return (
          <span
            className="bg-black text-yellow-300 border border-yellow-400 text-xs px-2.5 py-1 rounded-md font-bold shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000', color: '#fde047', borderColor: '#fde047' }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-yellow-300 shrink-0"></span>
            Aguardando Aprovação
          </span>
        );
      case 'aprovado':
        return (
          <span
            className="bg-black text-sky-400 border border-sky-500 text-xs px-2.5 py-1 rounded-md font-bold shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000' }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0"></span>
            Aprovado
          </span>
        );
      case 'em_andamento':
        return (
          <span
            className="bg-black text-orange-400 border border-orange-500 text-xs px-2.5 py-1 rounded-md font-bold shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000', color: '#fb923c', borderColor: '#f97316' }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse shrink-0"></span>
            Em Execução
          </span>
        );
      case 'pronto':
        return (
          <span
            className="bg-black text-emerald-400 border border-emerald-500 text-xs px-2.5 py-1 rounded-md font-bold shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000', color: '#34d399', borderColor: '#10b981' }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>
            Pronto para Entrega
          </span>
        );
      case 'finalizado':
        return (
          <span
            className="bg-black text-green-500 border border-green-600 text-xs px-2.5 py-1 rounded-md font-semibold shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000' }}
          >
            Finalizada / Paga
          </span>
        );
      default:
        return (
          <span
            className="bg-black text-red-400 border border-red-500 text-xs px-2.5 py-1 rounded-md font-medium shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000' }}
          >
            Cancelada
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Cards de Métricas Principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Faturamento */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Faturamento Concluído
            </span>
            <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-white">
              R$ {totalFaturamento.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-emerald-400 mt-1 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" />
              {totalOSFinalizadas} OS faturadas
            </p>
          </div>
        </div>

        {/* Lucro Real Líquido */}
        <div className="bg-slate-900 border border-amber-500/30 rounded-xl p-5 shadow-sm relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/20">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
              <span>Lucro Real da Oficina</span>
            </span>
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
              ★
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-amber-400">
              R$ {totalLucroReal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Após deduzir peças e comissões dos mecânicos
            </p>
          </div>
        </div>

        {/* Carros no Pátio */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Veículos no Pátio
            </span>
            <div className="w-9 h-9 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center">
              <Car className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-white">{activeOrders.length}</div>
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-blue-400" />
              Em diagnóstico e execução
            </p>
          </div>
        </div>

        {/* Ticket Médio */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
              Ticket Médio / O.S.
            </span>
            <div className="w-9 h-9 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center">
              <Wrench className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-white">
              R$ {ticketMedio.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-slate-400 mt-1">Peças + Mão de obra</p>
          </div>
        </div>
      </div>

      {/* Alertas de Vencimento de Notas Fiscais (NF-e de Fornecedores) */}
      {urgentInvoices.length > 0 && (
        <div
          className="highlight-black-lemon rounded-2xl p-4 sm:p-5 shadow-xl relative overflow-hidden border"
          style={{ backgroundColor: '#000000', borderColor: '#fde047' }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b gap-2 mb-3" style={{ borderColor: 'rgba(253, 224, 71, 0.25)' }}>
            <div className="flex items-center gap-2.5">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center font-bold border"
                style={{ backgroundColor: '#171717', color: '#fde047', borderColor: 'rgba(253, 224, 71, 0.4)' }}
              >
                <AlertTriangle className="w-5 h-5 text-yellow-300" style={{ color: '#fde047' }} />
              </div>
              <div>
                <h3
                  className="text-sm font-black flex flex-wrap items-center gap-2"
                  style={{ color: '#fde047' }}
                >
                  <span style={{ color: '#fde047' }}>Vencimento de Notas Fiscais (NF-e Fornecedores)</span>
                  {todayCount > 0 && (
                    <span className="animate-pulse bg-amber-500/30 text-amber-300 border-2 border-amber-400 px-2 py-0.5 rounded-full text-[10px] font-black shadow-sm">
                      ⚠️ {todayCount} VENCE{todayCount > 1 ? 'M' : ''} HOJE
                    </span>
                  )}
                  {overdueCount > 0 && (
                    <span
                      className="border border-yellow-400 px-2 py-0.5 rounded-full text-[10px] font-black shadow-sm"
                      style={{ backgroundColor: '#fde047', color: '#dc2626' }}
                    >
                      🚨 {overdueCount} VENCIDA{overdueCount > 1 ? 'S' : ''}
                    </span>
                  )}
                </h3>
                <p className="text-[11px]" style={{ color: '#fef08a' }}>
                  Notas com parcelas pendentes de autopeças necessitando de quitação
                </p>
              </div>
            </div>

            <button
              onClick={() => onNavigateTab('parts')}
              className="text-xs font-bold flex items-center gap-1 transition-colors shrink-0 hover:brightness-125"
              style={{ color: '#fde047' }}
            >
              Ver todas as compras no Estoque
              <ArrowRight className="w-3.5 h-3.5" style={{ color: '#fde047' }} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {urgentInvoices.map(({ purchase, analysis }) => {
              const next = analysis.nextPendingInstallment;
              if (!next) return null;

              const isVenceHoje = analysis.isToday;
              const isVencida = analysis.isOverdue;

              return (
                <div
                  key={purchase.id}
                  className={`p-3.5 rounded-xl border flex flex-col justify-between transition-all ${
                    isVenceHoje
                      ? 'border-2 border-amber-400'
                      : isVencida
                      ? 'border border-red-500/60'
                      : 'border border-yellow-400/30'
                  }`}
                  style={{ backgroundColor: '#0a0a0a' }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span className="font-mono text-xs font-black" style={{ color: '#fde047' }}>
                        NF-e {purchase.nfeNumber}
                      </span>
                      {isVenceHoje ? (
                        <span className="animate-pulse bg-amber-500/30 text-amber-300 border-2 border-amber-400 px-2 py-0.5 rounded-full text-[10px] font-black tracking-tight">
                          ⚠️ VENCE HOJE
                        </span>
                      ) : isVencida ? (
                        <span
                          className="border border-yellow-400 px-2 py-0.5 rounded-full text-[10px] font-black shadow-sm"
                          style={{ backgroundColor: '#fde047', color: '#dc2626' }}
                        >
                          🚨 VENCIDO HÁ {analysis.daysOverdue} DIA{analysis.daysOverdue > 1 ? 'S' : ''}
                        </span>
                      ) : (
                        <span className="bg-orange-500/25 text-orange-400 border border-orange-500/50 px-2 py-0.5 rounded-full text-[10px] font-bold">
                          ⏰ VENCE EM 1 DIA
                        </span>
                      )}
                    </div>

                    <h4 className="text-xs font-bold truncate" style={{ color: '#fde047' }}>
                      {purchase.supplierName}
                    </h4>

                    <div className="mt-2 flex items-center justify-between text-xs font-mono">
                      <span className="text-[11px]" style={{ color: '#e2e8f0' }}>
                        Parc. {next.installmentNumber}/{purchase.totalInstallmentsCount}:
                      </span>
                      <span className="font-black text-sm" style={{ color: '#fde047' }}>
                        R$ {next.amount.toFixed(2)}
                      </span>
                    </div>

                    <div className="text-[10px] mt-0.5 font-mono" style={{ color: '#fef08a' }}>
                      Vencimento: {analysis.dueDateFormatted}
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-800 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('parts')}
                      className="text-[11px] hover:underline transition-colors"
                      style={{ color: '#fde047' }}
                    >
                      Ver detalhes
                    </button>

                    {onPayPurchaseInstallment && (
                      <button
                        type="button"
                        onClick={() =>
                          onPayPurchaseInstallment(purchase.id, next.installmentNumber)
                        }
                        className="flex items-center gap-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-2.5 py-1 rounded-lg text-xs shadow-sm transition-all active:scale-95"
                        title="Pagar parcela agora (salva data atual do sistema)"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
                        Pagar R$ {next.amount.toFixed(2)}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Grid Principal: Pátio em Tempo Real & Alertas de Estoque */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pátio & Ordens Ativas (2 colunas) */}
        <div
          className="lg:col-span-2 highlight-black-lemon rounded-xl p-5 shadow-xl border"
          style={{ backgroundColor: '#000000', borderColor: '#fde047' }}
        >
          <div className="flex items-center justify-between mb-4 pb-3 border-b" style={{ borderColor: 'rgba(253, 224, 71, 0.25)' }}>
            <div>
              <h3
                className="text-base font-bold flex items-center gap-2"
                style={{ color: '#fde047' }}
              >
                <Car className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
                <span style={{ color: '#fde047' }}>Pátio da Oficina (Veículos em Andamento)</span>
              </h3>
              <p className="text-xs" style={{ color: '#fef08a' }}>
                Ordens abertas que necessitam de atenção ou liberação
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('orders')}
              className="text-xs font-semibold flex items-center gap-1 transition-colors hover:brightness-125"
              style={{ color: '#fde047' }}
            >
              Ver Kanban Completo
              <ArrowRight className="w-3.5 h-3.5" style={{ color: '#fde047' }} />
            </button>
          </div>

          <div className="space-y-3">
            {activeOrders.length === 0 ? (
              <div className="text-center py-8 text-sm" style={{ color: '#94a3b8' }}>
                Nenhum veículo em andamento no pátio no momento.
                <button
                  onClick={onNewOrder}
                  className="block mx-auto mt-2 text-xs font-bold hover:underline"
                  style={{ color: '#fde047' }}
                >
                  + Abrir Nova Ordem de Serviço
                </button>
              </div>
            ) : (
              activeOrders.slice(0, 5).map((order) => {
                const vehicle = getVehicle(order.vehicleId);
                const client = getClient(order.clientId);

                return (
                  <div
                    key={order.id}
                    onClick={() => onOpenOrder(order)}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 border rounded-xl cursor-pointer transition-all gap-3 hover:border-yellow-400/50"
                    style={{ backgroundColor: '#0a0a0a', borderColor: 'rgba(253, 224, 71, 0.25)' }}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-12 h-10 rounded-lg border flex flex-col items-center justify-center font-mono"
                        style={{ backgroundColor: '#000000', borderColor: 'rgba(253, 224, 71, 0.4)' }}
                      >
                        <span className="text-[9px] text-slate-400 leading-none">BR</span>
                        <span className="text-xs font-bold tracking-wider" style={{ color: '#fde047' }}>
                          {vehicle?.plate || 'S/PLACA'}
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm" style={{ color: '#fde047' }}>
                            {vehicle?.brand} {vehicle?.model}
                          </span>
                          <span className="text-xs text-slate-400">({order.orderNumber})</span>
                        </div>
                        <p className="text-xs text-slate-400">
                          Cliente: <span className="font-medium" style={{ color: '#e2e8f0' }}>{client?.name || 'Cliente'}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-800">
                      <div>{getStatusBadge(order.status)}</div>
                      <div className="text-right">
                        <div className="text-sm font-black" style={{ color: '#fde047' }}>
                          R$ {order.netTotal.toFixed(2)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Lucro: R$ {order.netProfit.toFixed(2)}
                        </div>
                      </div>

                      {/* Botão rápido WhatsApp de acordo com o status da O.S. */}
                      {client?.phone && vehicle && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const text = WhatsAppService.getMessageForOrder(order, client, vehicle);
                            WhatsAppService.openWhatsAppChat(client.phone, text);
                          }}
                          className="p-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-lg transition-colors"
                          title={WhatsAppService.getWhatsAppActionTitle(order.status)}
                        >
                          <MessageCircle className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Coluna Direita: Alertas de Peças & Estoque */}
        <div
          className="highlight-black-lemon rounded-xl p-5 shadow-xl border flex flex-col justify-between"
          style={{ backgroundColor: '#000000', borderColor: '#fde047' }}
        >
          <div>
            <div className="flex items-center justify-between mb-4 pb-3 border-b" style={{ borderColor: 'rgba(253, 224, 71, 0.25)' }}>
              <div>
                <h3
                  className="text-base font-bold flex items-center gap-2"
                  style={{ color: '#fde047' }}
                >
                  <AlertTriangle className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
                  <span style={{ color: '#fde047' }}>Peças com Estoque Baixo</span>
                </h3>
                <p className="text-xs" style={{ color: '#fef08a' }}>Itens no limite ou abaixo do mínimo</p>
              </div>
              <span
                className="font-black text-xs px-2.5 py-0.5 rounded-full border shadow-sm"
                style={{ backgroundColor: '#000000', color: '#fde047', borderColor: '#fde047' }}
              >
                {lowStockParts.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {lowStockParts.length === 0 ? (
                <div className="text-center py-6 text-xs flex flex-col items-center gap-2" style={{ color: '#94a3b8' }}>
                  <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                  <span style={{ color: '#e2e8f0' }}>Estoque de peças 100% regularizado!</span>
                </div>
              ) : (
                lowStockParts.map((part) => (
                  <div
                    key={part.id}
                    className="p-2.5 border rounded-lg flex items-center justify-between text-xs"
                    style={{ backgroundColor: '#0a0a0a', borderColor: 'rgba(253, 224, 71, 0.25)' }}
                  >
                    <div className="truncate pr-2">
                      <div className="font-semibold truncate" style={{ color: '#fde047' }}>
                        {part.description}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Cód: <span className="font-mono text-slate-300">{part.code}</span> | {part.brand}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className="font-black"
                        style={{ color: part.currentStock === 0 ? '#ef4444' : '#fde047' }}
                      >
                        {part.currentStock} {part.unit}
                      </div>
                      <div className="text-[10px] text-slate-400">Mín: {part.minStock}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t" style={{ borderColor: 'rgba(253, 224, 71, 0.25)' }}>
            <button
              onClick={() => onNavigateTab('parts')}
              className="w-full py-2.5 px-3 font-black rounded-lg text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-98"
              style={{ backgroundColor: '#fde047', color: '#000000' }}
            >
              <Package className="w-4 h-4 text-black stroke-[2.5]" />
              <span>Importar XML de Autopeças (NF-e)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
