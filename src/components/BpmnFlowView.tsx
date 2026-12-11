import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Download,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Info,
} from 'lucide-react';

interface BpmnFlowViewProps {
  onBack: () => void;
  onOpenNewOrder?: () => void;
}

type ActorId = 'C' | 'A' | 'M' | 'S';

type NodeType =
  | 'start'
  | 'task'
  | 'quick'
  | 'system'
  | 'gateway'
  | 'endCancel'
  | 'endSuccess';

interface BpmnNode {
  id: string;
  stage: number;
  actor: ActorId;
  type: NodeType;
  x: number;
  y: number;
  badge?: string;
  label: string;
  labelPos?: 'left' | 'right' | 'top' | 'bottom';
  statusTag: string;
  tip: string;
}

interface BpmnEdge {
  id: string;
  from: string;
  to: string;
  points: [number, number][];
  dashed?: boolean;
  label?: string;
  labelAt?: [number, number];
  variant?: 'default' | 'approve' | 'reject' | 'loop';
}

interface StageDef {
  number: number;
  title: string;
  statusSub: string;
  rows: number;
  headerY: number;
  contentTop: number;
  contentBottom: number;
  rowCenters: number[];
}

const SVG_WIDTH = 1200;
const COL_WIDTH = 300;
const LANE_HEADER_H = 54;
const STAGE_HEADER_H = 42;
const ROW_H = 120;
const STAGE_GAP = 24;
const TOP_PAD = 12;
const BOTTOM_PAD = 42;

const ACTORS: {
  id: ActorId;
  x: number;
  colLeft: number;
  label: string;
  role: string;
  stroke: string;
  fill: string;
  band: string;
  badgeBg: string;
}[] = [
  {
    id: 'C',
    x: 150,
    colLeft: 0,
    label: 'Cliente',
    role: 'Aprova orçamento, envia/recebe informações e retira o veículo',
    stroke: '#2563eb',
    fill: '#eff6ff',
    band: 'rgba(37, 99, 235, 0.045)',
    badgeBg: '#dbeafe',
  },
  {
    id: 'A',
    x: 450,
    colLeft: 300,
    label: 'Atendimento / Recepção',
    role: 'Abre O.S., monta proposta, dispara orçamento, libera entrega e fecha',
    stroke: '#f45b0b',
    fill: '#fff7ed',
    band: 'rgba(244, 91, 11, 0.045)',
    badgeBg: '#ffedd5',
  },
  {
    id: 'M',
    x: 750,
    colLeft: 600,
    label: 'Mecânico / Pátio',
    role: 'Diagnostica, executa serviço, sinaliza pausa/peça ou conclusão em 1 clique',
    stroke: '#d97706',
    fill: '#fffbeb',
    band: 'rgba(217, 119, 6, 0.045)',
    badgeBg: '#fef3c7',
  },
  {
    id: 'S',
    x: 1050,
    colLeft: 900,
    label: 'Sistema (OficinaMestre Pro)',
    role: 'Gera histórico, calcula garantias/comissões/DRE, dispara mensagens e atualiza status',
    stroke: '#16a34a',
    fill: '#f0fdf4',
    band: 'rgba(22, 163, 74, 0.045)',
    badgeBg: '#dcfce7',
  },
];

const ACTOR_MAP: Record<ActorId, (typeof ACTORS)[number]> = {
  C: ACTORS[0],
  A: ACTORS[1],
  M: ACTORS[2],
  S: ACTORS[3],
};

function wrapLines(text: string, maxChars: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function estimateTextWidth(text: string, fontSize = 11.5): number {
  return Math.max(24, text.length * fontSize * 0.56);
}

function buildLayout() {
  const defs = [
    {
      number: 1,
      title: '1. Receber veículo e abrir O.S.',
      statusSub: 'Status: 1. Orçamento · Ator: Atendimento + Mecânico',
      rows: 3,
    },
    {
      number: 2,
      title: '2. Montar e enviar orçamento',
      statusSub: 'Status: 2. Aguardando Aprovação · Ator: Atendimento + Sistema',
      rows: 3,
    },
    {
      number: 3,
      title: '3. Decisão de aprovação do cliente',
      statusSub: 'Gateway Exclusivo (◇): Aprovado vs. Reprovado / Ajuste',
      rows: 3,
    },
    {
      number: 4,
      title: '4. Executar serviço no pátio',
      statusSub: 'Status: 4. Em Execução · Ator: Mecânico / Pátio',
      rows: 3,
    },
    {
      number: 5,
      title: '5. Avisar cliente e liberar veículo',
      statusSub: 'Status: 5. Pronto para Retirada · Ator: Sistema + Atendimento',
      rows: 2,
    },
    {
      number: 6,
      title: '6. Finalizar e faturar O.S.',
      statusSub: 'Evento de Fim (◉) · Status: 6. Finalizada · Ator: Atendimento + Sistema',
      rows: 3,
    },
  ];

  let y = TOP_PAD;
  const stages: StageDef[] = defs.map((d) => {
    const headerY = y;
    const contentTop = headerY + STAGE_HEADER_H;
    const rowCenters: number[] = [];
    for (let i = 0; i < d.rows; i++) {
      rowCenters.push(contentTop + i * ROW_H + ROW_H / 2);
    }
    const contentBottom = contentTop + d.rows * ROW_H;
    y = contentBottom + STAGE_GAP;
    return {
      ...d,
      headerY,
      contentTop,
      contentBottom,
      rowCenters,
    };
  });

  const totalHeight = y - STAGE_GAP + BOTTOM_PAD;
  const R1 = stages[0].rowCenters;
  const R2 = stages[1].rowCenters;
  const R3 = stages[2].rowCenters;
  const R4 = stages[3].rowCenters;
  const R5 = stages[4].rowCenters;
  const R6 = stages[5].rowCenters;

  const nodes: BpmnNode[] = [
    // Etapa 1
    {
      id: 's1_start',
      stage: 1,
      actor: 'C',
      type: 'start',
      x: 150,
      y: R1[0],
      label: 'Cliente chega ou solicita atendimento',
      labelPos: 'bottom',
      statusTag: 'Evento de Início (○)',
      tip: 'O fluxo começa quando o cliente chega presencialmente na oficina ou solicita atendimento para o veículo.',
    },
    {
      id: 's1_atend',
      stage: 1,
      actor: 'A',
      type: 'task',
      x: 450,
      y: R1[0],
      badge: 'TAREFA · ATENDIMENTO',
      label: 'Registra veículo, KM, combustível, checklist e abre O.S.',
      statusTag: '1. Orçamento',
      tip: 'Atendimento coleta dados do proprietário e do veículo, registra quilometragem, nível de combustível, checklist de entrada e abre a Ordem de Serviço.',
    },
    {
      id: 's1_mec',
      stage: 1,
      actor: 'M',
      type: 'task',
      x: 750,
      y: R1[1],
      badge: 'TAREFA · MECÂNICO',
      label: 'Diagnóstico inicial: aponta serviços e peças necessárias',
      statusTag: '1. Orçamento',
      tip: 'Mecânico realiza a avaliação técnica inicial no veículo e aponta os serviços de mão de obra e peças necessárias.',
    },
    {
      id: 's1_sys',
      stage: 1,
      actor: 'S',
      type: 'system',
      x: 1050,
      y: R1[2],
      badge: 'AÇÃO DO SISTEMA',
      label: 'Cria O.S. em 1. Orçamento e grava data/hora de entrada',
      statusTag: '1. Orçamento',
      tip: 'O OficinaMestre Pro cria oficialmente a O.S. no status 1. Orçamento e registra data e hora exatas da entrada.',
    },

    // Etapa 2
    {
      id: 's2_atend_rev',
      stage: 2,
      actor: 'A',
      type: 'task',
      x: 450,
      y: R2[0],
      badge: 'TAREFA · ATENDIMENTO',
      label: 'Revisa serviços, peças, descontos, validade e observações',
      statusTag: '2. Aguardando Aprovação',
      tip: 'Atendimento confere todos os valores de serviços e peças, aplica eventuais descontos, define validade da proposta e observações ao cliente.',
    },
    {
      id: 's2_atend_env',
      stage: 2,
      actor: 'A',
      type: 'quick',
      x: 450,
      y: R2[1],
      badge: 'AÇÃO RÁPIDA · 1 CLIQUE',
      label: 'Clica em Enviar Orçamento (transição direta)',
      statusTag: '2. Aguardando Aprovação',
      tip: 'Gatilho direto sem abrir menus extras: com um clique em Enviar Orçamento, a proposta avança imediatamente.',
    },
    {
      id: 's2_sys_env',
      stage: 2,
      actor: 'S',
      type: 'system',
      x: 1050,
      y: R2[2],
      badge: 'AÇÃO DO SISTEMA',
      label: 'Status 2. Aguardando Aprovação, grava envio e gera link/msg',
      statusTag: '2. Aguardando Aprovação',
      tip: 'Sistema muda automaticamente o status para 2. Aguardando Aprovação, registra o horário do envio e gera a mensagem/link de aprovação para o cliente.',
    },

    // Etapa 3
    {
      id: 's3_gw',
      stage: 3,
      actor: 'C',
      type: 'gateway',
      x: 185,
      y: R3[0],
      label: 'Aprova orçamento na validade?',
      labelPos: 'left',
      statusTag: 'Gateway Exclusivo (◇)',
      tip: 'Decisão exclusiva do cliente: aprova a proposta dentro da validade ou solicita ajuste / reprova o orçamento.',
    },
    {
      id: 's3_atend_neg',
      stage: 3,
      actor: 'A',
      type: 'task',
      x: 450,
      y: R3[0],
      badge: 'NÃO APROVADO / AJUSTE',
      label: 'Negocia, ajusta itens ou encerra com motivo obrigatório',
      statusTag: 'Ajuste ou Cancelada',
      tip: 'Se não aprovado de imediato, o atendimento negocia e ajusta itens (retornando para revisão do orçamento) ou encerra como Cancelada informando motivo curto obrigatório.',
    },
    {
      id: 's3_end_cancel',
      stage: 3,
      actor: 'A',
      type: 'endCancel',
      x: 450,
      y: R3[1],
      label: 'O.S. Cancelada (motivo curto + histórico)',
      labelPos: 'right',
      statusTag: 'Fim (Cancelada)',
      tip: 'Encerramento sem execução: grava automaticamente o motivo curto obrigatório e o registro completo no histórico do cliente e veículo.',
    },
    {
      id: 's3_sys_aprov',
      stage: 3,
      actor: 'S',
      type: 'system',
      x: 1050,
      y: R3[2],
      badge: 'RAMO APROVADO · SISTEMA',
      label: 'Status 3. Aprovado, fixa garantia e destaca na fila do pátio',
      statusTag: '3. Aprovado',
      tip: 'Com a aprovação do cliente, o sistema altera o status para 3. Aprovado, fixa o prazo de garantia pós-aprovação e destaca a O.S. como prioridade na fila do pátio.',
    },

    // Etapa 4
    {
      id: 's4_mec_ini',
      stage: 4,
      actor: 'M',
      type: 'quick',
      x: 750,
      y: R4[0],
      badge: 'AÇÃO RÁPIDA · 1 CLIQUE',
      label: 'Mecânico toca em Iniciar Execução no pátio/mobile',
      statusTag: '4. Em Execução',
      tip: 'Na visão simplificada do pátio ou no celular, o mecânico inicia a execução do serviço com apenas 1 toque.',
    },
    {
      id: 's4_gw',
      stage: 4,
      actor: 'M',
      type: 'gateway',
      x: 750,
      y: R4[1],
      label: 'Falta peça ou novo diagnóstico?',
      labelPos: 'left',
      statusTag: 'Gateway de Impeditivo (◇)',
      tip: 'Verifica durante o reparo se há falta de peça ou necessidade de novo diagnóstico técnico.',
    },
    {
      id: 's4_pausa',
      stage: 4,
      actor: 'S',
      type: 'task',
      x: 1050,
      y: R4[1],
      badge: 'IMPEDITIVO · 1 TOQUE',
      label: 'Pausado / Aguardando Peça + notifica atendimento',
      statusTag: 'Pausado / Aguardando Peça',
      tip: 'Sinaliza pausa com motivo em 1 toque e alerta o atendimento. Assim que a peça chega na oficina, o mecânico retoma 4. Em Execução.',
    },
    {
      id: 's4_mec_fim',
      stage: 4,
      actor: 'M',
      type: 'quick',
      x: 750,
      y: R4[2],
      badge: 'CONCLUSÃO · 1 CLIQUE',
      label: 'Conclui execução técnica e toca Pronto para Retirada',
      statusTag: '4. Em Execução -> 5. Pronto',
      tip: 'Sem impeditivos, o mecânico conclui todos os serviços e toca em Pronto para Retirada em 1 clique.',
    },

    // Etapa 5
    {
      id: 's5_sys_pronto',
      stage: 5,
      actor: 'S',
      type: 'system',
      x: 1050,
      y: R5[0],
      badge: 'AÇÃO DO SISTEMA',
      label: 'Status 5. Pronto para Retirada e prepara aviso WhatsApp',
      statusTag: '5. Pronto para Retirada',
      tip: 'Sistema muda o status para 5. Pronto para Retirada e já deixa pronto o aviso rápido (WhatsApp) com resumo dos serviços e valor total.',
    },
    {
      id: 's5_cli_retira',
      stage: 5,
      actor: 'C',
      type: 'task',
      x: 150,
      y: R5[1],
      badge: 'CLIENTE',
      label: 'Recebe aviso com resumo/valor e retira veículo',
      statusTag: '5. Pronto para Retirada',
      tip: 'Cliente recebe a notificação com resumo do que foi executado e comparece à oficina para retirar o veículo.',
    },
    {
      id: 's5_atend_libera',
      stage: 5,
      actor: 'A',
      type: 'task',
      x: 450,
      y: R5[1],
      badge: 'TAREFA · ATENDIMENTO',
      label: 'Confirma retirada e coleta assinatura/confirmação',
      statusTag: '5. Pronto para Retirada',
      tip: 'Atendimento valida a entrega do veículo e registra assinatura ou confirmação de entrega pelo cliente.',
    },

    // Etapa 6
    {
      id: 's6_atend_fin',
      stage: 6,
      actor: 'A',
      type: 'task',
      x: 450,
      y: R6[0],
      badge: 'TAREFA · ATENDIMENTO',
      label: 'Confirma pagamento e clica em Finalizar O.S.',
      statusTag: '6. Finalizada',
      tip: 'Atendimento confirma a forma de pagamento recebida (Pix, cartão, dinheiro ou prazo) e aciona Finalizar O.S.',
    },
    {
      id: 's6_sys_cons',
      stage: 6,
      actor: 'S',
      type: 'system',
      x: 1050,
      y: R6[1],
      badge: 'AÇÃO DO SISTEMA',
      label: 'Consolida faturamento, comissão, DRE, garantia e data de retorno',
      statusTag: '6. Finalizada',
      tip: 'Sistema consolida faturamento no caixa, comissão do mecânico, margem/DRE, garantia (90d CDC) e calcula o informe da data de retorno ao cliente conforme as regras do perfil de uso (Passeio, App/Táxi, Frota, Trajeto Curto ou Moderado).',
    },
    {
      id: 's6_cli_retorno',
      stage: 6,
      actor: 'C',
      type: 'task',
      x: 150,
      y: R6[1],
      badge: 'RETORNO · PERFIL DO CLIENTE',
      label: 'Recebe informe da data de retorno conforme regras do perfil',
      statusTag: 'Preventiva Agendada',
      tip: 'O cliente recebe a data prevista de retorno definida automaticamente pelas regras do seu perfil (ex.: Passeio ~1.000 km/mês, App/Severo ~3.500 km/mês, Frota ~4.000 km/mês, Curto/Severo ~1.200 km/mês ou Moderado ~1.600 km/mês).',
    },
    {
      id: 's6_end',
      stage: 6,
      actor: 'S',
      type: 'endSuccess',
      x: 1050,
      y: R6[2],
      label: '6. Finalizada · Histórico e retorno registrados',
      labelPos: 'left',
      statusTag: 'Evento de Fim (◉)',
      tip: 'Registra a conclusão definitiva no histórico do veículo/cliente, consolida a agenda de retorno preventivo por perfil e encerra o ciclo operacional da O.S.',
    },
  ];

  const nodeMap: Record<string, BpmnNode> = {};
  nodes.forEach((n) => {
    nodeMap[n.id] = n;
  });

  const gap12 = stages[1].headerY - 12;
  const gap23 = stages[2].headerY - 12;
  const gap34 = stages[3].headerY - 12;
  const gap45 = stages[4].headerY - 12;

  const edges: BpmnEdge[] = [
    // Etapa 1
    {
      id: 'e1',
      from: 's1_start',
      to: 's1_atend',
      points: [
        [150 + 25, R1[0]],
        [450 - 108, R1[0]],
      ],
    },
    {
      id: 'e2',
      from: 's1_atend',
      to: 's1_mec',
      points: [
        [450, R1[0] + 38],
        [450, (R1[0] + R1[1]) / 2],
        [750, (R1[0] + R1[1]) / 2],
        [750, R1[1] - 38],
      ],
    },
    {
      id: 'e3',
      from: 's1_mec',
      to: 's1_sys',
      points: [
        [750, R1[1] + 38],
        [750, (R1[1] + R1[2]) / 2],
        [1050, (R1[1] + R1[2]) / 2],
        [1050, R1[2] - 38],
      ],
    },

    // Etapa 1 -> Etapa 2
    {
      id: 'e4',
      from: 's1_sys',
      to: 's2_atend_rev',
      points: [
        [1050, R1[2] + 38],
        [1050, gap12],
        [450, gap12],
        [450, R2[0] - 38],
      ],
    },
    {
      id: 'e5',
      from: 's2_atend_rev',
      to: 's2_atend_env',
      points: [
        [450, R2[0] + 38],
        [450, R2[1] - 38],
      ],
    },
    {
      id: 'e6',
      from: 's2_atend_env',
      to: 's2_sys_env',
      points: [
        [450, R2[1] + 38],
        [450, (R2[1] + R2[2]) / 2],
        [1050, (R2[1] + R2[2]) / 2],
        [1050, R2[2] - 38],
      ],
    },

    // Etapa 2 -> Etapa 3 (envio ao cliente)
    {
      id: 'e7',
      from: 's2_sys_env',
      to: 's3_gw',
      dashed: true,
      label: 'Mensagem / Link de Orçamento',
      labelAt: [620, gap23],
      points: [
        [1050, R2[2] + 38],
        [1050, gap23],
        [185, gap23],
        [185, R3[0] - 41],
      ],
    },

    // Gateway 3: Ramo NÃO APROVADO / AJUSTE
    {
      id: 'e8',
      from: 's3_gw',
      to: 's3_atend_neg',
      variant: 'reject',
      label: 'NÃO / AJUSTE',
      labelAt: [284, R3[0]],
      points: [
        [185 + 41, R3[0]],
        [450 - 108, R3[0]],
      ],
    },
    // Loop de ajuste de volta para Etapa 2
    {
      id: 'e9',
      from: 's3_atend_neg',
      to: 's2_atend_rev',
      dashed: true,
      variant: 'loop',
      label: 'Ajusta itens',
      labelAt: [648, R2[1]],
      points: [
        [450 + 108, R3[0]],
        [648, R3[0]],
        [648, R2[0]],
        [450 + 108, R2[0]],
      ],
    },
    // Encerra como Cancelada
    {
      id: 'e10',
      from: 's3_atend_neg',
      to: 's3_end_cancel',
      variant: 'reject',
      label: 'Cancelada',
      labelAt: [450, (R3[0] + 38 + R3[1] - 25) / 2],
      points: [
        [450, R3[0] + 38],
        [450, R3[1] - 25],
      ],
    },

    // Gateway 3: Ramo APROVADO
    {
      id: 'e11',
      from: 's3_gw',
      to: 's3_sys_aprov',
      variant: 'approve',
      label: 'APROVADO',
      labelAt: [330, R3[2]],
      points: [
        [185, R3[0] + 41],
        [185, R3[2]],
        [1050 - 108, R3[2]],
      ],
    },

    // Etapa 3 -> Etapa 4
    {
      id: 'e12',
      from: 's3_sys_aprov',
      to: 's4_mec_ini',
      points: [
        [1050, R3[2] + 38],
        [1050, gap34],
        [750, gap34],
        [750, R4[0] - 38],
      ],
    },
    {
      id: 'e13',
      from: 's4_mec_ini',
      to: 's4_gw',
      points: [
        [750, R4[0] + 38],
        [750, R4[1] - 41],
      ],
    },

    // Gateway 4: SIM (Falta peça / novo diagnóstico)
    {
      id: 'e14',
      from: 's4_gw',
      to: 's4_pausa',
      variant: 'reject',
      label: 'SIM',
      labelAt: [868, R4[1]],
      points: [
        [750 + 41, R4[1]],
        [1050 - 108, R4[1]],
      ],
    },
    // Retoma execução após chegada da peça
    {
      id: 'e15',
      from: 's4_pausa',
      to: 's4_mec_ini',
      dashed: true,
      variant: 'loop',
      label: 'Peça chegou · Retoma execução',
      labelAt: [995, R4[0] - 22],
      points: [
        [1050, R4[1] - 38],
        [1050, R4[0]],
        [750 + 108, R4[0]],
      ],
    },

    // Gateway 4: NÃO (Segue até conclusão)
    {
      id: 'e16',
      from: 's4_gw',
      to: 's4_mec_fim',
      variant: 'approve',
      label: 'NÃO',
      labelAt: [750, (R4[1] + 41 + R4[2] - 38) / 2],
      points: [
        [750, R4[1] + 41],
        [750, R4[2] - 38],
      ],
    },

    // Etapa 4 -> Etapa 5
    {
      id: 'e17',
      from: 's4_mec_fim',
      to: 's5_sys_pronto',
      points: [
        [750, R4[2] + 38],
        [750, gap45],
        [1050, gap45],
        [1050, R5[0] - 38],
      ],
    },
    // Sistema envia aviso WhatsApp ao Cliente
    {
      id: 'e18',
      from: 's5_sys_pronto',
      to: 's5_cli_retira',
      dashed: true,
      label: 'Aviso rápido WhatsApp (resumo + valor)',
      labelAt: [560, R5[0]],
      points: [
        [1050 - 108, R5[0]],
        [150, R5[0]],
        [150, R5[1] - 38],
      ],
    },
    // Sistema libera atendimento para entrega
    {
      id: 'e19',
      from: 's5_sys_pronto',
      to: 's5_atend_libera',
      points: [
        [1050, R5[0] + 38],
        [1050, (R5[0] + R5[1]) / 2],
        [450, (R5[0] + R5[1]) / 2],
        [450, R5[1] - 38],
      ],
    },
    // Cliente retira -> Atendimento confirma entrega
    {
      id: 'e20',
      from: 's5_cli_retira',
      to: 's5_atend_libera',
      dashed: true,
      label: 'Retira',
      labelAt: [300, R5[1]],
      points: [
        [150 + 108, R5[1]],
        [450 - 108, R5[1]],
      ],
    },

    // Etapa 5 -> Etapa 6
    {
      id: 'e21',
      from: 's5_atend_libera',
      to: 's6_atend_fin',
      points: [
        [450, R5[1] + 38],
        [450, R6[0] - 38],
      ],
    },
    {
      id: 'e22',
      from: 's6_atend_fin',
      to: 's6_sys_cons',
      points: [
        [450, R6[0] + 38],
        [450, (R6[0] + R6[1]) / 2],
        [1050, (R6[0] + R6[1]) / 2],
        [1050, R6[1] - 38],
      ],
    },
    {
      id: 'e23_retorno',
      from: 's6_sys_cons',
      to: 's6_cli_retorno',
      dashed: true,
      label: 'Informe da data de retorno (regras do perfil)',
      labelAt: [600, R6[1]],
      points: [
        [1050 - 108, R6[1]],
        [150 + 108, R6[1]],
      ],
    },
    {
      id: 'e23',
      from: 's6_sys_cons',
      to: 's6_end',
      variant: 'approve',
      points: [
        [1050, R6[1] + 38],
        [1050, R6[2] - 25],
      ],
    },
  ];

  return { stages, nodes, nodeMap, edges, totalHeight };
}

export const BpmnFlowView: React.FC<BpmnFlowViewProps> = ({ onBack, onOpenNewOrder }) => {
  const { stages, nodes, nodeMap, edges, totalHeight } = useMemo(() => buildLayout(), []);
  const [zoom, setZoom] = useState<number>(85);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('s1_start');
  const [hoveredNode, setHoveredNode] = useState<{
    node: BpmnNode;
    clientX: number;
    clientY: number;
  } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const headerSvgRef = useRef<SVGSVGElement>(null);
  const bodySvgRef = useRef<SVGSVGElement>(null);

  const selectedNode = nodeMap[selectedNodeId] || nodes[0];
  const selectedActor = ACTOR_MAP[selectedNode.actor];

  const handleFitToContainer = () => {
    const container = scrollContainerRef.current;
    if (!container) {
      setZoom(85);
      return;
    }
    const availableWidth = Math.max(480, container.clientWidth - 24);
    const fitPct = Math.min(110, Math.max(45, Math.floor((availableWidth / SVG_WIDTH) * 100)));
    setZoom(fitPct);
  };

  const handleJumpStage = (stageHeaderY: number) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const scale = zoom / 100;
    container.scrollTo({
      top: Math.max(0, stageHeaderY * scale - 8),
      behavior: 'smooth',
    });
  };

  const handleDownloadPng = () => {
    const bodySvg = bodySvgRef.current;
    if (!bodySvg) return;

    const exportTitleH = 128;
    const exportTotalH = exportTitleH + totalHeight;
    const ns = 'http://www.w3.org/2000/svg';
    const exportSvg = document.createElementNS(ns, 'svg');
    exportSvg.setAttribute('xmlns', ns);
    exportSvg.setAttribute('viewBox', `0 0 ${SVG_WIDTH} ${exportTotalH}`);
    exportSvg.setAttribute('width', String(SVG_WIDTH));
    exportSvg.setAttribute('height', String(exportTotalH));

    // Fundo branco limpo
    const bg = document.createElementNS(ns, 'rect');
    bg.setAttribute('x', '0');
    bg.setAttribute('y', '0');
    bg.setAttribute('width', String(SVG_WIDTH));
    bg.setAttribute('height', String(exportTotalH));
    bg.setAttribute('fill', '#ffffff');
    exportSvg.appendChild(bg);

    // Título no topo da exportação
    const t1 = document.createElementNS(ns, 'text');
    t1.setAttribute('x', String(SVG_WIDTH / 2));
    t1.setAttribute('y', '34');
    t1.setAttribute('text-anchor', 'middle');
    t1.setAttribute('font-size', '21');
    t1.setAttribute('font-weight', '800');
    t1.setAttribute('font-family', 'system-ui, -apple-system, Segoe UI, sans-serif');
    t1.setAttribute('fill', '#0f172a');
    t1.textContent = 'Fluxo BPMN Vertical · OficinaMestre Pro (Abertura ao Fechamento da O.S.)';
    exportSvg.appendChild(t1);

    const t2 = document.createElementNS(ns, 'text');
    t2.setAttribute('x', String(SVG_WIDTH / 2));
    t2.setAttribute('y', '56');
    t2.setAttribute('text-anchor', 'middle');
    t2.setAttribute('font-size', '12.5');
    t2.setAttribute('font-family', 'system-ui, -apple-system, Segoe UI, sans-serif');
    t2.setAttribute('fill', '#475569');
    t2.textContent = '4 Raias (Cliente · Atendimento · Mecânico · Sistema) · 6 Etapas Verticais · Gateways & Fluxos Condicionais';
    exportSvg.appendChild(t2);

    // Cabeçalho das raias
    if (headerSvgRef.current) {
      const gHeader = document.createElementNS(ns, 'g');
      gHeader.setAttribute('transform', 'translate(0, 72)');
      Array.from(headerSvgRef.current.childNodes).forEach((child) => {
        gHeader.appendChild(child.cloneNode(true));
      });
      exportSvg.appendChild(gHeader);
    }

    // Corpo do diagrama
    const gBody = document.createElementNS(ns, 'g');
    gBody.setAttribute('transform', `translate(0, ${exportTitleH})`);
    Array.from(bodySvg.childNodes).forEach((child) => {
      gBody.appendChild(child.cloneNode(true));
    });
    exportSvg.appendChild(gBody);

    const svgStr = new XMLSerializer().serializeToString(exportSvg);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = SVG_WIDTH * scale;
      canvas.height = exportTotalH * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((blob) => {
          if (blob) {
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = 'bpmn-vertical-oficinamestre.png';
            document.body.appendChild(link);
            link.click();
            link.remove();
          }
        });
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const scaledW = Math.round((SVG_WIDTH * zoom) / 100);
  const scaledHeaderH = Math.round((LANE_HEADER_H * zoom) / 100);
  const scaledBodyH = Math.round((totalHeight * zoom) / 100);

  const renderSideOrVerticalLabel = (n: BpmnNode, offsetFromCenter: number) => {
    const lines = wrapLines(n.label, n.labelPos === 'left' || n.labelPos === 'right' ? 15 : 24);
    const lineH = 14.5;
    const maxLen = Math.max(...lines.map((l) => estimateTextWidth(l, 11.5)));
    const boxW = Math.round(maxLen + 16);
    const boxH = Math.round(lines.length * lineH + 10);

    let bx = n.x - boxW / 2;
    let by = n.y + offsetFromCenter;

    if (n.labelPos === 'left') {
      bx = n.x - offsetFromCenter - boxW;
      by = n.y - boxH / 2;
    } else if (n.labelPos === 'right') {
      bx = n.x + offsetFromCenter;
      by = n.y - boxH / 2;
    } else if (n.labelPos === 'top') {
      bx = n.x - boxW / 2;
      by = n.y - offsetFromCenter - boxH;
    }

    return (
      <g>
        <rect
          x={bx}
          y={by}
          width={boxW}
          height={boxH}
          rx={6}
          fill="#ffffff"
          fillOpacity={0.96}
          stroke="#cbd5e1"
          strokeWidth={1}
        />
        {lines.map((line, idx) => (
          <text
            key={idx}
            x={bx + boxW / 2}
            y={by + 15 + idx * lineH}
            textAnchor="middle"
            fontSize={11.5}
            fontWeight={700}
            fill="#0f172a"
            fontFamily="system-ui, -apple-system, Segoe UI, sans-serif"
          >
            {line}
          </text>
        ))}
      </g>
    );
  };

  return (
    <div className="space-y-4">
      {/* Barra Superior de Navegação e Controles */}
      <div className="bg-white border border-[#dfe6ec] rounded-xl p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#cbd5e1] bg-[#f8fafc] hover:bg-[#f1f5f9] text-sm font-bold transition-colors whitespace-nowrap shrink-0"
              style={{ color: '#0f172a' }}
            >
              <ArrowLeft className="w-4 h-4" />
              Voltar à Tela Principal
            </button>
            <span className="text-xs font-medium text-[#687d91]">
              BPMN 2.0 Vertical · 4 Raias e Conectores Ortogonais
            </span>
          </div>
          <h1
            className="text-xl sm:text-2xl font-extrabold tracking-tight pt-1"
            style={{ color: '#17191d' }}
          >
            Fluxo BPMN Vertical — Abertura ao Fechamento da O.S.
          </h1>
          <p className="text-sm text-[#687d91]">
            Passe o mouse ou toque em qualquer elemento do diagrama para explicar regras, status e gatilhos ao cliente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 bg-[#f8fafc] border border-[#dfe6ec] rounded-lg">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(45, z - 10))}
              className="p-1.5 rounded-md hover:bg-white transition-colors"
              style={{ color: '#334155' }}
              title="Diminuir zoom"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span
              className="px-2 text-xs font-mono font-bold tabular-nums min-w-[46px] text-center"
              style={{ color: '#0f172a' }}
            >
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(130, z + 10))}
              className="p-1.5 rounded-md hover:bg-white transition-colors"
              style={{ color: '#334155' }}
              title="Aumentar zoom"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleFitToContainer}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold hover:bg-white transition-colors whitespace-nowrap"
              style={{ color: '#0f172a' }}
              title="Ajustar largura à tela"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Ajustar
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#cbd5e1] bg-white hover:bg-[#f8fafc] text-xs font-bold transition-colors whitespace-nowrap shrink-0"
            style={{ color: '#0f172a' }}
          >
            <Download className="w-3.5 h-3.5" />
            Baixar PNG
          </button>

          {onOpenNewOrder && (
            <button
              type="button"
              onClick={onOpenNewOrder}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              style={{ backgroundColor: '#f45b0b', color: '#ffffff' }}
            >
              Testar na Prática (Nova O.S.)
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Legenda BPMN Padrão + Atalhos de Etapa */}
      <div className="bg-white border border-[#dfe6ec] rounded-xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs" style={{ color: '#334155' }}>
          <span className="inline-flex items-center gap-2 font-semibold">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <circle cx="9" cy="9" r="7" fill="#ffffff" stroke="#16a34a" strokeWidth="2" />
            </svg>
            Evento de Início (○)
          </span>
          <span className="inline-flex items-center gap-2 font-semibold">
            <svg width="20" height="18" viewBox="0 0 20 18" aria-hidden="true">
              <rect x="1" y="2" width="18" height="14" rx="4" fill="#fff7ed" stroke="#f45b0b" strokeWidth="2" />
            </svg>
            Tarefa / Ação
          </span>
          <span className="inline-flex items-center gap-2 font-semibold">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <rect
                x="4"
                y="4"
                width="10"
                height="10"
                fill="#fef3c7"
                stroke="#d97706"
                strokeWidth="2"
                transform="rotate(45 9 9)"
              />
            </svg>
            Gateway Exclusivo (◇)
          </span>
          <span className="inline-flex items-center gap-2 font-semibold">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <circle cx="9" cy="9" r="7" fill="#ffffff" stroke="#0f172a" strokeWidth="3.2" />
            </svg>
            Evento de Fim (◉)
          </span>
          <span className="inline-flex items-center gap-2 font-semibold">
            <svg width="24" height="10" viewBox="0 0 24 10" aria-hidden="true">
              <line x1="0" y1="5" x2="22" y2="5" stroke="#475569" strokeWidth="2" strokeDasharray="4 3" />
            </svg>
            Mensagem / Retorno
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {stages.map((st) => (
            <button
              key={st.number}
              type="button"
              onClick={() => handleJumpStage(st.headerY)}
              className="px-2.5 py-1 rounded-md border border-[#e2e8f0] bg-[#f8fafc] hover:bg-[#fff5ef] hover:border-[#f45b0b] text-[11px] font-bold transition-colors whitespace-nowrap"
              style={{ color: '#1e293b' }}
            >
              Etapa {st.number}
            </button>
          ))}
        </div>
      </div>

      {/* Painel Detalhado do Elemento Selecionado (ideal para celular/tablet ou explicação ao vivo) */}
      <div
        className="bg-white border border-[#dfe6ec] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
            style={{ backgroundColor: selectedActor.badgeBg, color: selectedActor.stroke }}
          >
            <Info className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-extrabold" style={{ color: selectedActor.stroke }}>
                Raia: {selectedActor.label}
              </span>
              <span aria-hidden="true" style={{ color: '#94a3b8' }}>
                ·
              </span>
              <span className="font-bold" style={{ color: '#0f172a' }}>
                {selectedNode.statusTag}
              </span>
              <span aria-hidden="true" style={{ color: '#94a3b8' }}>
                ·
              </span>
              <span className="font-mono tabular-nums" style={{ color: '#64748b' }}>
                Etapa {selectedNode.stage} de 6
              </span>
            </div>
            <p className="text-sm font-bold mt-0.5" style={{ color: '#17191d' }}>
              {selectedNode.label}
            </p>
            <p className="text-xs mt-0.5 leading-relaxed" style={{ color: '#475569' }}>
              {selectedNode.tip}
            </p>
          </div>
        </div>
      </div>

      {/* Canvas BPMN Vertical com Raias Contínuas e Conectores Ortogonais */}
      <div className="bg-white border border-[#dfe6ec] rounded-xl overflow-hidden">
        <div
          ref={scrollContainerRef}
          className="overflow-auto bg-[#f8fafc]"
          style={{ maxHeight: '72vh' }}
        >
          <div className="inline-block min-w-full" style={{ width: scaledW }}>
            {/* Cabeçalho Sticky das 4 Raias */}
            <div
              className="sticky top-0 z-20 bg-[#ffffff] border-b border-[#cbd5e1]"
              style={{ boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)' }}
            >
              <svg
                ref={headerSvgRef}
                xmlns="http://www.w3.org/2000/svg"
                viewBox={`0 0 ${SVG_WIDTH} ${LANE_HEADER_H}`}
                width={scaledW}
                height={scaledHeaderH}
                className="block"
              >
                <rect x={0} y={0} width={SVG_WIDTH} height={LANE_HEADER_H} fill="#ffffff" />
                {ACTORS.map((actor, idx) => (
                  <g key={actor.id}>
                    <rect
                      x={actor.colLeft}
                      y={0}
                      width={COL_WIDTH}
                      height={LANE_HEADER_H}
                      fill={actor.band}
                    />
                    {idx > 0 && (
                      <line
                        x1={actor.colLeft}
                        y1={0}
                        x2={actor.colLeft}
                        y2={LANE_HEADER_H}
                        stroke="#cbd5e1"
                        strokeWidth={1}
                      />
                    )}
                    <rect
                      x={actor.x - 130}
                      y={10}
                      width={260}
                      height={34}
                      rx={8}
                      fill={actor.stroke}
                    />
                    <text
                      x={actor.x}
                      y={32}
                      textAnchor="middle"
                      fontSize={13}
                      fontWeight={800}
                      fill="#ffffff"
                      fontFamily="system-ui, -apple-system, Segoe UI, sans-serif"
                    >
                      {actor.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            {/* Corpo Principal do Diagrama BPMN SVG */}
            <svg
              ref={bodySvgRef}
              xmlns="http://www.w3.org/2000/svg"
              viewBox={`0 0 ${SVG_WIDTH} ${totalHeight}`}
              width={scaledW}
              height={scaledBodyH}
              className="block select-none"
            >
              <defs>
                <marker
                  id="bpmn-arrow-default"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M0,0 L10,5 L0,10 z" fill="#334155" />
                </marker>
                <marker
                  id="bpmn-arrow-approve"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M0,0 L10,5 L0,10 z" fill="#15803d" />
                </marker>
                <marker
                  id="bpmn-arrow-reject"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M0,0 L10,5 L0,10 z" fill="#b91c1c" />
                </marker>
                <marker
                  id="bpmn-arrow-loop"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M0,0 L10,5 L0,10 z" fill="#b45309" />
                </marker>
              </defs>

              {/* Fundo branco geral */}
              <rect x={0} y={0} width={SVG_WIDTH} height={totalHeight} fill="#ffffff" />

              {/* Raias verticais contínuas (Swimlanes) */}
              {ACTORS.map((actor, idx) => (
                <g key={actor.id}>
                  <rect
                    x={actor.colLeft}
                    y={0}
                    width={COL_WIDTH}
                    height={totalHeight - BOTTOM_PAD + 14}
                    fill={actor.band}
                  />
                  {idx > 0 && (
                    <line
                      x1={actor.colLeft}
                      y1={0}
                      x2={actor.colLeft}
                      y2={totalHeight - BOTTOM_PAD + 14}
                      stroke="#cbd5e1"
                      strokeWidth={1.2}
                    />
                  )}
                </g>
              ))}

              {/* Faixas de Divisão de Etapas (Etapas 1 a 6) */}
              {stages.map((st) => (
                <g key={st.number}>
                  <rect
                    x={0}
                    y={st.headerY}
                    width={SVG_WIDTH}
                    height={STAGE_HEADER_H}
                    fill="#eef2f6"
                    stroke="#cbd5e1"
                    strokeWidth={1}
                  />
                  <rect
                    x={16}
                    y={st.headerY + 8}
                    width={26}
                    height={26}
                    rx={6}
                    fill="#0f172a"
                  />
                  <text
                    x={29}
                    y={st.headerY + 26}
                    textAnchor="middle"
                    fontSize={12.5}
                    fontWeight={800}
                    fill="#ffffff"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {st.number}
                  </text>
                  <text
                    x={52}
                    y={st.headerY + 26}
                    fontSize={14}
                    fontWeight={800}
                    fill="#0f172a"
                    fontFamily="system-ui, -apple-system, Segoe UI, sans-serif"
                  >
                    {st.title.replace(/^\d+\.\s*/, '')}
                  </text>
                  <text
                    x={SVG_WIDTH - 18}
                    y={st.headerY + 25}
                    textAnchor="end"
                    fontSize={12}
                    fontWeight={700}
                    fill="#475569"
                    fontFamily="system-ui, -apple-system, Segoe UI, sans-serif"
                  >
                    {st.statusSub}
                  </text>
                </g>
              ))}

              {/* Conectores Ortogonais BPMN (Setas de Sequência & Fluxos de Mensagem) */}
              {edges.map((edge) => {
                const d = edge.points
                  .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt[0]},${pt[1]}`)
                  .join(' ');
                const strokeColor =
                  edge.variant === 'approve'
                    ? '#15803d'
                    : edge.variant === 'reject'
                    ? '#b91c1c'
                    : edge.variant === 'loop'
                    ? '#b45309'
                    : '#334155';
                const markerId =
                  edge.variant === 'approve'
                    ? 'bpmn-arrow-approve'
                    : edge.variant === 'reject'
                    ? 'bpmn-arrow-reject'
                    : edge.variant === 'loop'
                    ? 'bpmn-arrow-loop'
                    : 'bpmn-arrow-default';

                const labelW = edge.label ? Math.round(estimateTextWidth(edge.label, 11) + 14) : 0;

                return (
                  <g key={edge.id}>
                    <path
                      d={d}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={2}
                      strokeDasharray={edge.dashed ? '6 5' : undefined}
                      strokeLinejoin="round"
                      markerEnd={`url(#${markerId})`}
                    />
                    {edge.label && edge.labelAt && (
                      <g>
                        <rect
                          x={edge.labelAt[0] - labelW / 2}
                          y={edge.labelAt[1] - 10}
                          width={labelW}
                          height={20}
                          rx={4}
                          fill="#ffffff"
                          stroke={
                            edge.variant === 'approve'
                              ? '#86efac'
                              : edge.variant === 'reject'
                              ? '#fca5a5'
                              : edge.variant === 'loop'
                              ? '#fcd34d'
                              : '#cbd5e1'
                          }
                          strokeWidth={1}
                        />
                        <text
                          x={edge.labelAt[0]}
                          y={edge.labelAt[1] + 4}
                          textAnchor="middle"
                          fontSize={11}
                          fontWeight={700}
                          fill={strokeColor}
                          fontFamily="system-ui, -apple-system, Segoe UI, sans-serif"
                        >
                          {edge.label}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Elementos / Nós BPMN (Desenhados acima dos conectores) */}
              {nodes.map((n) => {
                const actor = ACTOR_MAP[n.actor];
                const isSelected = selectedNodeId === n.id;

                const commonHandlers = {
                  onClick: () => setSelectedNodeId(n.id),
                  onMouseEnter: (e: React.MouseEvent<SVGGElement>) =>
                    setHoveredNode({ node: n, clientX: e.clientX, clientY: e.clientY }),
                  onMouseMove: (e: React.MouseEvent<SVGGElement>) =>
                    setHoveredNode({ node: n, clientX: e.clientX, clientY: e.clientY }),
                  onMouseLeave: () => setHoveredNode(null),
                  style: { cursor: 'pointer' as const },
                };

                if (n.type === 'start') {
                  return (
                    <g key={n.id} {...commonHandlers}>
                      <circle
                        cx={n.x}
                        cy={n.y}
                        r={25}
                        fill="#ffffff"
                        stroke={isSelected ? '#0f172a' : '#16a34a'}
                        strokeWidth={isSelected ? 3.5 : 2.5}
                      />
                      <polygon
                        points={`${n.x - 5},${n.y - 8} ${n.x - 5},${n.y + 8} ${n.x + 8},${n.y}`}
                        fill="#16a34a"
                      />
                      {renderSideOrVerticalLabel(n, 31)}
                    </g>
                  );
                }

                if (n.type === 'endCancel' || n.type === 'endSuccess') {
                  const endColor = n.type === 'endCancel' ? '#b91c1c' : '#15803d';
                  return (
                    <g key={n.id} {...commonHandlers}>
                      <circle
                        cx={n.x}
                        cy={n.y}
                        r={25}
                        fill="#ffffff"
                        stroke={isSelected ? '#0f172a' : endColor}
                        strokeWidth={isSelected ? 5 : 4.2}
                      />
                      <circle cx={n.x} cy={n.y} r={11} fill={endColor} />
                      {renderSideOrVerticalLabel(n, 36)}
                    </g>
                  );
                }

                if (n.type === 'gateway') {
                  const s = 58;
                  return (
                    <g key={n.id} {...commonHandlers}>
                      <rect
                        x={n.x - s / 2}
                        y={n.y - s / 2}
                        width={s}
                        height={s}
                        fill="#fef3c7"
                        stroke={isSelected ? '#0f172a' : '#d97706'}
                        strokeWidth={isSelected ? 3.2 : 2.4}
                        transform={`rotate(45 ${n.x} ${n.y})`}
                      />
                      <text
                        x={n.x}
                        y={n.y + 7}
                        textAnchor="middle"
                        fontSize={21}
                        fontWeight={800}
                        fill="#b45309"
                        fontFamily="system-ui, -apple-system, Segoe UI, sans-serif"
                      >
                        ×
                      </text>
                      {renderSideOrVerticalLabel(n, 48)}
                    </g>
                  );
                }

                // Task / Quick Action / System Task
                const w = 216;
                const h = 76;
                const lines = wrapLines(n.label, 28).slice(0, 3);
                const lineH = 14.5;
                const bodyStartY = n.y + 4 - ((lines.length - 1) * lineH) / 2;

                const boxStroke = isSelected
                  ? '#0f172a'
                  : n.type === 'quick'
                  ? '#f45b0b'
                  : actor.stroke;

                return (
                  <g key={n.id} {...commonHandlers}>
                    <rect
                      x={n.x - w / 2}
                      y={n.y - h / 2}
                      width={w}
                      height={h}
                      rx={10}
                      ry={10}
                      fill={actor.fill}
                      stroke={boxStroke}
                      strokeWidth={isSelected ? 3 : 2}
                    />
                    {n.badge && (
                      <text
                        x={n.x}
                        y={n.y - h / 2 + 15}
                        textAnchor="middle"
                        fontSize={9}
                        fontWeight={800}
                        letterSpacing={0.4}
                        fill={actor.stroke}
                        fontFamily="system-ui, -apple-system, Segoe UI, sans-serif"
                      >
                        {n.badge}
                      </text>
                    )}
                    {lines.map((line, idx) => (
                      <text
                        key={idx}
                        x={n.x}
                        y={bodyStartY + 5 + idx * lineH}
                        textAnchor="middle"
                        fontSize={11.5}
                        fontWeight={700}
                        fill="#0f172a"
                        fontFamily="system-ui, -apple-system, Segoe UI, sans-serif"
                      >
                        {line}
                      </text>
                    ))}
                    {/* Marcador BPMN discreto no canto superior direito da tarefa */}
                    {n.type === 'quick' && (
                      <text
                        x={n.x + w / 2 - 12}
                        y={n.y - h / 2 + 16}
                        textAnchor="middle"
                        fontSize={11}
                        fontWeight={800}
                        fill="#f45b0b"
                      >
                        ⚡
                      </text>
                    )}
                    {n.type === 'system' && (
                      <circle
                        cx={n.x + w / 2 - 12}
                        cy={n.y - h / 2 + 12}
                        r={4}
                        fill="none"
                        stroke="#16a34a"
                        strokeWidth={1.8}
                      />
                    )}
                  </g>
                );
              })}

              {/* Rodapé do diagrama SVG */}
              <text
                x={SVG_WIDTH / 2}
                y={totalHeight - 14}
                textAnchor="middle"
                fontSize={11.5}
                fill="#64748b"
                fontFamily="system-ui, -apple-system, Segoe UI, sans-serif"
              >
                OficinaMestre Pro · Fluxo BPMN Vertical Padrão · Garantia Legal de 90 dias (CDC Art. 26)
              </text>
            </svg>
          </div>
        </div>
      </div>

      {/* Tooltip Flutuante no Mouseover */}
      {hoveredNode && (
        <div
          className="fixed z-50 max-w-xs rounded-xl p-3 shadow-xl pointer-events-none border"
          style={{
            backgroundColor: '#0f172a',
            borderColor: '#334155',
            color: '#f8fafc',
            left: Math.min(window.innerWidth - 330, hoveredNode.clientX + 16),
            top: Math.min(window.innerHeight - 160, hoveredNode.clientY + 16),
          }}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: '#93c5fd' }}>
            {ACTOR_MAP[hoveredNode.node.actor].label} · {hoveredNode.node.statusTag}
          </div>
          <div className="text-xs font-extrabold mt-1" style={{ color: '#ffffff' }}>
            {hoveredNode.node.label}
          </div>
          <div className="text-xs mt-1 leading-relaxed" style={{ color: '#cbd5e1' }}>
            {hoveredNode.node.tip}
          </div>
        </div>
      )}

      {/* Rodapé com Retorno Rápido à Tela Principal */}
      <div className="bg-white border border-[#dfe6ec] rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-xs text-[#687d91]">
          Raias contínuas e conectores BPMN 2.0 alinhados aos 6 status reais da Ordem de Serviço no OficinaMestre Pro.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0"
          style={{ backgroundColor: '#17191d', color: '#ffffff' }}
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar à Tela Principal do App
        </button>
      </div>
    </div>
  );
};
