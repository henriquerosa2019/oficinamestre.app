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

// Helper seguro de LocalStorage
function getFromStorage<T>(key: string, fallback: T): T {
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
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(`Erro ao salvar dados em ${key}:`, e);
  }
}

export const StorageService = {
  initStorage() {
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
    return getFromStorage<ServiceOrder[]>(STORAGE_KEYS.ORDERS, INITIAL_ORDERS);
  },
  saveOrder(order: ServiceOrder): void {
    const orders = this.getOrders();
    const index = orders.findIndex((o) => o.id === order.id);
    if (index >= 0) orders[index] = order;
    else orders.unshift(order);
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
      if (data.orders) setToStorage(STORAGE_KEYS.ORDERS, data.orders);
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
};
