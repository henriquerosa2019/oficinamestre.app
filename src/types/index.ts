export type OrderStatus =
  | 'orcamento'
  | 'aguardando_aprovacao'
  | 'aprovado'
  | 'em_andamento'
  | 'pronto'
  | 'finalizado'
  | 'cancelado';

export interface Client {
  id: string;
  name: string;
  phone: string;
  document: string; // CPF ou CNPJ
  email?: string;
  address?: string;
  notes?: string;
  createdAt: string;
}

export type VehicleUsageProfile = 'normal' | 'app_severo' | 'frota' | 'severo_curto' | 'moderado';

export interface Vehicle {
  id: string;
  clientId: string;
  plate: string;
  brand: string;
  model: string;
  year: number;
  engine?: string;
  color?: string;
  mileage: number;
  fuelType?: 'flex' | 'gasolina' | 'etanol' | 'diesel' | 'eletrico' | 'hibrido';
  usageProfile?: VehicleUsageProfile; // Perfil de rodagem (App, Normal, Moderado)
  averageMonthlyKm?: number; // Média estimada de km rodados por mês
}

export type PreventiveServiceType =
  | 'troca_oleo'
  | 'correia_dentada'
  | 'freios'
  | 'alinhamento'
  | 'revisao_geral'
  | 'outro';

export interface MaintenanceRecord {
  id: string;
  serviceOrderId?: string;
  vehicleId: string;
  clientId: string;
  serviceType: PreventiveServiceType;
  serviceName: string;
  completedDate: string; // YYYY-MM-DD
  mileageAtService: number; // KM no momento da troca
  usageProfile: VehicleUsageProfile;
  
  // Metas de retorno calculadas
  estimatedReturnDate: string; // YYYY-MM-DD
  estimatedReturnMileage: number;
  intervalMonths: number;
  intervalKm: number;

  reminderSent7Days?: boolean;
  reminderSent1Day?: boolean;
  contactStatus?: 'pendente' | 'avisado' | 'agendado';
  contactedAt?: string;
  notes?: string;
}

export interface MaintenanceAlert {
  record: MaintenanceRecord;
  vehicle: Vehicle;
  client: Client;
  daysRemaining: number; // Negativo se já venceu, 0 a 1 se vence amanhã, 2 a 7 se vence na semana
  status: 'vencido' | 'urgente_1dia' | 'alerta_7dias' | 'em_dia';
}

export interface GroupedVehicleAlert {
  vehicle: Vehicle;
  client: Client;
  alerts: MaintenanceAlert[];
  records: MaintenanceRecord[];
  worstStatus: 'urgente_1dia' | 'alerta_7dias' | 'vencido' | 'em_dia';
  minDaysRemaining: number;
  isContacted: boolean;
  contactedAt?: string;
}


export interface Mechanic {
  id: string;
  name: string;
  phone: string;
  commissionRate: number; // Porcentagem padrão ex: 15%
  active: boolean;
}

export type SupplierPaymentTerm = 'a_vista' | '30d' | '30_60d' | '30_60_90d';

export interface Part {
  id: string;
  sku: string;
  code: string; // Código de fabricante / OEM
  description: string;
  brand: string;
  category: string;
  costPrice: number;
  sellPrice: number;
  currentStock: number;
  minStock: number;
  unit: string; // UN, L, Jogo, etc.
  location?: string; // Prateleira/Gaveta
  supplierName?: string; // Nome do fornecedor (ex: "DPaschoal Distribuidora")
  supplierPhone?: string; // Telefone do fornecedor
  supplierAddress?: string; // Endereço do fornecedor
  supplierPaymentTerms?: SupplierPaymentTerm; // Forma de pagamento: A vista, 30 d, 30/60d, 30/60/90d
  lastInvoiceNumber?: string; // Ex: "NF-e 45892"
  purchaseId?: string; // ID da compra vinculada
}

export interface ServiceItem {
  id: string;
  name: string;
  standardPrice: number;
  category: string;
}

export interface OrderPartItem {
  id: string;
  partId?: string;
  code: string;
  description: string;
  quantity: number;
  unitCost: number;
  unitPrice: number;
  total: number;
  status?: 'separada' | 'aguardando' | 'aplicada';
}

export interface OrderServiceItem {
  id: string;
  serviceId?: string;
  description: string;
  mechanicId: string;
  price: number;
  commissionRate: number;
  commissionValue: number;
  completed?: boolean;
  completedAt?: string; // Horário de conclusão (ex: '14:32')
  completedBy?: string; // Nome do mecânico que executou a tarefa
}

export interface DamagePoint {
  id: string;
  x: number; // Porcentagem 0-100 na silhueta do carro
  y: number; // Porcentagem 0-100
  type: 'risco' | 'amassado' | 'quebrado' | 'trincado' | 'outro';
  partName: string;
  notes?: string;
}

export interface VehicleChecklist {
  fuelLevel: number; // 0 a 100 (%)
  mileage: number;
  hasSpareWheel: boolean;
  hasJack: boolean;
  hasLugWrench: boolean;
  hasTriangle: boolean;
  hasManual: boolean;
  hasKeyChain: boolean;
  lightsWorking: boolean;
  hornWorking: boolean;
  wipersWorking: boolean;
  damagePoints: DamagePoint[];
  additionalNotes?: string;
}

export type PaymentMethod = 'dinheiro' | 'pix' | 'cartao_credito' | 'cartao_debito' | 'a_prazo' | 'boleto';

export type PartsSupplyMode = 'oficina' | 'cliente_todas' | 'cliente_parcial';

export interface ExitInspection {
  testDriveDone?: boolean;
  noLeaksOrTools?: boolean;
  cabinClean?: boolean;
  fluidsChecked?: boolean;
  notesForReception?: string;
  releasedAt?: string; // Carimbo de liberação (ISO string)
  deliveryWhatsappSentAt?: string; // Horário de disparo do WhatsApp (ex: '30/11 às 13:05')
}

export interface ServiceOrder {
  id: string;
  orderNumber: string;
  vehicleId: string;
  clientId: string;
  mechanicId: string;
  status: OrderStatus;
  complaintDescription: string; // Sintoma / O que o cliente relatou
  technicalDiagnostic?: string; // Parecer do mecânico
  mechanicNotes?: string; // Observação / Achados operacionais do mecânico
  exitInspection?: ExitInspection; // Checklist rápido de saída e conferência
  deliveryWhatsappSentAt?: string; // Registro de envio do comprovante no WhatsApp para evitar duplicidade
  releasedAt?: string; // Data/hora da efetiva liberação/entrega do veículo
  checklist: VehicleChecklist;
  parts: OrderPartItem[];
  services: OrderServiceItem[];
  partsSupplyMode?: PartsSupplyMode; // 'oficina' | 'cliente_todas' | 'cliente_parcial'
  clientProvidedPartsNotes?: string; // Anotações sobre as peças trazidas pelo cliente
  
  // Financeiro da OS
  partsTotal: number;
  servicesTotal: number;
  grossTotal: number;
  discount: number;
  netTotal: number;
  
  // Custos e Rentabilidade da OS (DRE da OS)
  partsCostTotal: number;
  mechanicsCommissionTotal: number;
  netProfit: number; // Lucro bruto real = netTotal - partsCostTotal - mechanicsCommissionTotal
  profitMarginPercent: number; // (netProfit / netTotal) * 100

  // Pagamento
  paymentMethod?: PaymentMethod;
  installments?: number;
  isPaid: boolean;
  paidAt?: string;

  // Datas e Garantia
  entryDate?: string; // Data de Entrada do veículo no pátio da oficina (YYYY-MM-DD ou ISO)
  serviceDate?: string; // Data da realização/aprovação do serviço (definida com a aprovação da O.S.)
  warrantyDays?: number; // Prazo de garantia em dias (padrão: 90 dias - Art. 26 CDC)
  warrantyExpiresAt?: string; // Data exata em que vence a garantia (YYYY-MM-DD ou ISO)
  proposalValidity?: string; // Validade da proposta de orçamento (ex: 7 dias)
  notes?: string; // Observações para o cliente

  createdAt: string;
  updatedAt: string;
  estimatedDelivery?: string;
  finishedAt?: string;
}

export interface FinancialTransaction {
  id: string;
  type: 'receita' | 'despesa';
  category: string;
  description: string;
  amount: number;
  dueDate: string;
  paymentDate?: string;
  status: 'pendente' | 'pago' | 'atrasado';
  serviceOrderId?: string;
  supplierPurchaseId?: string;
  installmentInfo?: string; // ex: "Parcela 1/3"
  mechanicId?: string; // Vincula pagamento de comissão ao mecânico
  paymentMethod?: string; // 'pix' | 'cartao' | 'dinheiro' | etc.
  createdAt: string;
}

export interface PurchaseInstallment {
  id: string;
  installmentNumber: number; // 1, 2, 3...
  totalInstallments: number; // 3
  amount: number;
  dueDate: string; // YYYY-MM-DD
  status: 'pendente' | 'pago' | 'atrasado';
  paidAt?: string;
  transactionId?: string; // id correspondente em FinancialTransaction
}

export interface SupplierPurchase {
  id: string;
  nfeNumber: string; // Ex: 45892 ou PED-102
  supplierName: string; // Ex: DPaschoal Distribuidora de Autopeças
  supplierCnpj?: string;
  issueDate: string; // YYYY-MM-DD
  totalValue: number; // R$ 689,00
  itemsCount: number; // Ex: 3 produtos
  
  // Condição e Parcelamento
  paymentMethod?: 'boleto' | 'pix' | 'cartao' | 'a_prazo';
  installments: PurchaseInstallment[];
  
  // Resumos inteligentes calculados
  paidInstallmentsCount: number; // Ex: 1
  totalInstallmentsCount: number; // Ex: 3
  paidAmount: number; // Ex: R$ 229,67
  remainingAmount: number; // Ex: R$ 459,33
  firstDueDate: string; // Vencimento 1ª parcela
  lastDueDate: string; // Vencimento última parcela
  status: 'quitado' | 'pago' | 'parcial' | 'pendente' | 'atrasado'; // Status geral da compra
  
  // Lista de códigos de peças adquiridas para vincular ao estoque
  partCodes?: string[];
  notes?: string;
  createdAt: string;
}

export interface ParsedXMLItem {
  code: string;
  description: string;
  ncm?: string;
  quantity: number;
  unitCost: number;
  suggestedSellPrice: number;
  totalCost: number;
}

export interface ParsedXMLInvoice {
  nfeNumber: string;
  supplierName: string;
  supplierCnpj: string;
  issueDate: string;
  items: ParsedXMLItem[];
  itemsCount?: number;
  totalValue: number;
  // Parcelamento detectado no XML ou configurado
  installmentsCount?: number;
  firstDueDate?: string;
}

export interface WorkshopAddress {
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  zipCode: string;
  formatted?: string;
}

export interface WorkshopBanking {
  bankName: string; // Itaú, Nubank, etc.
  agency: string;
  accountNumber: string;
  pixKey: string;
  pixKeyType: 'cnpj' | 'telefone' | 'email' | 'aleatoria';
  pixBeneficiaryName: string;
  pixCity: string;
}

export interface WorkshopProfile {
  id: string;
  tradeName: string; // Nome Fantasia: "Rico Auto Mecânica"
  corporateName: string; // Razão Social / Titular: "Henrique César Madureira Arantes"
  cnpj: string; // "49.430.991/0001-31"
  stateRegistration?: string;
  phone: string;
  email: string;
  address: WorkshopAddress;
  banking: WorkshopBanking;
  technicalResponsible: string;
  specialties?: string;
  updatedAt: string;
}

