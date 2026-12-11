import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Client,
  Vehicle,
  Mechanic,
  Part,
  ServiceItem,
  ServiceOrder,
  FinancialTransaction,
  OrderStatus,
  ParsedXMLInvoice,
  MaintenanceRecord,
  SupplierPurchase,
  PaymentMethod,
  WorkshopProfile,
} from './types';
import { StorageService } from './services/storage';
import { CloudSyncService } from './services/cloudSync';
import { PreventiveMaintenanceService } from './services/preventiveMaintenance';
import { Header } from './components/Header';
import { DashboardView } from './components/DashboardView';
import { KanbanBoard } from './components/KanbanBoard';
import { PartsInventoryView } from './components/PartsInventoryView';
import { ClientsView } from './components/ClientsView';
import { FinancialView } from './components/FinancialView';
import { PreventiveMaintenanceView } from './components/PreventiveMaintenanceView';
import { WorkshopProfileView } from './components/WorkshopProfileView';
import { BpmnFlowView } from './components/BpmnFlowView';
import { OrderModal } from './components/OrderModal';
import { ReceiptPrintModal } from './components/ReceiptPrintModal';
import { MechanicWorksheetModal } from './components/MechanicWorksheetModal';
import { CloudAuthGate } from './components/CloudAuthGate';

export const App: React.FC = () => {
  // Estado de Navegação
  const [activeTab, setActiveTab] = useState<'dashboard' | 'orders' | 'parts' | 'clients' | 'financial' | 'maintenance' | 'workshop' | 'bpmn'>('dashboard');

  // Estados Globais de Dados
  const [clients, setClients] = useState<Client[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [mechanics, setMechanics] = useState<Mechanic[]>([]);
  const [parts, setParts] = useState<Part[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [maintenanceRecords, setMaintenanceRecords] = useState<MaintenanceRecord[]>([]);
  const [purchases, setPurchases] = useState<SupplierPurchase[]>([]);
  const [workshopProfile, setWorkshopProfile] = useState<WorkshopProfile>(StorageService.getWorkshopProfile());

  // Estados dos Modais
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<ServiceOrder | null>(null);

  const [isMechanicModalOpen, setIsMechanicModalOpen] = useState(false);
  const [mechanicOrder, setMechanicOrder] = useState<ServiceOrder | null>(null);

  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<ServiceOrder | null>(null);

  // Estado de Autenticação / Sincronização em Nuvem
  const [cloudChecked, setCloudChecked] = useState(false);
  const [cloudConfigured, setCloudConfigured] = useState(false);
  const [needsCloudSetup, setNeedsCloudSetup] = useState(false);
  const [cloudUnlocked, setCloudUnlocked] = useState(false);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);

  const isSyncingRef = useRef(false);
  const activeWritesRef = useRef(0);
  const writeEpochRef = useRef(0);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  const loadAllData = useCallback(() => {
    setClients(StorageService.getClients());
    setVehicles(StorageService.getVehicles());
    setMechanics(StorageService.getMechanics());
    setParts(StorageService.getParts());
    setServices(StorageService.getServices());
    setOrders(StorageService.getOrders());
    setTransactions(StorageService.getTransactions());
    setMaintenanceRecords(StorageService.getMaintenanceRecords());
    setPurchases(StorageService.getPurchases());
    setWorkshopProfile(StorageService.getWorkshopProfile());
  }, []);

  const syncFromCloud = useCallback(async () => {
    if (!CloudSyncService.isCloudActive() || !CloudSyncService.hasToken()) return;
    if (isSyncingRef.current || activeWritesRef.current > 0) return;

    isSyncingRef.current = true;
    const epochAtStart = writeEpochRef.current;
    try {
      const cloudData = await CloudSyncService.bootstrap();
      if (activeWritesRef.current === 0 && writeEpochRef.current === epochAtStart) {
        StorageService.hydrateFromCloud(cloudData);
        loadAllData();
      }
    } catch (err) {
      console.warn('Falha ao atualizar dados da nuvem:', err);
      if (!CloudSyncService.hasToken()) {
        setCloudUnlocked(false);
      }
    } finally {
      isSyncingRef.current = false;
    }
  }, [loadAllData]);

  const runCloudWrite = useCallback((task: () => Promise<void>) => {
    if (!CloudSyncService.isCloudActive() || !CloudSyncService.hasToken()) return;
    activeWritesRef.current += 1;
    writeEpochRef.current += 1;
    writeQueueRef.current = writeQueueRef.current
      .catch(() => {})
      .then(() => task())
      .catch((err) => {
        console.error('Erro ao gravar na base de dados:', err);
        if (!CloudSyncService.hasToken()) {
          setCloudUnlocked(false);
        } else {
          setSyncWarning(err instanceof Error ? err.message : 'Falha ao salvar dados no servidor.');
          setTimeout(() => setSyncWarning(null), 6000);
        }
      })
      .finally(() => {
        activeWritesRef.current = Math.max(0, activeWritesRef.current - 1);
      });
  }, []);

  const handleCloudAuthenticated = useCallback(async () => {
    // Lê eventuais dados locais antigos (pré-nuvem pura) uma única vez para não perder O.S. pendente no aparelho
    const legacySnapshot = StorageService.readLegacyLocalSnapshot();
    // Ativa modo nuvem pura e remove dados operacionais do navegador imediatamente
    StorageService.setCloudOnlyMode(true);

    try {
      let cloudData = await CloudSyncService.bootstrap();

      if (legacySnapshot.hasData) {
        const cloudClientIds = new Set((cloudData.clients || []).map((c) => c.id));
        const cloudVehicleIds = new Set((cloudData.vehicles || []).map((v) => v.id));
        const cloudPartIds = new Set((cloudData.parts || []).map((p) => p.id));
        const cloudPurchaseIds = new Set((cloudData.purchases || []).map((p) => p.id));
        const cloudOrderIds = new Set((cloudData.orders || []).map((o) => o.id));
        const cloudTxIds = new Set((cloudData.transactions || []).map((t) => t.id));
        const cloudMaintIds = new Set((cloudData.maintenanceRecords || []).map((m) => m.id));

        let migratedAny = false;

        for (const cli of legacySnapshot.clients) {
          if (!cloudClientIds.has(cli.id)) {
            try {
              await CloudSyncService.saveClient(cli);
              migratedAny = true;
            } catch (e) {
              console.warn('Falha ao migrar cliente local:', e);
            }
          }
        }

        for (const veh of legacySnapshot.vehicles) {
          if (!cloudVehicleIds.has(veh.id)) {
            try {
              await CloudSyncService.saveVehicle(veh);
              migratedAny = true;
            } catch (e) {
              console.warn('Falha ao migrar veículo local:', e);
            }
          }
        }

        const missingParts = legacySnapshot.parts.filter((p) => !cloudPartIds.has(p.id));
        if (missingParts.length > 0) {
          try {
            await CloudSyncService.syncAllParts(missingParts);
            migratedAny = true;
          } catch (e) {
            console.warn('Falha ao migrar peças locais:', e);
          }
        }

        for (const pur of legacySnapshot.purchases) {
          if (!cloudPurchaseIds.has(pur.id)) {
            try {
              await CloudSyncService.savePurchase(pur);
              migratedAny = true;
            } catch (e) {
              console.warn('Falha ao migrar compra local:', e);
            }
          }
        }

        for (const ord of legacySnapshot.orders) {
          if (!cloudOrderIds.has(ord.id)) {
            try {
              const cli = legacySnapshot.clients.find((c) => c.id === ord.clientId);
              const veh = legacySnapshot.vehicles.find((v) => v.id === ord.vehicleId);
              await CloudSyncService.saveOrder(ord, cli, veh);
              migratedAny = true;
            } catch (e) {
              console.warn('Falha ao migrar OS local:', e);
            }
          }
        }

        for (const tx of legacySnapshot.transactions) {
          if (!cloudTxIds.has(tx.id)) {
            try {
              await CloudSyncService.saveTransaction(tx);
              migratedAny = true;
            } catch (e) {
              console.warn('Falha ao migrar transação local:', e);
            }
          }
        }

        for (const rec of legacySnapshot.maintenanceRecords) {
          if (!cloudMaintIds.has(rec.id)) {
            try {
              await CloudSyncService.saveMaintenanceRecord(rec);
              migratedAny = true;
            } catch (e) {
              console.warn('Falha ao migrar manutenção local:', e);
            }
          }
        }

        if (migratedAny) {
          cloudData = await CloudSyncService.bootstrap();
        }
      }

      StorageService.hydrateFromCloud(cloudData);
      loadAllData();
      setCloudUnlocked(true);
    } catch (err) {
      console.error('Erro ao carregar dados do banco:', err);
      setSyncWarning('Não foi possível carregar os dados do servidor.');
      setCloudUnlocked(true);
    }
  }, [loadAllData]);

  // Verificação inicial da base em nuvem + carga imediata quando já autenticado
  useEffect(() => {
    let active = true;
    CloudSyncService.getAuthStatus()
      .then(async (status) => {
        if (!active) return;
        setCloudConfigured(status.cloudConfigured);
        setNeedsCloudSetup(status.needsSetup);
        if (status.cloudConfigured) {
          StorageService.setCloudOnlyMode(true);
          if (status.authenticated) {
            await handleCloudAuthenticated();
          } else {
            setCloudUnlocked(false);
          }
        } else {
          StorageService.initStorage();
          loadAllData();
          setCloudUnlocked(true);
        }
        if (active) setCloudChecked(true);
      })
      .catch(() => {
        if (!active) return;
        StorageService.initStorage();
        loadAllData();
        setCloudConfigured(false);
        setCloudUnlocked(true);
        setCloudChecked(true);
      });
    return () => {
      active = false;
    };
  }, [handleCloudAuthenticated, loadAllData]);

  // Sincronização rápida e automática quando o app volta ao foco ou entre celular/PC
  useEffect(() => {
    if (!cloudConfigured || !cloudUnlocked) return;

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncFromCloud();
      }
    };
    const handleOnline = () => {
      void syncFromCloud();
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncFromCloud();
      }
    }, 5000);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
      window.clearInterval(intervalId);
    };
  }, [cloudConfigured, cloudUnlocked, syncFromCloud]);

  // Sempre abrir qualquer tela principal no topo ao trocar de aba
  useEffect(() => {
    const resetWindowScroll = () => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };
    resetWindowScroll();
    const rafId = requestAnimationFrame(resetWindowScroll);
    return () => cancelAnimationFrame(rafId);
  }, [activeTab]);

  // Ações de Gestão do Perfil da Oficina
  const handleSaveWorkshopProfile = (updatedProfile: WorkshopProfile) => {
    StorageService.saveWorkshopProfile(updatedProfile);
    setWorkshopProfile(updatedProfile);
    runCloudWrite(() => CloudSyncService.saveWorkshopProfile(updatedProfile));
  };

  const handleResetWorkshopProfile = () => {
    const initial = StorageService.resetWorkshopProfile();
    setWorkshopProfile(initial);
    runCloudWrite(() => CloudSyncService.saveWorkshopProfile(initial));
  };

  // Contagem de carros no pátio (ativos)
  const carsInShopCount = orders.filter(
    (o) => o.status !== 'finalizado' && o.status !== 'cancelado'
  ).length;

  // Contagem de veículos com alertas pendentes de ação preventiva (urgente 1 dia, 7 dias e vencidos)
  const allAlerts = PreventiveMaintenanceService.calculateAlerts(
    maintenanceRecords,
    vehicles,
    clients
  );
  const groupedAlerts = PreventiveMaintenanceService.groupAlertsByVehicle(allAlerts);
  const pendingAlertsCount = groupedAlerts.filter(
    (g) => g.worstStatus === 'urgente_1dia' || g.worstStatus === 'alerta_7dias' || g.worstStatus === 'vencido'
  ).length;

  // Ações de Ordem de Serviço
  const handleOpenNewOrder = () => {
    setEditingOrder(null);
    setIsOrderModalOpen(true);
  };

  const handleOpenExistingOrder = (order: ServiceOrder) => {
    setEditingOrder(order);
    setIsOrderModalOpen(true);
  };

  const handleOpenMechanicOrder = (order: ServiceOrder) => {
    setMechanicOrder(order);
    setIsMechanicModalOpen(true);
  };

  const handleOpenFullOrderFromMechanic = (order: ServiceOrder) => {
    setIsMechanicModalOpen(false);
    setMechanicOrder(null);
    setEditingOrder(order);
    setIsOrderModalOpen(true);
  };

  const handleSaveMechanicOrder = (savedOrder: ServiceOrder) => {
    let updatedParts: Part[] | null = null;
    const prevMechanicOrder = mechanicOrder || orders.find((o) => o.id === savedOrder.id);
    if (
      ['aprovado', 'em_andamento', 'pronto', 'finalizado'].includes(savedOrder.status) &&
      (!prevMechanicOrder || ['orcamento', 'aguardando_aprovacao'].includes(prevMechanicOrder.status))
    ) {
      StorageService.deductStockForOrder(savedOrder);
      updatedParts = StorageService.getParts();
      setParts(updatedParts);
    }

    let createdTx: FinancialTransaction | null = null;
    if (savedOrder.isPaid && (!mechanicOrder || !mechanicOrder.isPaid)) {
      createdTx = {
        id: 'trx-' + Date.now(),
        type: 'receita',
        category: 'Ordem de Serviço',
        description: `Recebimento ${savedOrder.orderNumber}`,
        amount: savedOrder.netTotal,
        dueDate: new Date().toISOString().split('T')[0],
        paymentDate: new Date().toISOString().split('T')[0],
        status: 'pago',
        serviceOrderId: savedOrder.id,
        createdAt: new Date().toISOString(),
      };
      StorageService.saveTransaction(createdTx);
      setTransactions(StorageService.getTransactions());
    }

    const createdMRecs: MaintenanceRecord[] = [];
    if (savedOrder.status === 'finalizado') {
      const v = StorageService.getVehicles().find((veh) => veh.id === savedOrder.vehicleId);
      if (v) {
        savedOrder.services.forEach((s) => {
          const mRec = PreventiveMaintenanceService.createMaintenanceRecord(savedOrder, s.description, v);
          StorageService.saveMaintenanceRecord(mRec);
          createdMRecs.push(mRec);
        });
        setMaintenanceRecords(StorageService.getMaintenanceRecords());
      }
    }

    StorageService.saveOrder(savedOrder);
    setOrders(StorageService.getOrders());
    setMechanicOrder(savedOrder);

    const matchedClient = StorageService.getClients().find((c) => c.id === savedOrder.clientId);
    const matchedVehicle = StorageService.getVehicles().find((v) => v.id === savedOrder.vehicleId);
    runCloudWrite(async () => {
      await CloudSyncService.saveOrder(savedOrder, matchedClient, matchedVehicle);
      if (updatedParts) await CloudSyncService.syncAllParts(updatedParts);
      if (createdTx) await CloudSyncService.saveTransaction(createdTx);
      if (createdMRecs.length > 0) {
        await Promise.all(createdMRecs.map((m) => CloudSyncService.saveMaintenanceRecord(m)));
      }
    });
  };

  const handleSaveDraftOrder = (draftOrder: ServiceOrder) => {
    StorageService.saveOrder(draftOrder);
    setOrders(StorageService.getOrders());

    const matchedClient = StorageService.getClients().find((c) => c.id === draftOrder.clientId);
    const matchedVehicle = StorageService.getVehicles().find((v) => v.id === draftOrder.vehicleId);
    runCloudWrite(async () => {
      await CloudSyncService.saveOrder(draftOrder, matchedClient, matchedVehicle);
    });
  };

  const handleSaveOrder = (savedOrder: ServiceOrder) => {
    let updatedParts: Part[] | null = null;
    if (
      ['aprovado', 'em_andamento', 'pronto', 'finalizado'].includes(savedOrder.status) &&
      (!editingOrder || ['orcamento', 'aguardando_aprovacao'].includes(editingOrder.status))
    ) {
      StorageService.deductStockForOrder(savedOrder);
      updatedParts = StorageService.getParts();
      setParts(updatedParts);
    }

    let createdTx: FinancialTransaction | null = null;
    if (savedOrder.isPaid && (!editingOrder || !editingOrder.isPaid)) {
      createdTx = {
        id: 'trx-' + Date.now(),
        type: 'receita',
        category: 'Ordem de Serviço',
        description: `Recebimento ${savedOrder.orderNumber}`,
        amount: savedOrder.netTotal,
        dueDate: new Date().toISOString().split('T')[0],
        paymentDate: new Date().toISOString().split('T')[0],
        status: 'pago',
        serviceOrderId: savedOrder.id,
        createdAt: new Date().toISOString(),
      };
      StorageService.saveTransaction(createdTx);
      setTransactions(StorageService.getTransactions());
    }

    const createdMRecs: MaintenanceRecord[] = [];
    if (savedOrder.status === 'finalizado') {
      const v = StorageService.getVehicles().find((veh) => veh.id === savedOrder.vehicleId);
      if (v) {
        savedOrder.services.forEach((s) => {
          const mRec = PreventiveMaintenanceService.createMaintenanceRecord(savedOrder, s.description, v);
          StorageService.saveMaintenanceRecord(mRec);
          createdMRecs.push(mRec);
        });
        setMaintenanceRecords(StorageService.getMaintenanceRecords());
      }
    }

    StorageService.saveOrder(savedOrder);
    setOrders(StorageService.getOrders());

    const matchedClient = StorageService.getClients().find((c) => c.id === savedOrder.clientId);
    const matchedVehicle = StorageService.getVehicles().find((v) => v.id === savedOrder.vehicleId);
    runCloudWrite(async () => {
      await CloudSyncService.saveOrder(savedOrder, matchedClient, matchedVehicle);
      if (updatedParts) await CloudSyncService.syncAllParts(updatedParts);
      if (createdTx) await CloudSyncService.saveTransaction(createdTx);
      if (createdMRecs.length > 0) {
        await Promise.all(createdMRecs.map((m) => CloudSyncService.saveMaintenanceRecord(m)));
      }
    });

    setIsOrderModalOpen(false);
    setEditingOrder(null);
  };

  const handleUpdateOrderStatus = (orderId: string, newStatus: OrderStatus) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return;

    const isApprovedOrActive = newStatus === 'aprovado' || newStatus === 'em_andamento' || newStatus === 'pronto' || newStatus === 'finalizado';
    const updated: ServiceOrder = {
      ...order,
      status: newStatus,
      serviceDate: (isApprovedOrActive && !order.serviceDate) ? new Date().toISOString().split('T')[0] : order.serviceDate,
      updatedAt: new Date().toISOString(),
      finishedAt: newStatus === 'finalizado' ? new Date().toISOString() : order.finishedAt,
    };

    let updatedParts: Part[] | null = null;
    if (newStatus === 'aprovado' || newStatus === 'em_andamento') {
      StorageService.deductStockForOrder(updated);
      updatedParts = StorageService.getParts();
      setParts(updatedParts);
    }

    const createdMRecs: MaintenanceRecord[] = [];
    if (newStatus === 'finalizado') {
      const v = StorageService.getVehicles().find((veh) => veh.id === updated.vehicleId);
      if (v) {
        updated.services.forEach((s) => {
          const mRec = PreventiveMaintenanceService.createMaintenanceRecord(updated, s.description, v);
          StorageService.saveMaintenanceRecord(mRec);
          createdMRecs.push(mRec);
        });
        setMaintenanceRecords(StorageService.getMaintenanceRecords());
      }
    }

    StorageService.saveOrder(updated);
    setOrders(StorageService.getOrders());

    const matchedClient = StorageService.getClients().find((c) => c.id === updated.clientId);
    const matchedVehicle = StorageService.getVehicles().find((v) => v.id === updated.vehicleId);
    runCloudWrite(async () => {
      await CloudSyncService.saveOrder(updated, matchedClient, matchedVehicle);
      if (updatedParts) await CloudSyncService.syncAllParts(updatedParts);
      if (createdMRecs.length > 0) {
        await Promise.all(createdMRecs.map((m) => CloudSyncService.saveMaintenanceRecord(m)));
      }
    });
  };

  const handleQuickCheckout = (order: ServiceOrder, paymentMethod: PaymentMethod, isPaid: boolean) => {
    const today = new Date().toISOString().split('T')[0];
    const now = new Date().toISOString();

    const updatedOrder: ServiceOrder = {
      ...order,
      status: 'finalizado',
      paymentMethod,
      isPaid,
      paidAt: isPaid ? now : undefined,
      finishedAt: now,
      updatedAt: now,
    };

    StorageService.deductStockForOrder(updatedOrder);
    const updatedParts = StorageService.getParts();
    setParts(updatedParts);

    StorageService.saveOrder(updatedOrder);
    setOrders(StorageService.getOrders());

    const allClients = StorageService.getClients();
    const allVehicles = StorageService.getVehicles();
    const client = allClients.find((c) => c.id === order.clientId);
    const vehicle = allVehicles.find((v) => v.id === order.vehicleId);
    const clientName = client?.name || 'Cliente';
    const vehName = vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Veículo';

    const newTx: FinancialTransaction = {
      id: 'trx-' + Date.now(),
      type: 'receita',
      category: 'Serviço',
      description: `Recebimento ${order.orderNumber} (${vehName} - ${clientName})`,
      amount: order.netTotal,
      dueDate: today,
      paymentDate: isPaid ? today : undefined,
      status: isPaid ? 'pago' : 'pendente',
      serviceOrderId: order.id,
      paymentMethod,
      createdAt: now,
    };

    StorageService.saveTransaction(newTx);
    setTransactions(StorageService.getTransactions());

    const createdMRecs: MaintenanceRecord[] = [];
    if (vehicle) {
      order.services.forEach((s) => {
        const mRec = PreventiveMaintenanceService.createMaintenanceRecord(updatedOrder, s.description, vehicle);
        StorageService.saveMaintenanceRecord(mRec);
        createdMRecs.push(mRec);
      });
      setMaintenanceRecords(StorageService.getMaintenanceRecords());
    }

    runCloudWrite(async () => {
      await CloudSyncService.saveOrder(updatedOrder, client, vehicle);
      await CloudSyncService.syncAllParts(updatedParts);
      await CloudSyncService.saveTransaction(newTx);
      if (createdMRecs.length > 0) {
        await Promise.all(createdMRecs.map((m) => CloudSyncService.saveMaintenanceRecord(m)));
      }
    });
  };

  const handlePrintReceipt = (order: ServiceOrder) => {
    setReceiptOrder(order);
    setIsReceiptModalOpen(true);
  };

  // Ações de Compras de Fornecedores & Parcelas
  const handleSavePurchase = (purchase: SupplierPurchase) => {
    StorageService.savePurchase(purchase);
    setPurchases(StorageService.getPurchases());
    setTransactions(StorageService.getTransactions());
    runCloudWrite(() => CloudSyncService.savePurchase(purchase));
  };

  const handleDeletePurchase = (id: string) => {
    StorageService.deletePurchase(id);
    setPurchases(StorageService.getPurchases());
    setTransactions(StorageService.getTransactions());
    runCloudWrite(() => CloudSyncService.deletePurchase(id));
  };

  const handlePayPurchaseInstallment = (purchaseId: string, installmentNumber: number, customPaidDate?: string) => {
    StorageService.payPurchaseInstallment(purchaseId, installmentNumber, customPaidDate);
    const updatedPurchases = StorageService.getPurchases();
    const updatedTransactions = StorageService.getTransactions();
    setPurchases(updatedPurchases);
    setTransactions(updatedTransactions);

    const updatedPurchase = updatedPurchases.find((p) => p.id === purchaseId);
    if (updatedPurchase) {
      runCloudWrite(async () => {
        await CloudSyncService.savePurchase(updatedPurchase);
        const linkedTxs = updatedTransactions.filter((t) => t.supplierPurchaseId === purchaseId);
        await Promise.all(linkedTxs.map((tx) => CloudSyncService.saveTransaction(tx)));
      });
    }
  };

  // Ações de Peças & XML
  const handleSavePart = (part: Part) => {
    StorageService.savePart(part);
    setParts(StorageService.getParts());
    runCloudWrite(() => CloudSyncService.savePart(part));
  };

  const handleBulkImportParts = (newParts: Part[], invoiceInfo?: ParsedXMLInvoice) => {
    StorageService.bulkUpsertParts(newParts);
    const updatedParts = StorageService.getParts();
    setParts(updatedParts);

    let newPurchase: SupplierPurchase | null = null;
    let newExpense: FinancialTransaction | null = null;

    if (invoiceInfo) {
      const purchaseId = 'pur-' + Date.now();
      const firstDue = invoiceInfo.firstDueDate || new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const instCount = invoiceInfo.installmentsCount || 2;
      const installmentAmount = Number((invoiceInfo.totalValue / instCount).toFixed(2));

      const installments = Array.from({ length: instCount }).map((_, idx) => {
        const due = new Date(new Date(firstDue).getTime() + idx * 30 * 24 * 60 * 60 * 1000)
          .toISOString()
          .split('T')[0];
        return {
          id: `inst-${purchaseId}-${idx + 1}`,
          installmentNumber: idx + 1,
          totalInstallments: instCount,
          amount: installmentAmount,
          dueDate: due,
          status: 'pendente' as const,
        };
      });

      newPurchase = {
        id: purchaseId,
        nfeNumber: invoiceInfo.nfeNumber,
        supplierName: invoiceInfo.supplierName,
        supplierCnpj: invoiceInfo.supplierCnpj,
        issueDate: invoiceInfo.issueDate || new Date().toISOString().split('T')[0],
        totalValue: invoiceInfo.totalValue,
        itemsCount: invoiceInfo.items?.length || newParts.length,
        paidInstallmentsCount: 0,
        totalInstallmentsCount: instCount,
        paidAmount: 0,
        remainingAmount: invoiceInfo.totalValue,
        firstDueDate: firstDue,
        lastDueDate: installments[installments.length - 1].dueDate,
        status: 'pendente',
        partCodes: newParts.map((p) => p.code),
        installments,
        createdAt: new Date().toISOString(),
      };

      StorageService.savePurchase(newPurchase);
      setPurchases(StorageService.getPurchases());

      newExpense = {
        id: 'trx-' + Date.now(),
        type: 'despesa',
        category: 'Peças',
        description: `Boleto ${invoiceInfo.supplierName} - NF-e ${invoiceInfo.nfeNumber}`,
        amount: invoiceInfo.totalValue,
        dueDate: firstDue,
        status: 'pendente',
        supplierPurchaseId: purchaseId,
        installmentInfo: `Parcela 1/${instCount}`,
        createdAt: new Date().toISOString(),
      };
      StorageService.saveTransaction(newExpense);
      setTransactions(StorageService.getTransactions());
    }

    runCloudWrite(async () => {
      if (newPurchase) await CloudSyncService.savePurchase(newPurchase);
      await CloudSyncService.syncAllParts(updatedParts);
      if (newExpense) await CloudSyncService.saveTransaction(newExpense);
    });
  };

  const handleDeletePart = (id: string) => {
    StorageService.deletePart(id);
    setParts(StorageService.getParts());
    runCloudWrite(() => CloudSyncService.deletePart(id));
  };

  // Ações de Clientes & Veículos
  const handleSaveClient = (client: Client, newVehicle?: Vehicle) => {
    StorageService.saveClient(client);
    setClients(StorageService.getClients());
    if (newVehicle) {
      StorageService.saveVehicle(newVehicle);
      setVehicles(StorageService.getVehicles());
    }
    runCloudWrite(async () => {
      await CloudSyncService.saveClient(client);
      if (newVehicle) {
        await CloudSyncService.saveVehicle(newVehicle);
      }
    });
  };

  const handleSaveVehicle = (vehicle: Vehicle) => {
    StorageService.saveVehicle(vehicle);
    setVehicles(StorageService.getVehicles());
    const matchedClient = StorageService.getClients().find((c) => c.id === vehicle.clientId);
    runCloudWrite(async () => {
      if (matchedClient) {
        await CloudSyncService.saveClient(matchedClient);
      }
      await CloudSyncService.saveVehicle(vehicle);
    });
  };

  const handleDeleteClient = (id: string) => {
    StorageService.deleteClient(id);
    setClients(StorageService.getClients());
    runCloudWrite(() => CloudSyncService.deleteClient(id));
  };

  // Ações Financeiras
  const handleSaveTransaction = (tx: FinancialTransaction) => {
    StorageService.saveTransaction(tx);
    setTransactions(StorageService.getTransactions());
    runCloudWrite(() => CloudSyncService.saveTransaction(tx));
  };

  const handleDeleteTransaction = (id: string) => {
    StorageService.deleteTransaction(id);
    setTransactions(StorageService.getTransactions());
    runCloudWrite(() => CloudSyncService.deleteTransaction(id));
  };

  // Ações de Manutenção Preventiva & Retorno
  const handleSaveMaintenanceRecord = (record: MaintenanceRecord) => {
    StorageService.saveMaintenanceRecord(record);
    setMaintenanceRecords(StorageService.getMaintenanceRecords());
    runCloudWrite(() => CloudSyncService.saveMaintenanceRecord(record));
  };

  const handleDeleteMaintenanceRecord = (id: string) => {
    StorageService.deleteMaintenanceRecord(id);
    setMaintenanceRecords(StorageService.getMaintenanceRecords());
    runCloudWrite(() => CloudSyncService.deleteMaintenanceRecord(id));
  };

  const handleUpdateContactStatus = (
    recordIds: string[],
    contactStatus: 'pendente' | 'avisado' | 'agendado'
  ) => {
    StorageService.updateMaintenanceContactStatus(recordIds, contactStatus);
    setMaintenanceRecords(StorageService.getMaintenanceRecords());
    runCloudWrite(() => CloudSyncService.updateMaintenanceContactStatus(recordIds, contactStatus));
  };

  const handleOpenNewOrderFromAlert = (
    vehicle: Vehicle,
    client: Client,
    serviceNames: string[]
  ) => {
    const draftServices = serviceNames.map((svcName) => {
      const matched = services.find((s) => s.name.toLowerCase().includes(svcName.toLowerCase()));
      const price = matched?.standardPrice || 160;
      return {
        id: 'os-svc-' + Date.now() + '-' + Math.random().toString(36).substring(2, 5),
        serviceId: matched?.id,
        description: svcName,
        mechanicId: mechanics[0]?.id || '',
        price,
        commissionRate: 15,
        commissionValue: price * 0.15,
      };
    });

    const servicesTotal = draftServices.reduce((acc, s) => acc + s.price, 0);
    const mechanicsCommissionTotal = draftServices.reduce((acc, s) => acc + s.commissionValue, 0);
    const netTotal = servicesTotal;
    const netProfit = netTotal - mechanicsCommissionTotal;
    const profitMarginPercent = netTotal > 0 ? (netProfit / netTotal) * 100 : 0;

    const draftOrder: ServiceOrder = {
      id: '',
      orderNumber: `OS-${Math.floor(1000 + Math.random() * 9000)}`,
      clientId: client.id,
      vehicleId: vehicle.id,
      mechanicId: mechanics[0]?.id || '',
      status: 'orcamento',
      complaintDescription: `Revisão Preventiva Recomendada: ${serviceNames.join(' + ')}`,
      technicalDiagnostic: `Cliente retornou para realização de manutenção preventiva periódica (${serviceNames.join(', ')}).`,
      checklist: {
        mileage: vehicle.mileage || 50000,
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
      services: draftServices,
      partsTotal: 0,
      servicesTotal,
      grossTotal: servicesTotal,
      discount: 0,
      netTotal,
      partsCostTotal: 0,
      mechanicsCommissionTotal,
      netProfit,
      profitMarginPercent,
      isPaid: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setEditingOrder(draftOrder);
    setIsOrderModalOpen(true);
  };

  const handleOpenNewOrderForVehicle = (client: Client, vehicle: Vehicle) => {
    const draftOrder: ServiceOrder = {
      id: '',
      orderNumber: `OS-${Math.floor(1000 + Math.random() * 9000)}`,
      clientId: client.id,
      vehicleId: vehicle.id,
      mechanicId: mechanics[0]?.id || '',
      status: 'orcamento',
      complaintDescription: `Atendimento / Revisão para ${vehicle.brand} ${vehicle.model} (${vehicle.plate})`,
      technicalDiagnostic: '',
      checklist: {
        mileage: vehicle.mileage || 50000,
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

    setEditingOrder(draftOrder);
    setIsOrderModalOpen(true);
  };

  const handleSchedulePreventive = (
    order: ServiceOrder,
    vehicle?: Vehicle,
    client?: Client,
    observation?: string
  ) => {
    if (!vehicle || !client) return;

    const obsText = observation || order.technicalDiagnostic || order.complaintDescription;
    const serviceType = PreventiveMaintenanceService.detectServiceType(obsText);
    const serviceName =
      obsText.includes('Pastilha') || obsText.includes('freio')
        ? 'Revisão de Pastilhas de Freio / Óleo'
        : 'Revisão Preventiva (Retorno de O.S.)';

    const today = new Date().toISOString().split('T')[0];
    const profile = vehicle.usageProfile || 'normal';
    const params = PreventiveMaintenanceService.getIntervalParams(
      serviceType,
      profile,
      vehicle.averageMonthlyKm
    );

    const baseDate = new Date();
    const returnDateObj = new Date(baseDate.getTime() + params.intervalDays * 24 * 60 * 60 * 1000);
    const estimatedReturnDate = returnDateObj.toISOString().split('T')[0];
    const currentMileage = order.checklist?.mileage || vehicle.mileage || 50000;
    const estimatedReturnMileage = currentMileage + params.intervalKm;

    const newRecord: MaintenanceRecord = {
      id: 'mrec-' + Date.now(),
      serviceOrderId: order.id,
      vehicleId: vehicle.id,
      clientId: client.id,
      serviceType,
      serviceName,
      completedDate: today,
      mileageAtService: currentMileage,
      usageProfile: profile,
      estimatedReturnDate,
      estimatedReturnMileage,
      intervalMonths: params.intervalMonths,
      intervalKm: params.intervalKm,
      notes: `Alerta gerado a partir do prontuário da ${order.orderNumber}: ${obsText}`,
      contactStatus: 'pendente',
    };

    StorageService.saveMaintenanceRecord(newRecord);
    setMaintenanceRecords(StorageService.getMaintenanceRecords());
    runCloudWrite(() => CloudSyncService.saveMaintenanceRecord(newRecord));
    setActiveTab('maintenance');
  };

  const handleUpdateOrderDiagnostic = (orderId: string, diagnostic: string) => {
    StorageService.updateOrderDiagnostic(orderId, diagnostic);
    const updatedOrders = StorageService.getOrders();
    setOrders(updatedOrders);
    const updated = updatedOrders.find((o) => o.id === orderId);
    if (updated) {
      const matchedClient = StorageService.getClients().find((c) => c.id === updated.clientId);
      const matchedVehicle = StorageService.getVehicles().find((v) => v.id === updated.vehicleId);
      runCloudWrite(() => CloudSyncService.saveOrder(updated, matchedClient, matchedVehicle));
    }
  };

  // Backup & Reset
  const handleResetData = () => {
    if (window.confirm('Deseja zerar os dados operacionais e manter apenas os dados da oficina (Rico Auto Mecânica)?')) {
      StorageService.resetToDefault();
      loadAllData();
      runCloudWrite(() => CloudSyncService.resetDatabase());
    }
  };

  const handleExportData = () => {
    const json = StorageService.exportAllData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup-oficina-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!cloudChecked) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 text-slate-200">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-orange-500 border-t-transparent animate-spin" />
          <span className="text-xs font-bold tracking-wide text-slate-400">
            Sincronizando dados com a nuvem...
          </span>
        </div>
      </div>
    );
  }

  if (cloudConfigured && !cloudUnlocked) {
    return (
      <CloudAuthGate
        needsSetup={needsCloudSetup}
        workshopProfile={workshopProfile}
        onAuthenticated={handleCloudAuthenticated}
      />
    );
  }

  return (
    <div className="clean-app min-h-screen bg-[#f6f5f1] text-slate-800 flex flex-col antialiased selection:bg-[#f97316] selection:text-white">
      {syncWarning && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm bg-red-950 text-red-100 border border-red-700 px-4 py-3 rounded-xl shadow-lg text-xs font-medium flex items-center justify-between gap-3">
          <span>{syncWarning}</span>
          <button
            type="button"
            onClick={() => setSyncWarning(null)}
            className="text-red-300 hover:text-white font-bold"
          >
            Fechar
          </button>
        </div>
      )}
      {/* Header Principal */}
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onNewOrder={handleOpenNewOrder}
        carsInShopCount={carsInShopCount}
        totalOrdersCount={orders.length}
        pendingAlertsCount={pendingAlertsCount}
        onResetData={handleResetData}
        onExportData={handleExportData}
        workshopProfile={workshopProfile}
      />

      {/* Conteúdo Principal da Aba Ativa */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-6 pb-24 md:pb-8">
        {activeTab === 'dashboard' && (
          <DashboardView
            orders={orders}
            parts={parts}
            clients={clients}
            vehicles={vehicles}
            purchases={purchases}
            onOpenOrder={handleOpenExistingOrder}
            onNavigateTab={setActiveTab}
            onNewOrder={handleOpenNewOrder}
            onPayPurchaseInstallment={handlePayPurchaseInstallment}
          />
        )}

        {activeTab === 'orders' && (
          <KanbanBoard
            orders={orders}
            clients={clients}
            vehicles={vehicles}
            mechanics={mechanics}
            onOpenOrder={handleOpenExistingOrder}
            onNewOrder={handleOpenNewOrder}
            onUpdateStatus={handleUpdateOrderStatus}
            onPrintReceipt={handlePrintReceipt}
            onQuickCheckout={handleQuickCheckout}
          />
        )}

        {activeTab === 'parts' && (
          <PartsInventoryView
            parts={parts}
            purchases={purchases}
            onSavePart={handleSavePart}
            onBulkImportParts={handleBulkImportParts}
            onDeletePart={handleDeletePart}
            onSavePurchase={handleSavePurchase}
            onDeletePurchase={handleDeletePurchase}
            onPayPurchaseInstallment={handlePayPurchaseInstallment}
          />
        )}

        {activeTab === 'clients' && (
          <ClientsView
            clients={clients}
            vehicles={vehicles}
            orders={orders}
            onSaveClient={handleSaveClient}
            onSaveVehicle={handleSaveVehicle}
            onDeleteClient={handleDeleteClient}
            onOpenOrder={handleOpenExistingOrder}
            onNewOrderForVehicle={handleOpenNewOrderForVehicle}
            onSchedulePreventive={handleSchedulePreventive}
            onUpdateOrderDiagnostic={handleUpdateOrderDiagnostic}
          />
        )}

        {activeTab === 'financial' && (
          <FinancialView
            transactions={transactions}
            mechanics={mechanics}
            orders={orders}
            onSaveTransaction={handleSaveTransaction}
            onDeleteTransaction={handleDeleteTransaction}
          />
        )}

        {activeTab === 'maintenance' && (
          <PreventiveMaintenanceView
            records={maintenanceRecords}
            vehicles={vehicles}
            clients={clients}
            onSaveRecord={handleSaveMaintenanceRecord}
            onDeleteRecord={handleDeleteMaintenanceRecord}
            onUpdateContactStatus={handleUpdateContactStatus}
            onOpenNewOrderFromAlert={handleOpenNewOrderFromAlert}
          />
        )}

        {activeTab === 'workshop' && (
          <WorkshopProfileView
            profile={workshopProfile}
            onSave={handleSaveWorkshopProfile}
            onReset={handleResetWorkshopProfile}
          />
        )}

        {activeTab === 'bpmn' && (
          <BpmnFlowView
            onBack={() => setActiveTab('dashboard')}
            onOpenNewOrder={handleOpenNewOrder}
          />
        )}
      </main>

      {/* Modal de Nova/Editar Ordem de Serviço */}
      {isOrderModalOpen && (
        <OrderModal
          key={editingOrder ? `order-${editingOrder.id}` : 'order-new'}
          isOpen={isOrderModalOpen}
          onClose={() => {
            setIsOrderModalOpen(false);
            setEditingOrder(null);
          }}
          order={editingOrder}
          orders={orders}
          onSelectOrder={(selected) => setEditingOrder(selected)}
          onSave={handleSaveOrder}
          onSaveDraftOrder={handleSaveDraftOrder}
          clients={clients}
          vehicles={vehicles}
          mechanics={mechanics}
          availableParts={parts}
          availableServices={services}
          onPrintReceipt={handlePrintReceipt}
          onQuickCheckout={handleQuickCheckout}
          onSaveClient={handleSaveClient}
          onSaveVehicle={handleSaveVehicle}
        />
      )}

      {/* Modal Operacional do Mecânico (Pátio da Oficina) */}
      {isMechanicModalOpen && mechanicOrder && (
        <MechanicWorksheetModal
          key={`mechanic-${mechanicOrder.id}-${mechanicOrder.status}`}
          isOpen={isMechanicModalOpen}
          onClose={() => {
            setIsMechanicModalOpen(false);
            setMechanicOrder(null);
          }}
          order={mechanicOrder}
          client={clients.find((c) => c.id === mechanicOrder.clientId)}
          vehicle={vehicles.find((v) => v.id === mechanicOrder.vehicleId)}
          mechanic={mechanics.find((m) => m.id === mechanicOrder.mechanicId) || mechanics[0]}
          availableParts={parts}
          onSaveOrder={handleSaveMechanicOrder}
          onOpenFullOrderModal={handleOpenFullOrderFromMechanic}
        />
      )}

      {/* Modal de Impressão de Recibo / OS */}
      <ReceiptPrintModal
        isOpen={isReceiptModalOpen}
        onClose={() => {
          setIsReceiptModalOpen(false);
          setReceiptOrder(null);
        }}
        order={receiptOrder}
        clients={clients}
        vehicles={vehicles}
        mechanics={mechanics}
      />
    </div>
  );
};

export default App;
