import type {
  Client,
  FinancialTransaction,
  MaintenanceRecord,
  Mechanic,
  Part,
  ServiceItem,
  ServiceOrder,
  SupplierPurchase,
  Vehicle,
  WorkshopProfile,
} from '../types';

export interface AuthStatusResponse {
  cloudConfigured: boolean;
  authRequired: boolean;
  needsSetup: boolean;
  authenticated?: boolean;
}

export interface BootstrapPayload {
  workshopProfile: WorkshopProfile;
  mechanics: Mechanic[];
  clients: Client[];
  vehicles: Vehicle[];
  parts: Part[];
  services: ServiceItem[];
  purchases: SupplierPurchase[];
  orders: ServiceOrder[];
  transactions: FinancialTransaction[];
  maintenanceRecords: MaintenanceRecord[];
}

// Token mantido em memória + sessão por cookie HttpOnly no servidor (nunca em localStorage)
let inMemoryToken: string | null = null;
let cookieAuthenticated = false;
let cloudActive = false;

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(url, {
    ...options,
    cache: 'no-store',
    credentials: 'same-origin',
    headers,
  });

  if (!res.ok) {
    let errMsg = `Erro HTTP ${res.status}`;
    const contentType = res.headers.get('content-type') || '';
    try {
      if (contentType.includes('application/json')) {
        const body = (await res.json()) as { error?: string };
        if (body?.error) errMsg = body.error;
      } else {
        const text = await res.text();
        if (text.includes('<!DOCTYPE') || text.includes('<html')) {
          errMsg = 'Erro de rota do servidor (404/500). Verifique se as tabelas do Supabase foram criadas.';
        } else if (text) {
          errMsg = text.slice(0, 100);
        }
      }
    } catch {
      // ignora erro de parse
    }
    if (res.status === 401) {
      inMemoryToken = null;
      cookieAuthenticated = false;
    }
    throw new Error(errMsg);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Resposta inválida do servidor (não é JSON).');
  }
}

export const CloudSyncService = {
  isCloudActive(): boolean {
    return cloudActive;
  },

  hasToken(): boolean {
    return Boolean(inMemoryToken || cookieAuthenticated);
  },

  clearToken(): void {
    inMemoryToken = null;
    cookieAuthenticated = false;
  },

  async getAuthStatus(): Promise<AuthStatusResponse> {
    const status = await apiFetch<AuthStatusResponse>('/api/auth/status');
    cloudActive = status.cloudConfigured;
    cookieAuthenticated = Boolean(status.authenticated);
    return status;
  },

  async setupPassword(password: string): Promise<void> {
    const res = await apiFetch<{ token: string }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    inMemoryToken = res.token;
    cookieAuthenticated = true;
  },

  async login(password: string): Promise<void> {
    const res = await apiFetch<{ token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    inMemoryToken = res.token;
    cookieAuthenticated = true;
  },

  async logout(): Promise<void> {
    inMemoryToken = null;
    cookieAuthenticated = false;
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignora erro de logout
    }
  },

  async bootstrap(): Promise<BootstrapPayload> {
    return apiFetch<BootstrapPayload>('/api/data/bootstrap');
  },

  async saveWorkshopProfile(profile: WorkshopProfile): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch('/api/data/workshop-profile', {
      method: 'PUT',
      body: JSON.stringify(profile),
    });
  },

  async saveClient(client: Client): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch('/api/data/clients', {
      method: 'POST',
      body: JSON.stringify(client),
    });
  },

  async deleteClient(id: string): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch(`/api/data/clients/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async saveVehicle(vehicle: Vehicle): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch('/api/data/vehicles', {
      method: 'POST',
      body: JSON.stringify(vehicle),
    });
  },

  async deleteVehicle(id: string): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch(`/api/data/vehicles/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async savePart(part: Part): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch('/api/data/parts', {
      method: 'POST',
      body: JSON.stringify(part),
    });
  },

  async syncAllParts(parts: Part[]): Promise<void> {
    if (!cloudActive || parts.length === 0) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch('/api/data/parts/bulk', {
      method: 'POST',
      body: JSON.stringify({ parts }),
    });
  },

  async deletePart(id: string): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch(`/api/data/parts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async savePurchase(purchase: SupplierPurchase): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch('/api/data/purchases', {
      method: 'POST',
      body: JSON.stringify(purchase),
    });
  },

  async deletePurchase(id: string): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch(`/api/data/purchases/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async saveOrder(order: ServiceOrder, client?: Client, vehicle?: Vehicle): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch('/api/data/orders', {
      method: 'POST',
      body: JSON.stringify(
        client || vehicle ? { order, client, vehicle } : order
      ),
    });
  },

  async deleteOrder(id: string): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch(`/api/data/orders/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async saveTransaction(tx: FinancialTransaction): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch('/api/data/transactions', {
      method: 'POST',
      body: JSON.stringify(tx),
    });
  },

  async deleteTransaction(id: string): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch(`/api/data/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async saveMaintenanceRecord(record: MaintenanceRecord): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch('/api/data/maintenance', {
      method: 'POST',
      body: JSON.stringify(record),
    });
  },

  async updateMaintenanceContactStatus(
    recordIds: string[],
    contactStatus: 'pendente' | 'avisado' | 'agendado'
  ): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch('/api/data/maintenance/contact-status', {
      method: 'PATCH',
      body: JSON.stringify({ recordIds, contactStatus }),
    });
  },

  async deleteMaintenanceRecord(id: string): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch(`/api/data/maintenance/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async resetDatabase(): Promise<void> {
    if (!cloudActive) return;
    if (!this.hasToken()) throw new Error('Sessão expirada. Faça login novamente.');
    await apiFetch('/api/data/reset', { method: 'POST' });
  },
};
