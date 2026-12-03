import React, { useState } from 'react';
import {
  ServiceOrder,
  Part,
  Client,
  Vehicle,
  OrderStatus,
  SupplierPurchase,
  PaymentMethod,
} from '../types';
import {
  DollarSign,
  TrendingUp,
  Car,
  AlertTriangle,
  Clock,
  CheckCircle2,
  CheckCircle,
  Package,
  Wrench,
  ArrowRight,
  ExternalLink,
  MessageCircle,
  X,
  Calendar,
} from 'lucide-react';
import confetti from 'canvas-confetti';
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

  // Estados para Baixa Transparente de Parcela com Confirmação e Feedback
  const [payingInvoice, setPayingInvoice] = useState<{
    purchase: SupplierPurchase;
    installmentNumber: number;
    amount: number;
    dueDateFormatted: string;
    paidDate: string;
    paymentMethod: PaymentMethod;
  } | null>(null);

  const [paymentSuccessModal, setPaymentSuccessModal] = useState<{
    supplierName: string;
    nfeNumber: string;
    installmentNumber: number;
    totalInstallments: number;
    amount: number;
    paidDate: string;
    paymentMethod: string;
  } | null>(null);

  const [recentPaidBanner, setRecentPaidBanner] = useState<{
    nfeNumber: string;
    supplierName: string;
    amount: number;
    installmentNumber: number;
    paidDate: string;
  } | null>(null);
  // Cálculos Gerenciais
  const totalFaturamento = orders
    .filter((o) => o.status === 'finalizado' || o.isPaid)
    .reduce((acc, o) => acc + o.netTotal, 0);

  const totalLucroReal = orders
    .filter((o) => o.status === 'finalizado' || o.isPaid)
    .reduce((acc, o) => acc + o.netProfit, 0);

  const totalOSFinalizadas = orders.filter((o) => o.status === 'finalizado' || o.isPaid).length;
  const ticketMedio = totalOSFinalizadas > 0 ? totalFaturamento / totalOSFinalizadas : 0;

  // Carros no Pátio (Em execução primeiro, ordenados da atualização mais recente para a mais antiga)
  const statusPriority: Record<string, number> = {
    em_andamento: 0,
    pronto: 1,
    aprovado: 2,
    aguardando_aprovacao: 3,
    orcamento: 4,
  };
  const activeOrders = orders
    .filter((o) => o.status !== 'finalizado' && o.status !== 'cancelado')
    .sort((a, b) => {
      const pa = statusPriority[a.status] ?? 5;
      const pb = statusPriority[b.status] ?? 5;
      if (pa !== pb) return pa - pb;
      return new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime();
    });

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
            className="bg-black text-orange-400 border border-orange-500 text-xs px-2.5 py-1 rounded-md font-bold shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000', color: '#fb923c', borderColor: '#f97316' }}
          >
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: '#fb923c' }}></span>
            Orçamento
          </span>
        );
      case 'aguardando_aprovacao':
        return (
          <span
            className="bg-black text-yellow-300 border border-yellow-400 text-xs px-2.5 py-1 rounded-md font-bold shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000', color: '#fde047', borderColor: '#fde047' }}
          >
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: '#fde047' }}></span>
            Aguardando Aprovação
          </span>
        );
      case 'aprovado':
        return (
          <span
            className="bg-black text-sky-400 border border-sky-500 text-xs px-2.5 py-1 rounded-md font-bold shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000', color: '#38bdf8', borderColor: '#0ea5e9' }}
          >
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: '#38bdf8' }}></span>
            Aprovado
          </span>
        );
      case 'em_andamento':
        return (
          <span
            className="bg-black text-green-400 border border-green-500 text-xs px-2.5 py-1 rounded-md font-bold shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000', color: '#4ade80', borderColor: '#22c55e' }}
          >
            <span className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0" style={{ backgroundColor: '#4ade80' }}></span>
            Em Execução
          </span>
        );
      case 'pronto':
        return (
          <span
            className="bg-black text-lime-300 border border-lime-400 text-xs px-2.5 py-1 rounded-md font-bold shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000', color: '#ccff00', borderColor: '#a3e635' }}
          >
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: '#ccff00' }}></span>
            Pronto para Entrega
          </span>
        );
      case 'finalizado':
        return (
          <span
            className="bg-black text-green-500 border border-green-600 text-xs px-2.5 py-1 rounded-md font-semibold shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000', color: '#22c55e', borderColor: '#16a34a' }}
          >
            Finalizada / Paga
          </span>
        );
      default:
        return (
          <span
            className="bg-black text-red-400 border border-red-500 text-xs px-2.5 py-1 rounded-md font-medium shadow-sm inline-flex items-center gap-1.5"
            style={{ backgroundColor: '#000000', color: '#f87171', borderColor: '#ef4444' }}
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
        <div className="metric-card-rico bg-slate-900 border border-slate-800 rounded-xl p-5 relative overflow-hidden">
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
        <div className="metric-card-rico bg-slate-900 border border-amber-500/30 rounded-xl p-5 relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/20">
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
        <div className="metric-card-rico bg-slate-900 border border-slate-800 rounded-xl p-5 relative overflow-hidden">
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
        <div className="metric-card-rico bg-slate-900 border border-slate-800 rounded-xl p-5 relative overflow-hidden">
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
      {(urgentInvoices.length > 0 || (purchases && purchases.length > 0) || recentPaidBanner) && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-800 gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold ${
                overdueCount > 0
                  ? 'bg-red-500/15 text-red-400'
                  : todayCount > 0
                  ? 'bg-amber-500/15 text-amber-400'
                  : 'bg-emerald-500/15 text-emerald-400'
              }`}>
                {overdueCount > 0 || todayCount > 0 ? (
                  <AlertTriangle className="w-5 h-5 text-amber-400" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                )}
              </div>
              <div>
                <h3 className="text-sm font-black text-white flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-black shadow-sm"
                    style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.5)' }}
                  >
                    Vencimento de Notas Fiscais (NF-e Fornecedores)
                  </span>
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
                  {overdueCount === 0 && todayCount === 0 && (
                    <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 px-2 py-0.5 rounded-full text-[10px] font-black shadow-sm flex items-center gap-1">
                      ✓ TODAS EM DIA
                    </span>
                  )}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {overdueCount > 0 || todayCount > 0
                    ? 'Notas com parcelas pendentes de autopeças necessitando de quitação'
                    : 'Todas as duplicatas e faturas de autopeças estão em dia.'}
                </p>
              </div>
            </div>

            <button
              onClick={() => onNavigateTab('parts')}
              className="text-xs text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 transition-colors shrink-0"
            >
              Ver todas as compras no Estoque
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Banner de Quitação Recente (se uma parcela foi paga nesta sessão) */}
          {recentPaidBanner && (
            <div className="mb-3 p-3 bg-emerald-950/40 border border-emerald-500/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs animate-in fade-in">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-slate-200">
                  Parcela {recentPaidBanner.installmentNumber} da <strong>NF-e {recentPaidBanner.nfeNumber} ({recentPaidBanner.supplierName})</strong> no valor de <strong>R$ {recentPaidBanner.amount.toFixed(2)}</strong> foi quitada e lançada no Financeiro.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigateTab('financial')}
                  className="text-xs font-black text-emerald-400 hover:text-emerald-300 underline"
                >
                  Ver no Financeiro →
                </button>
                <button
                  type="button"
                  onClick={() => setRecentPaidBanner(null)}
                  className="text-slate-400 hover:text-white p-1"
                  title="Fechar aviso"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {urgentInvoices.length === 0 ? (
            <div className="text-center py-6 text-xs text-slate-400 bg-slate-950/40 border border-slate-800/80 rounded-xl flex flex-col items-center gap-2">
              <div className="w-9 h-9 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <span className="text-slate-200 font-bold text-sm">Nenhuma fatura de fornecedor vencida ou pendente para hoje!</span>
              <p className="text-slate-400 max-w-md">
                O contas a pagar de fornecedores está 100% regularizado. As notas baixadas constam no livro de despesas do Financeiro.
              </p>
              <button
                onClick={() => onNavigateTab('parts')}
                className="mt-1 text-xs text-amber-400 hover:text-amber-300 font-bold hover:underline flex items-center gap-1"
              >
                Acompanhar histórico de compras e duplicatas
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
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
                        ? 'bg-amber-500/10 border-2 border-amber-400 shadow-lg shadow-amber-500/10'
                        : isVencida
                        ? 'bg-red-950/20 border-red-500/60'
                        : 'bg-orange-950/20 border-orange-500/40'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1.5">
                        <span className="font-mono text-xs font-black text-amber-400">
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

                      <h4 className="text-xs font-bold text-white truncate">
                        {purchase.supplierName}
                      </h4>

                      <div className="mt-2 flex items-center justify-between text-xs font-mono">
                        <span className="text-slate-400 text-[11px]">
                          Parc. {next.installmentNumber}/{purchase.totalInstallmentsCount}:
                        </span>
                        <span className="font-black text-white text-sm">
                          R$ {next.amount.toFixed(2)}
                        </span>
                      </div>

                      <div className="text-[10px] text-slate-400 mt-0.5 font-mono">
                        Vencimento: {analysis.dueDateFormatted}
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-800 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigateTab('parts')}
                        className="text-[11px] text-slate-400 hover:text-white transition-colors"
                      >
                        Ver detalhes
                      </button>

                      {onPayPurchaseInstallment && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayingInvoice({
                              purchase,
                              installmentNumber: next.installmentNumber,
                              amount: next.amount,
                              dueDateFormatted: analysis.dueDateFormatted,
                              paidDate: new Date().toISOString().split('T')[0],
                              paymentMethod: 'pix',
                            });
                          }}
                          className="flex items-center gap-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-2.5 py-1 rounded-lg text-xs shadow-sm transition-all active:scale-95"
                          title="Clique para conferir e confirmar o pagamento"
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
          )}
        </div>
      )}

      {/* Grid Principal: Pátio em Tempo Real & Alertas de Estoque */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pátio & Ordens Ativas (2 colunas) */}
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-2 px-3 py-1 rounded-lg text-sm font-black shadow-sm"
                  style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.5)' }}
                >
                  <Car className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
                  Pátio da Oficina (Veículos em Andamento)
                </span>
              </h3>
              <p className="text-xs text-slate-400">
                Ordens abertas que necessitam de atenção ou liberação
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('orders')}
              className="text-xs text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1 transition-colors"
            >
              Ver Kanban Completo
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3">
            {activeOrders.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">
                Nenhum veículo em andamento no pátio no momento.
                <button
                  onClick={onNewOrder}
                  className="block mx-auto mt-2 text-xs font-bold text-amber-400 hover:underline"
                >
                  + Abrir Nova Ordem de Serviço
                </button>
              </div>
            ) : (
              activeOrders.map((order) => {
                const vehicle = getVehicle(order.vehicleId);
                const client = getClient(order.clientId);

                return (
                  <div
                    key={order.id}
                    onClick={() => onOpenOrder(order)}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 bg-slate-800/70 hover:bg-slate-800 card-uniform rounded-xl cursor-pointer transition-all gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="min-w-[68px] px-2 h-11 rounded-lg flex flex-col items-center justify-center font-mono shrink-0 shadow-sm"
                        style={{
                          backgroundColor: '#000000',
                          border: '1px solid rgba(253, 224, 71, 0.55)',
                          color: '#fde047',
                        }}
                      >
                        <span className="text-[9px] font-black leading-none tracking-widest" style={{ color: '#fde047', opacity: 0.85 }}>
                          BR
                        </span>
                        <span className="text-xs font-black tracking-wider mt-0.5" style={{ color: '#fde047' }}>
                          {vehicle?.plate || 'S/PLACA'}
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-white">
                            {vehicle?.brand} {vehicle?.model}
                          </span>
                          <span className="text-xs text-slate-400">({order.orderNumber})</span>
                        </div>
                        <p className="text-xs text-slate-400">
                          Cliente: <span className="text-slate-300">{client?.name || 'Cliente'}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-700/50">
                      <div>{getStatusBadge(order.status)}</div>
                      <div className="text-right">
                        <div className="text-sm font-black text-amber-400">
                          R$ {order.netTotal.toFixed(2)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {order.services.length} serv • {order.parts.length} peça{order.parts.length !== 1 ? 's' : ''}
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
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <span
                    className="inline-flex items-center gap-2 px-3 py-1 rounded-lg text-sm font-black shadow-sm"
                    style={{ backgroundColor: '#000000', color: '#fde047', border: '1px solid rgba(253, 224, 71, 0.5)' }}
                  >
                    <AlertTriangle className="w-4 h-4 text-yellow-300" style={{ color: '#fde047' }} />
                    Peças com Estoque Baixo
                  </span>
                </h3>
                <p className="text-xs text-slate-400">Itens no limite ou abaixo do mínimo</p>
              </div>
              <span className="bg-amber-500/20 text-amber-400 font-bold text-xs px-2 py-0.5 rounded-full">
                {lowStockParts.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {lowStockParts.length === 0 ? (
                <div className="text-center py-6 text-slate-500 text-xs flex flex-col items-center gap-2">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                  Estoque de peças 100% regularizado!
                </div>
              ) : (
                lowStockParts.map((part) => (
                  <div
                    key={part.id}
                    className="p-2.5 bg-slate-800/80 card-uniform rounded-xl flex items-center justify-between text-xs"
                  >
                    <div className="truncate pr-2">
                      <div className="font-semibold text-slate-200 truncate">{part.description}</div>
                      <div className="text-[11px] text-slate-400">
                        Cód: {part.code} | {part.brand}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`font-black ${
                          part.currentStock === 0 ? 'text-red-400' : 'text-amber-400'
                        }`}
                      >
                        {part.currentStock} {part.unit}
                      </div>
                      <div className="text-[10px] text-slate-500">Mín: {part.minStock}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-800">
            <button
              onClick={() => onNavigateTab('parts')}
              className="w-full py-2.5 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
            >
              <Package className="w-4 h-4" />
              Importar XML de Autopeças (NF-e)
            </button>
          </div>
        </div>
      </div>

      {/* Modal de Confirmação de Baixa de Pagamento da NF-e */}
      {payingInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold">
                  <DollarSign className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">Baixar Pagamento de NF-e</h3>
                  <p className="text-xs text-slate-400">Confirmação de quitação de duplicata</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPayingInvoice(null)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3.5 space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Fornecedor:</span>
                <span className="font-bold text-white truncate max-w-[220px]">
                  {payingInvoice.purchase.supplierName}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Nota Fiscal (NF-e):</span>
                <span className="font-mono font-black text-amber-400">
                  NF-e {payingInvoice.purchase.nfeNumber}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Parcela:</span>
                <span className="font-bold text-slate-200">
                  {payingInvoice.installmentNumber} de {payingInvoice.purchase.totalInstallmentsCount}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-400">Vencimento Original:</span>
                <span className="font-mono text-slate-300">{payingInvoice.dueDateFormatted}</span>
              </div>
              <div className="pt-2 border-t border-slate-700/60 flex justify-between items-center">
                <span className="text-xs font-bold text-slate-300">Valor a Quitar:</span>
                <span className="text-xl font-black text-emerald-400 font-mono">
                  R$ {payingInvoice.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-400" />
                Data Efetiva do Pagamento:
              </label>
              <input
                type="date"
                value={payingInvoice.paidDate}
                onChange={(e) => setPayingInvoice({ ...payingInvoice, paidDate: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs font-mono focus:border-amber-400 outline-none"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Padrão: Hoje. Altere caso o pagamento tenha sido efetuado em data retroativa.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Forma de Pagamento Utilizada:
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['pix', 'boleto', 'dinheiro', 'cartao_debito', 'cartao_credito', 'transferencia'] as PaymentMethod[]).map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPayingInvoice({ ...payingInvoice, paymentMethod: method })}
                    className={`py-1.5 px-2 rounded-lg text-xs font-bold border transition-all ${
                      payingInvoice.paymentMethod === method
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-sm'
                        : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {method === 'pix' ? 'Pix' : method === 'boleto' ? 'Boleto' : method === 'dinheiro' ? 'Dinheiro' : method === 'cartao_debito' ? 'Débito' : method === 'cartao_credito' ? 'Crédito' : 'Transf/TED'}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl text-[11px] text-amber-300 space-y-1">
              <div className="font-bold">ℹ️ Integração Automática:</div>
              <p>• A parcela da NF-e constará como <strong>Quitada</strong> no estoque.</p>
              <p>• Uma despesa de <strong>R$ {payingInvoice.amount.toFixed(2)}</strong> será lançada no livro Caixa / Financeiro da oficina.</p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setPayingInvoice(null)}
                className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onPayPurchaseInstallment) {
                    onPayPurchaseInstallment(
                      payingInvoice.purchase.id,
                      payingInvoice.installmentNumber,
                      payingInvoice.paidDate
                    );
                  }
                  try {
                    confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
                  } catch {}
                  setPaymentSuccessModal({
                    supplierName: payingInvoice.purchase.supplierName,
                    nfeNumber: payingInvoice.purchase.nfeNumber,
                    installmentNumber: payingInvoice.installmentNumber,
                    totalInstallments: payingInvoice.purchase.totalInstallmentsCount,
                    amount: payingInvoice.amount,
                    paidDate: payingInvoice.paidDate,
                    paymentMethod: payingInvoice.paymentMethod,
                  });
                  setRecentPaidBanner({
                    nfeNumber: payingInvoice.purchase.nfeNumber,
                    supplierName: payingInvoice.purchase.supplierName,
                    amount: payingInvoice.amount,
                    installmentNumber: payingInvoice.installmentNumber,
                    paidDate: payingInvoice.paidDate,
                  });
                  setPayingInvoice(null);
                }}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-md transition-all active:scale-95"
              >
                <CheckCircle2 className="w-4 h-4 stroke-[2.5]" />
                Confirmar Pagamento de R$ {payingInvoice.amount.toFixed(2)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Sucesso com Comprovante e Direcionamento ao Financeiro */}
      {paymentSuccessModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl max-w-md w-full p-6 shadow-2xl text-center space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border-2 border-emerald-500/40">
              <CheckCircle2 className="w-8 h-8 stroke-[2.5]" />
            </div>

            <div>
              <h3 className="text-lg font-black text-white">Pagamento Registrado com Sucesso!</h3>
              <p className="text-xs text-slate-400 mt-1">A duplicata foi baixada e integrada ao caixa da oficina.</p>
            </div>

            <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 text-left space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Fornecedor:</span>
                <span className="font-bold text-white">{paymentSuccessModal.supplierName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Nota Fiscal:</span>
                <span className="font-mono font-bold text-amber-400">NF-e {paymentSuccessModal.nfeNumber}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Parcela:</span>
                <span className="font-bold text-slate-200">
                  {paymentSuccessModal.installmentNumber} de {paymentSuccessModal.totalInstallments} (Quitada ✓)
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Data de Liquidação:</span>
                <span className="font-mono text-slate-300">
                  {paymentSuccessModal.paidDate.split('-').reverse().join('/')}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-800 flex justify-between items-center">
                <span className="text-slate-300 font-bold">Valor Pago:</span>
                <span className="text-lg font-black text-emerald-400 font-mono">
                  R$ {paymentSuccessModal.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-left text-xs text-emerald-300 flex items-start gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Lançamento incluído no Financeiro:</span>
                <span className="text-[11px] text-slate-300">
                  O valor de R$ {paymentSuccessModal.amount.toFixed(2)} já consta como saída realizada no livro de despesas da oficina.
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setPaymentSuccessModal(null);
                  onNavigateTab('financial');
                }}
                className="w-full sm:w-1/2 py-2.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md transition-all active:scale-95"
              >
                <DollarSign className="w-4 h-4 stroke-[2.5]" />
                Ver no Financeiro
              </button>
              <button
                type="button"
                onClick={() => setPaymentSuccessModal(null)}
                className="w-full sm:w-1/2 py-2.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition-colors"
              >
                Entendido / Concluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
