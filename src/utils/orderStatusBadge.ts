import type { OrderStatus } from '../types';

export interface OrderStatusVisual {
  label: string;
  color: string;
  borderColor: string;
  backgroundColor: string;
  pulse?: boolean;
}

export function getOrderStatusVisual(status: OrderStatus): OrderStatusVisual {
  switch (status) {
    case 'orcamento':
      return {
        label: 'Orçamento',
        color: '#fb923c',
        borderColor: '#f97316',
        backgroundColor: '#000000',
      };
    case 'aguardando_aprovacao':
      return {
        label: 'Aguardando Aprovação',
        color: '#fde047',
        borderColor: '#fde047',
        backgroundColor: '#000000',
      };
    case 'aprovado':
      return {
        label: 'Aprovado',
        color: '#38bdf8',
        borderColor: '#0ea5e9',
        backgroundColor: '#000000',
      };
    case 'em_andamento':
      return {
        label: 'Em Execução',
        color: '#4ade80',
        borderColor: '#22c55e',
        backgroundColor: '#000000',
        pulse: true,
      };
    case 'pronto':
      return {
        label: 'Pronto para Entrega',
        color: '#ccff00',
        borderColor: '#a3e635',
        backgroundColor: '#000000',
      };
    case 'finalizado':
      return {
        label: 'Finalizada / Paga',
        color: '#22c55e',
        borderColor: '#16a34a',
        backgroundColor: '#000000',
      };
    case 'cancelado':
    default:
      return {
        label: 'Cancelada',
        color: '#f87171',
        borderColor: '#ef4444',
        backgroundColor: '#000000',
      };
  }
}
