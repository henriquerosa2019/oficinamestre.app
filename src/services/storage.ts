import {
  Client,
  Vehicle,
  Mechanic,
  Part,
  ServiceItem,
  ServiceOrder,
  FinancialTransaction,
  MaintenanceRecord,
  SupplierPurchase,
  WorkshopProfile,
} from '../types';

const STORAGE_KEYS = {
  CLIENTS: 'og_clients_v1',
  VEHICLES: 'og_vehicles_v1',
  MECHANICS: 'og_mechanics_v1',
  PARTS: 'og_parts_v1',
  SERVICES: 'og_services_v1',
  ORDERS: 'og_orders_v1',
  TRANSACTIONS: 'og_transactions_v1',
  MAINTENANCE: 'og_maintenance_v1',
  PURCHASES: 'og_purchases_v1',
  WORKSHOP_PROFILE: 'og_workshop_profile_v1',
  CLEAN_RESET_FLAG: 'og_clean_test_env_v1',
  SYNCED_ORDER_IDS: 'og_synced_order_ids_v1',
  PENDING_ORDER_IDS: 'og_pending_order_ids_v1',
  DELETED_ORDER_IDS: 'og_deleted_order_ids_v1',
};

// Dados iniciais zerados para testes reais — mantendo apenas o responsável técnico da oficina (Rico)
const INITIAL_MECHANICS: Mechanic[] = [
  { id: 'mec-1', name: 'Rico (Responsável Técnico)', phone: '(21) 96463-2820', commissionRate: 20, active: true },
];

const INITIAL_CLIENTS: Client[] = [];

const INITIAL_VEHICLES: Vehicle[] = [];

const INITIAL_SERVICES: ServiceItem[] = [];

const INITIAL_PURCHASES: SupplierPurchase[] = [];

const INITIAL_PARTS: Part[] = [];

const INITIAL_ORDERS: ServiceOrder[] = [];

const INITIAL_TRANSACTIONS: FinancialTransaction[] = [];

const INITIAL_MAINTENANCE_RECORDS: MaintenanceRecord[] = [];

// Dados Oficiais do Perfil da Oficina
export const INITIAL_WORKSHOP_PROFILE: WorkshopProfile = {
  id: 'workshop-1',
  corporateName: 'Henrique César Madureira Arantes',
  tradeName: 'Rico Auto Mecânica',
  cnpj: '49.430.991/0001-31',
  stateRegistration: 'Isento',
  phone: '(21) 96463-2820',
  email: 'contato@oficinamestre.com.br',
  address: {
    street: 'Rua Barão do Bom Retiro',
    number: '1406',
    complement: 'Loja e Galpão',
    neighborhood: 'Engenho Novo',
    city: 'Rio de Janeiro',
    state: 'RJ',
    zipCode: '20715-005',
    formatted: 'Rua Barão do Bom Retiro, 1406 - Engenho Novo, Rio de Janeiro - RJ',
  },
  banking: {
    bankName: 'Itaú',
    agency: '0001',
    accountNumber: '12345-6',
    pixKey: '49.430.991/0001-31',
    pixKeyType: 'cnpj',
    pixBeneficiaryName: 'Henrique César Madureira Arantes',
    pixCity: 'RIO DE JANEIRO',
  },
  technicalResponsible: 'Henrique César / Rico',
  specialties: 'Manutenção Preventiva, Freios, Suspensão & Injeção Eletrônica',
  updatedAt: '2026-11-30T12:00:00Z',
};

// Cache em memória (usado exclusivamente quando conectado ao Supabase, sem persistir no navegador)
let cloudOnlyMode = false;
const memoryCache: Record<string, unknown> = {};

// Helper seguro de Storage (em memória no modo nuvem, localStorage apenas se sem banco)
function getFromStorage<T>(key: string, fallback: T): T {
  if (cloudOnlyMode) {
    return key in memoryCache ? (memoryCache[key] as T) : fallback;
  }
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (e) {
    console.error(`Erro ao carregar dados de ${key}:`, e);
    return fallback;
  }
}

function setToStorage<T>(key: string, value: T): void {
  memoryCache[key] = value;
  if (cloudOnlyMode) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignora
    }
    return;
  }
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(`Erro ao salvar dados em ${key}:`, e);
  }
}

export function normalizeStoredOrder(order: any): ServiceOrder {
  if (!order || typeof order !== 'object') {
    return {
      id: 'ord-' + Date.now(),
      orderNumber: 'OS-0000',
      clientId: '',
      vehicleId: '',
      mechanicId: '',
      status: 'orcamento',
      complaintDescription: '',
      checklist: {
        mileage: 0,
        fuelLevel: 50,
        hasSpareWheel: true,
        hasJack: true,
        hasLugWrench: true,
        hasTriangle: true,
        hasManual: true,
        hasKeyChain: true,
        lightsWorking: true,
        hornWorking: true,
        wipersWorking: true,
        damagePoints: [],
      },
      parts: [],
      services: [],
      partsTotal: 0,
      servicesTotal: 0,
      grossTotal: 0,
      discount: 0,
      netTotal: 0,
      partsCostTotal: 0,
      mechanicsCommissionTotal: 0,
      netProfit: 0,
      profitMarginPercent: 0,
      isPaid: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  const rawParts = Array.isArray(order.parts)
    ? order.parts
    : typeof order.parts === 'string'
    ? (() => {
        try {
          const parsed = JSON.parse(order.parts);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      })()
    : [];

  const rawServices = Array.isArray(order.services)
    ? order.services
    : typeof order.services === 'string'
    ? (() => {
        try {
          const parsed = JSON.parse(order.services);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      })()
    : [];

  const parts = rawParts.map((p: any) => {
    const qty = Math.max(1, Number(p.quantity || p.qty || 1));
    const unitPrice = Number(p.unitPrice ?? p.unit_price ?? p.price ?? 0);
    const unitCost = Number(p.unitCost ?? p.unit_cost ?? p.costPrice ?? p.cost_price ?? 0);
    const total = Number(p.total ?? p.total_price ?? (unitPrice * qty));
    return {
      id: String(p.id || `poi-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`),
      partId: p.partId || p.part_id ? String(p.partId || p.part_id) : undefined,
      code: String(p.code || p.sku || 'AVULSO'),
      description: String(p.description || p.name || 'Peça'),
      quantity: qty,
      unitCost,
      unitPrice,
      total,
      status: p.status || 'aguardando',
    };
  });

  const services = rawServices.map((s: any) => {
    const price = Number(s.price ?? s.standardPrice ?? s.standard_price ?? 0);
    const commissionRate = Number(s.commissionRate ?? s.commission_rate ?? 15);
    const commissionValue = Number(s.commissionValue ?? s.commission_value ?? ((price * commissionRate) / 100));
    return {
      id: String(s.id || `os-svc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`),
      serviceId: s.serviceId || s.service_id ? String(s.serviceId || s.service_id) : undefined,
      description: String(s.description || s.name || 'Serviço'),
      mechanicId: String(s.mechanicId || s.mechanic_id || ''),
      price,
      commissionRate,
      commissionValue,
      completed: Boolean(s.completed),
      completedAt: s.completedAt || s.completed_at ? String(s.completedAt || s.completed_at) : undefined,
      completedBy: s.completedBy || s.completed_by ? String(s.completedBy || s.completed_by) : undefined,
    };
  });

  const partsSum = parts.reduce((acc: number, p: any) => acc + p.total, 0);
  const servicesSum = services.reduce((acc: number, s: any) => acc + s.price, 0);

  const partsTotal = Number(order.partsTotal ?? order.parts_total ?? partsSum);
  const servicesTotal = Number(order.servicesTotal ?? order.services_total ?? servicesSum);
  const grossTotal = Number(order.grossTotal ?? order.gross_total ?? (partsTotal + servicesTotal));
  const discount = Number(order.discount || 0);
  const netTotal = Number(order.netTotal ?? order.net_total ?? Math.max(0, grossTotal - discount));

  return {
    ...order,
    id: String(order.id || ''),
    orderNumber: String(order.orderNumber || order.order_number || 'OS-0000'),
    clientId: String(order.clientId || order.client_id || ''),
    vehicleId: String(order.vehicleId || order.vehicle_id || ''),
    mechanicId: String(order.mechanicId || order.mechanic_id || ''),
    status: order.status || 'orcamento',
    complaintDescription: String(order.complaintDescription || order.complaint_description || ''),
    technicalDiagnostic: order.technicalDiagnostic || order.technical_diagnostic || undefined,
    mechanicNotes: order.mechanicNotes || order.mechanic_notes || undefined,
    parts,
    services,
    partsSupplyMode: order.partsSupplyMode || order.parts_supply_mode || undefined,
    clientProvidedPartsNotes: order.clientProvidedPartsNotes || order.client_provided_parts_notes || undefined,
    partsTotal,
    servicesTotal,
    grossTotal,
    discount,
    netTotal,
    partsCostTotal: Number(order.partsCostTotal ?? order.parts_cost_total ?? parts.reduce((acc: number, p: any) => acc + (p.unitCost * p.quantity), 0)),
    mechanicsCommissionTotal: Number(order.mechanicsCommissionTotal ?? order.mechanics_commission_total ?? services.reduce((acc: number, s: any) => acc + s.commissionValue, 0)),
    netProfit: Number(order.netProfit ?? order.net_profit ?? (netTotal - parts.reduce((acc: number, p: any) => acc + (p.unitCost * p.quantity), 0) - services.reduce((acc: number, s: any) => acc + s.commissionValue, 0))),
    profitMarginPercent: Number(order.profitMarginPercent ?? order.profit_margin_percent ?? 0),
    isPaid: Boolean(order.isPaid ?? order.is_paid),
    createdAt: String(order.createdAt || order.created_at || new Date().toISOString()),
    updatedAt: String(order.updatedAt || order.updated_at || new Date().toISOString()),
  };
}

export const StorageService = {
  setCloudOnlyMode(enabled: boolean): void {
    cloudOnlyMode = enabled;
    if (enabled) {
      this.clearOperationalLocalStorage();
    }
  },

  isCloudOnlyMode(): boolean {
    return cloudOnlyMode;
  },

  clearOperationalLocalStorage(): void {
    try {
      Object.values(STORAGE_KEYS).forEach((key) => {
        localStorage.removeItem(key);
      });
    } catch (e) {
      console.error('Erro ao limpar storage local:', e);
    }
  },

  readLegacyLocalSnapshot(): {
    hasData: boolean;
    clients: Client[];
    vehicles: Vehicle[];
    parts: Part[];
    services: ServiceItem[];
    purchases: SupplierPurchase[];
    orders: ServiceOrder[];
    transactions: FinancialTransaction[];
    maintenanceRecords: MaintenanceRecord[];
  } {
    const safeRead = <T,>(key: string, fallback: T): T => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return parsed ?? fallback;
      } catch {
        return fallback;
      }
    };
    const clients = safeRead<Client[]>(STORAGE_KEYS.CLIENTS, []);
    const vehicles = safeRead<Vehicle[]>(STORAGE_KEYS.VEHICLES, []);
    const parts = safeRead<Part[]>(STORAGE_KEYS.PARTS, []);
    const services = safeRead<ServiceItem[]>(STORAGE_KEYS.SERVICES, []);
    const purchases = safeRead<SupplierPurchase[]>(STORAGE_KEYS.PURCHASES, []);
    const rawOrders = safeRead<unknown[]>(STORAGE_KEYS.ORDERS, []);
    const orders = Array.isArray(rawOrders) ? rawOrders.map(normalizeStoredOrder) : [];
    const transactions = safeRead<FinancialTransaction[]>(STORAGE_KEYS.TRANSACTIONS, []);
    const maintenanceRecords = safeRead<MaintenanceRecord[]>(STORAGE_KEYS.MAINTENANCE, []);

    const hasData =
      orders.length > 0 ||
      clients.length > 0 ||
      vehicles.length > 0 ||
      parts.length > 0 ||
      purchases.length > 0 ||
      transactions.length > 0 ||
      maintenanceRecords.length > 0;

    return {
      hasData,
      clients,
      vehicles,
      parts,
      services,
      purchases,
      orders,
      transactions,
      maintenanceRecords,
    };
  },

  hydrateFromCloud(data: {
    clients?: Client[];
    vehicles?: Vehicle[];
    mechanics?: Mechanic[];
    parts?: Part[];
    services?: ServiceItem[];
    orders?: ServiceOrder[];
    transactions?: FinancialTransaction[];
    maintenanceRecords?: MaintenanceRecord[];
    purchases?: SupplierPurchase[];
    workshopProfile?: WorkshopProfile;
  }): void {
    setToStorage(STORAGE_KEYS.CLIENTS, Array.isArray(data.clients) ? data.clients : []);
    setToStorage(STORAGE_KEYS.VEHICLES, Array.isArray(data.vehicles) ? data.vehicles : []);
    setToStorage(
      STORAGE_KEYS.MECHANICS,
      Array.isArray(data.mechanics) && data.mechanics.length > 0 ? data.mechanics : INITIAL_MECHANICS
    );
    setToStorage(STORAGE_KEYS.PARTS, Array.isArray(data.parts) ? data.parts : []);
    setToStorage(STORAGE_KEYS.SERVICES, Array.isArray(data.services) ? data.services : []);
    setToStorage(
      STORAGE_KEYS.ORDERS,
      Array.isArray(data.orders) ? data.orders.map(normalizeStoredOrder) : []
    );
    setToStorage(STORAGE_KEYS.TRANSACTIONS, Array.isArray(data.transactions) ? data.transactions : []);
    setToStorage(
      STORAGE_KEYS.MAINTENANCE,
      Array.isArray(data.maintenanceRecords) ? data.maintenanceRecords : []
    );
    setToStorage(STORAGE_KEYS.PURCHASES, Array.isArray(data.purchases) ? data.purchases : []);
    if (data.workshopProfile) {
      setToStorage(STORAGE_KEYS.WORKSHOP_PROFILE, data.workshopProfile);
    }
  },

  initStorage() {
    if (cloudOnlyMode) return;
    // Limpa dados mockup antigos uma única vez ao iniciar o ambiente de testes reais
    if (!localStorage.getItem(STORAGE_KEYS.CLEAN_RESET_FLAG)) {
      this.resetToDefault();
      localStorage.setItem(STORAGE_KEYS.CLEAN_RESET_FLAG, 'true');
      return;
    }

    if (!localStorage.getItem(STORAGE_KEYS.CLIENTS)) {
      setToStorage(STORAGE_KEYS.CLIENTS, INITIAL_CLIENTS);
    }
    if (!localStorage.getItem(STORAGE_KEYS.VEHICLES)) {
      setToStorage(STORAGE_KEYS.VEHICLES, INITIAL_VEHICLES);
    }
    if (!localStorage.getItem(STORAGE_KEYS.MECHANICS)) {
      setToStorage(STORAGE_KEYS.MECHANICS, INITIAL_MECHANICS);
    }
    if (!localStorage.getItem(STORAGE_KEYS.PARTS)) {
      setToStorage(STORAGE_KEYS.PARTS, INITIAL_PARTS);
    }
    if (!localStorage.getItem(STORAGE_KEYS.SERVICES)) {
      setToStorage(STORAGE_KEYS.SERVICES, INITIAL_SERVICES);
    }
    if (!localStorage.getItem(STORAGE_KEYS.ORDERS)) {
      setToStorage(STORAGE_KEYS.ORDERS, INITIAL_ORDERS);
    }
    if (!localStorage.getItem(STORAGE_KEYS.TRANSACTIONS)) {
      setToStorage(STORAGE_KEYS.TRANSACTIONS, INITIAL_TRANSACTIONS);
    }
    if (!localStorage.getItem(STORAGE_KEYS.MAINTENANCE)) {
      setToStorage(STORAGE_KEYS.MAINTENANCE, INITIAL_MAINTENANCE_RECORDS);
    }
    if (!localStorage.getItem(STORAGE_KEYS.PURCHASES)) {
      setToStorage(STORAGE_KEYS.PURCHASES, INITIAL_PURCHASES);
    }
    if (!localStorage.getItem(STORAGE_KEYS.WORKSHOP_PROFILE)) {
      setToStorage(STORAGE_KEYS.WORKSHOP_PROFILE, INITIAL_WORKSHOP_PROFILE);
    }
  },

  resetToDefault() {
    setToStorage(STORAGE_KEYS.CLIENTS, INITIAL_CLIENTS);
    setToStorage(STORAGE_KEYS.VEHICLES, INITIAL_VEHICLES);
    setToStorage(STORAGE_KEYS.MECHANICS, INITIAL_MECHANICS);
    setToStorage(STORAGE_KEYS.PARTS, INITIAL_PARTS);
    setToStorage(STORAGE_KEYS.SERVICES, INITIAL_SERVICES);
    setToStorage(STORAGE_KEYS.ORDERS, INITIAL_ORDERS);
    setToStorage(STORAGE_KEYS.TRANSACTIONS, INITIAL_TRANSACTIONS);
    setToStorage(STORAGE_KEYS.MAINTENANCE, INITIAL_MAINTENANCE_RECORDS);
    setToStorage(STORAGE_KEYS.PURCHASES, INITIAL_PURCHASES);
    setToStorage(STORAGE_KEYS.WORKSHOP_PROFILE, INITIAL_WORKSHOP_PROFILE);
    setToStorage(STORAGE_KEYS.SYNCED_ORDER_IDS, []);
    setToStorage(STORAGE_KEYS.PENDING_ORDER_IDS, []);
    setToStorage(STORAGE_KEYS.DELETED_ORDER_IDS, []);
  },

  // Perfil & Dados da Oficina
  getWorkshopProfile(): WorkshopProfile {
    return getFromStorage<WorkshopProfile>(STORAGE_KEYS.WORKSHOP_PROFILE, INITIAL_WORKSHOP_PROFILE);
  },
  saveWorkshopProfile(profile: WorkshopProfile): void {
    const updated: WorkshopProfile = {
      ...profile,
      updatedAt: new Date().toISOString(),
    };
    setToStorage(STORAGE_KEYS.WORKSHOP_PROFILE, updated);
  },
  resetWorkshopProfile(): WorkshopProfile {
    setToStorage(STORAGE_KEYS.WORKSHOP_PROFILE, INITIAL_WORKSHOP_PROFILE);
    return INITIAL_WORKSHOP_PROFILE;
  },

  // Clients
  getClients(): Client[] {
    return getFromStorage<Client[]>(STORAGE_KEYS.CLIENTS, INITIAL_CLIENTS);
  },
  saveClient(client: Client): void {
    const clients = this.getClients();
    const index = clients.findIndex((c) => c.id === client.id);
    if (index >= 0) clients[index] = client;
    else clients.push(client);
    setToStorage(STORAGE_KEYS.CLIENTS, clients);
  },
  deleteClient(id: string): void {
    const clients = this.getClients().filter((c) => c.id !== id);
    setToStorage(STORAGE_KEYS.CLIENTS, clients);
  },

  // Vehicles
  getVehicles(): Vehicle[] {
    return getFromStorage<Vehicle[]>(STORAGE_KEYS.VEHICLES, INITIAL_VEHICLES);
  },
  saveVehicle(vehicle: Vehicle): void {
    const vehicles = this.getVehicles();
    const index = vehicles.findIndex((v) => v.id === vehicle.id);
    if (index >= 0) vehicles[index] = vehicle;
    else vehicles.push(vehicle);
    setToStorage(STORAGE_KEYS.VEHICLES, vehicles);
  },
  deleteVehicle(id: string): void {
    const vehicles = this.getVehicles().filter((v) => v.id !== id);
    setToStorage(STORAGE_KEYS.VEHICLES, vehicles);
  },

  // Mechanics
  getMechanics(): Mechanic[] {
    return getFromStorage<Mechanic[]>(STORAGE_KEYS.MECHANICS, INITIAL_MECHANICS);
  },
  saveMechanic(mechanic: Mechanic): void {
    const mechanics = this.getMechanics();
    const index = mechanics.findIndex((m) => m.id === mechanic.id);
    if (index >= 0) mechanics[index] = mechanic;
    else mechanics.push(mechanic);
    setToStorage(STORAGE_KEYS.MECHANICS, mechanics);
  },

  // Parts
  getParts(): Part[] {
    return getFromStorage<Part[]>(STORAGE_KEYS.PARTS, INITIAL_PARTS);
  },
  savePart(part: Part): void {
    const parts = this.getParts();
    const index = parts.findIndex((p) => p.id === part.id);
    if (index >= 0) parts[index] = part;
    else parts.push(part);
    setToStorage(STORAGE_KEYS.PARTS, parts);
  },
  bulkUpsertParts(newParts: Part[]): void {
    const parts = this.getParts();
    newParts.forEach((np) => {
      const idx = parts.findIndex((p) => p.code.toLowerCase() === np.code.toLowerCase() || p.id === np.id);
      if (idx >= 0) {
        // Atualiza estoque somando e atualiza preço de custo/venda
        parts[idx].currentStock += np.currentStock;
        parts[idx].costPrice = np.costPrice;
        if (np.sellPrice > 0) parts[idx].sellPrice = np.sellPrice;
        if (np.supplierName) parts[idx].supplierName = np.supplierName;
        if (np.lastInvoiceNumber) parts[idx].lastInvoiceNumber = np.lastInvoiceNumber;
        if (np.purchaseId) parts[idx].purchaseId = np.purchaseId;
      } else {
        parts.push(np);
      }
    });
    setToStorage(STORAGE_KEYS.PARTS, parts);
  },
  deletePart(id: string): void {
    const parts = this.getParts().filter((p) => p.id !== id);
    setToStorage(STORAGE_KEYS.PARTS, parts);
  },

  // Purchases & Supplier Invoices
  getPurchases(): SupplierPurchase[] {
    return getFromStorage<SupplierPurchase[]>(STORAGE_KEYS.PURCHASES, INITIAL_PURCHASES);
  },
  savePurchase(purchase: SupplierPurchase): void {
    const purchases = this.getPurchases();
    const index = purchases.findIndex((p) => p.id === purchase.id);
    if (index >= 0) purchases[index] = purchase;
    else purchases.unshift(purchase);
    setToStorage(STORAGE_KEYS.PURCHASES, purchases);
  },
  deletePurchase(id: string): void {
    const purchases = this.getPurchases().filter((p) => p.id !== id);
    setToStorage(STORAGE_KEYS.PURCHASES, purchases);
  },
  payPurchaseInstallment(purchaseId: string, installmentNumber: number, customPaidDate?: string): void {
    const purchases = this.getPurchases();
    const purchase = purchases.find((p) => p.id === purchaseId);
    if (!purchase) return;

    const inst = purchase.installments.find((i) => i.installmentNumber === installmentNumber);
    if (!inst) return;

    // Se customPaidDate foi fornecido, usa ele; senão salva a data do sistema atual
    let finalPaidIso = new Date().toISOString();
    let finalDateOnly = new Date().toISOString().split('T')[0];

    if (customPaidDate) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(customPaidDate)) {
        finalPaidIso = `${customPaidDate}T12:00:00.000Z`;
        finalDateOnly = customPaidDate;
      } else {
        finalPaidIso = customPaidDate;
        finalDateOnly = customPaidDate.split('T')[0];
      }
    }

    inst.status = 'pago';
    inst.paidAt = finalPaidIso;

    const paidCount = purchase.installments.filter((i) => i.status === 'pago').length;
    const paidAmount = purchase.installments
      .filter((i) => i.status === 'pago')
      .reduce((acc, i) => acc + i.amount, 0);

    purchase.paidInstallmentsCount = paidCount;
    purchase.paidAmount = paidAmount;
    purchase.remainingAmount = Math.max(0, purchase.totalValue - paidAmount);
    purchase.status =
      paidCount === purchase.totalInstallmentsCount
        ? 'pago'
        : paidCount > 0
        ? 'parcial'
        : 'pendente';

    this.savePurchase(purchase);

    // Marca a transacao financeira da parcela como paga (uma transacao por parcela)
    const transactions = this.getTransactions();
    const label = `Parcela ${installmentNumber}/${purchase.totalInstallmentsCount}`;
    const linked = transactions.filter(
      (t) =>
        t.type === 'despesa' &&
        (t.supplierPurchaseId === purchaseId ||
          (!t.supplierPurchaseId && t.description.includes(purchase.nfeNumber)))
    );
    const matchingTx =
      linked.find((t) => t.status === 'pendente' && t.installmentInfo === label) ||
      linked.find((t) => t.status === 'pendente');

    if (matchingTx) {
      matchingTx.status = 'pago';
      matchingTx.paymentDate = finalDateOnly;
      matchingTx.amount = inst.amount;
      matchingTx.installmentInfo = label;
      matchingTx.dueDate = inst.dueDate;
      matchingTx.supplierPurchaseId = purchaseId;
    } else {
      transactions.unshift({
        id: 'trx-pur-' + Date.now(),
        type: 'despesa',
        category: 'Peças',
        description: `Boleto ${purchase.supplierName} - NF-e ${purchase.nfeNumber}`,
        amount: inst.amount,
        dueDate: inst.dueDate,
        paymentDate: finalDateOnly,
        status: 'pago',
        paymentMethod: 'pix',
        supplierPurchaseId: purchaseId,
        installmentInfo: label,
        createdAt: finalPaidIso,
      } as FinancialTransaction);
    }

    // Garante uma conta a pagar pendente para cada parcela ainda em aberto
    purchase.installments
      .filter((i) => i.status !== 'pago')
      .forEach((i) => {
        const iLabel = `Parcela ${i.installmentNumber}/${purchase.totalInstallmentsCount}`;
        const exists = transactions.some(
          (t) => t.supplierPurchaseId === purchaseId && t.installmentInfo === iLabel
        );
        if (!exists) {
          transactions.push({
            id: `trx-pur-${purchaseId}-${i.installmentNumber}`,
            type: 'despesa',
            category: 'Peças',
            description: `Boleto ${purchase.supplierName} - NF-e ${purchase.nfeNumber}`,
            amount: i.amount,
            dueDate: i.dueDate,
            status: 'pendente',
            supplierPurchaseId: purchaseId,
            installmentInfo: iLabel,
            createdAt: new Date().toISOString(),
          } as FinancialTransaction);
        }
      });
    setToStorage(STORAGE_KEYS.TRANSACTIONS, transactions);
  },

  // Services Catalog
  getServices(): ServiceItem[] {
    return getFromStorage<ServiceItem[]>(STORAGE_KEYS.SERVICES, INITIAL_SERVICES);
  },
  saveService(service: ServiceItem): void {
    const services = this.getServices();
    const idx = services.findIndex((s) => s.id === service.id);
    if (idx >= 0) services[idx] = service;
    else services.push(service);
    setToStorage(STORAGE_KEYS.SERVICES, services);
  },

  // Service Orders
  getOrders(): ServiceOrder[] {
    const rawList = getFromStorage<ServiceOrder[]>(STORAGE_KEYS.ORDERS, INITIAL_ORDERS);
    return (rawList || []).map(normalizeStoredOrder);
  },
  saveOrder(order: ServiceOrder): void {
    const orders = this.getOrders();
    const normalized = normalizeStoredOrder(order);
    const index = orders.findIndex((o) => o.id === normalized.id);
    if (index >= 0) orders[index] = normalized;
    else orders.unshift(normalized);
    setToStorage(STORAGE_KEYS.ORDERS, orders);
  },
  updateOrderDiagnostic(orderId: string, diagnostic: string): void {
    const orders = this.getOrders();
    const order = orders.find((o) => o.id === orderId);
    if (order) {
      order.technicalDiagnostic = diagnostic;
      order.updatedAt = new Date().toISOString();
      setToStorage(STORAGE_KEYS.ORDERS, orders);
    }
  },
  deleteOrder(id: string): void {
    const orders = this.getOrders().filter((o) => o.id !== id);
    setToStorage(STORAGE_KEYS.ORDERS, orders);
  },

  // Stock deduction upon order approval/completion
  deductStockForOrder(order: ServiceOrder): void {
    const parts = this.getParts();
    order.parts.forEach((item) => {
      if (item.partId) {
        const part = parts.find((p) => p.id === item.partId);
        if (part) {
          part.currentStock = Math.max(0, part.currentStock - item.quantity);
        }
      }
    });
    setToStorage(STORAGE_KEYS.PARTS, parts);
  },

  // Financial Transactions
  getTransactions(): FinancialTransaction[] {
    const txs = getFromStorage<FinancialTransaction[]>(STORAGE_KEYS.TRANSACTIONS, INITIAL_TRANSACTIONS);
    let modified = false;
    txs.forEach((t) => {
      if (t.category === 'Fornecedor de Autopeças') {
        t.category = 'Peças';
        modified = true;
      } else if (t.category === 'Custos Fixos Oficina' || t.category === 'Aluguel e IPTU do Pátio/Oficina') {
        t.category = 'Fixo';
        modified = true;
      } else if (t.category === 'Serviço Concluído' || t.category === 'Ordem de Serviço') {
        t.category = 'Serviço';
        modified = true;
      } else if (t.category === 'Comissão de Mecânicos') {
        t.category = 'Comissão';
        modified = true;
      }
    });
    if (modified) {
      setToStorage(STORAGE_KEYS.TRANSACTIONS, txs);
    }
    return txs;
  },
  saveTransaction(tx: FinancialTransaction): void {
    const txs = this.getTransactions();
    const index = txs.findIndex((t) => t.id === tx.id);
    if (index >= 0) txs[index] = tx;
    else txs.unshift(tx);
    setToStorage(STORAGE_KEYS.TRANSACTIONS, txs);
  },
  deleteTransaction(id: string): void {
    const txs = this.getTransactions().filter((t) => t.id !== id);
    setToStorage(STORAGE_KEYS.TRANSACTIONS, txs);
  },

  // Maintenance Records (CRM Preventivo / Retorno do Cliente)
  getMaintenanceRecords(): MaintenanceRecord[] {
    return getFromStorage<MaintenanceRecord[]>(STORAGE_KEYS.MAINTENANCE, INITIAL_MAINTENANCE_RECORDS);
  },
  saveMaintenanceRecord(record: MaintenanceRecord): void {
    const records = this.getMaintenanceRecords();
    const index = records.findIndex((r) => r.id === record.id);
    if (index >= 0) records[index] = record;
    else records.unshift(record);
    setToStorage(STORAGE_KEYS.MAINTENANCE, records);
  },
  deleteMaintenanceRecord(id: string): void {
    const records = this.getMaintenanceRecords().filter((r) => r.id !== id);
    setToStorage(STORAGE_KEYS.MAINTENANCE, records);
  },
  updateMaintenanceContactStatus(
    recordIds: string[],
    contactStatus: 'pendente' | 'avisado' | 'agendado'
  ): void {
    const records = this.getMaintenanceRecords();
    const now = new Date().toISOString();
    const updated = records.map((r) => {
      if (recordIds.includes(r.id)) {
        return {
          ...r,
          contactStatus,
          contactedAt: contactStatus === 'pendente' ? undefined : now,
        };
      }
      return r;
    });
    setToStorage(STORAGE_KEYS.MAINTENANCE, updated);
  },

  // Backup Completo
  exportAllData(): string {
    const data = {
      clients: this.getClients(),
      vehicles: this.getVehicles(),
      mechanics: this.getMechanics(),
      parts: this.getParts(),
      services: this.getServices(),
      orders: this.getOrders(),
      transactions: this.getTransactions(),
      maintenance: this.getMaintenanceRecords(),
      purchases: this.getPurchases(),
      workshopProfile: this.getWorkshopProfile(),
      exportedAt: new Date().toISOString(),
    };
    return JSON.stringify(data, null, 2);
  },

  importAllData(jsonString: string): boolean {
    try {
      const data = JSON.parse(jsonString);
      if (data.clients) setToStorage(STORAGE_KEYS.CLIENTS, data.clients);
      if (data.vehicles) setToStorage(STORAGE_KEYS.VEHICLES, data.vehicles);
      if (data.mechanics) setToStorage(STORAGE_KEYS.MECHANICS, data.mechanics);
      if (data.parts) setToStorage(STORAGE_KEYS.PARTS, data.parts);
      if (data.services) setToStorage(STORAGE_KEYS.SERVICES, data.services);
      if (data.orders && Array.isArray(data.orders)) {
        setToStorage(STORAGE_KEYS.ORDERS, data.orders.map(normalizeStoredOrder));
      } else if (data.orders) {
        setToStorage(STORAGE_KEYS.ORDERS, data.orders);
      }
      if (data.transactions) setToStorage(STORAGE_KEYS.TRANSACTIONS, data.transactions);
      if (data.maintenance) setToStorage(STORAGE_KEYS.MAINTENANCE, data.maintenance);
      if (data.purchases) setToStorage(STORAGE_KEYS.PURCHASES, data.purchases);
      if (data.workshopProfile) setToStorage(STORAGE_KEYS.WORKSHOP_PROFILE, data.workshopProfile);
      return true;
    } catch (e) {
      console.error('Falha ao importar JSON de backup:', e);
      return false;
    }
  },

  // Controle de Sincronização Bidirecional de O.S. entre Dispositivos
  getKnownSyncedOrderIds(): string[] {
    return getFromStorage<string[]>(STORAGE_KEYS.SYNCED_ORDER_IDS, []);
  },
  setKnownSyncedOrderIds(ids: string[]): void {
    setToStorage(STORAGE_KEYS.SYNCED_ORDER_IDS, Array.from(new Set(ids)));
  },
  addKnownSyncedOrderId(id: string): void {
    if (!id) return;
    const current = this.getKnownSyncedOrderIds();
    if (!current.includes(id)) {
      setToStorage(STORAGE_KEYS.SYNCED_ORDER_IDS, [...current, id]);
    }
  },
  getPendingOrderIds(): string[] {
    return getFromStorage<string[]>(STORAGE_KEYS.PENDING_ORDER_IDS, []);
  },
  markOrderPendingSync(id: string): void {
    if (!id) return;
    const current = this.getPendingOrderIds();
    if (!current.includes(id)) {
      setToStorage(STORAGE_KEYS.PENDING_ORDER_IDS, [...current, id]);
    }
  },
  clearOrderPendingSync(id: string): void {
    if (!id) return;
    const current = this.getPendingOrderIds().filter((x) => x !== id);
    setToStorage(STORAGE_KEYS.PENDING_ORDER_IDS, current);
  },
  getDeletedOrderIds(): string[] {
    return getFromStorage<string[]>(STORAGE_KEYS.DELETED_ORDER_IDS, []);
  },
  markOrderDeleted(id: string): void {
    if (!id) return;
    const current = this.getDeletedOrderIds();
    if (!current.includes(id)) {
      setToStorage(STORAGE_KEYS.DELETED_ORDER_IDS, [...current, id]);
    }
    this.clearOrderPendingSync(id);
  },
  clearOrderDeleted(id: string): void {
    if (!id) return;
    const current = this.getDeletedOrderIds().filter((x) => x !== id);
    setToStorage(STORAGE_KEYS.DELETED_ORDER_IDS, current);
  },
};
