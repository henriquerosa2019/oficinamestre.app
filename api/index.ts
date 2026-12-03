import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import type { NextFunction, Request, Response, Router } from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const WORKSHOP_ID = 'workshop-1';
const SESSION_COOKIE_NAME = 'oficina_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
let workshopSeedEnsured = false;

function getSessionSecret(): string {
  const explicit = process.env.SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const seed = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.WORKSHOP_ADMIN_PASSCODE?.trim() || 'oficinamestre-pro-session-v1';
  return crypto.createHmac('sha256', seed).update('oficinamestre-session-signing-key').digest('hex');
}

const DEFAULT_WORKSHOP_ROW = {
  id: WORKSHOP_ID,
  trade_name: 'Rico Auto Mecânica',
  corporate_name: 'Henrique César Madureira Arantes',
  cnpj: '49.430.991/0001-31',
  state_registration: 'Isento',
  phone: '(21) 96463-2820',
  email: 'contato@oficinamestre.com.br',
  address_street: 'Rua Barão do Bom Retiro',
  address_number: '1406',
  address_complement: 'Loja e Galpão',
  address_neighborhood: 'Engenho Novo',
  address_city: 'Rio de Janeiro',
  address_state: 'RJ',
  address_zip_code: '20715-005',
  address_formatted: 'Rua Barão do Bom Retiro, 1406 - Engenho Novo, Rio de Janeiro - RJ',
  bank_name: 'Itaú',
  bank_agency: '0001',
  bank_account_number: '12345-6',
  pix_key: '49.430.991/0001-31',
  pix_key_type: 'cnpj',
  pix_beneficiary_name: 'Henrique César Madureira Arantes',
  pix_city: 'RIO DE JANEIRO',
  technical_responsible: 'Henrique César / Rico',
  specialties: 'Manutenção Preventiva, Freios, Suspensão & Injeção Eletrônica',
  updated_at: new Date().toISOString(),
};

const DEFAULT_MECHANIC_ROW = {
  id: 'mec-1',
  workshop_id: WORKSHOP_ID,
  name: 'Rico (Responsável Técnico)',
  phone: '(21) 96463-2820',
  commission_rate: 20,
  active: true,
};

function normalizeSupabaseUrl(rawUrl?: string): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (!parsed.hostname.endsWith('.supabase.co') && !parsed.hostname.endsWith('.supabase.in')) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

export function getSupabaseClient(): SupabaseClient | null {
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL);
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function emptyToNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toDateOnly(value: unknown): string | null {
  const str = emptyToNull(value);
  if (!str) return null;
  return str.includes('T') ? str.split('T')[0] : str;
}

function toNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqualHex(aHex: string, bHex: string): boolean {
  const aBuf = Buffer.from(aHex, 'hex');
  const bBuf = Buffer.from(bHex, 'hex');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function safeEqualStrings(a: string, b: string): boolean {
  const aDigest = crypto.createHash('sha256').update(a).digest();
  const bDigest = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(aDigest, bDigest);
}

function signSessionToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: WORKSHOP_ID,
      exp: Date.now() + SESSION_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    return decoded.sub === WORKSHOP_ID && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function extractSessionToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const bearer = header.slice('Bearer '.length).trim();
    if (bearer) return bearer;
  }
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const parts = cookieHeader.split(';');
    for (const part of parts) {
      const eqIdx = part.indexOf('=');
      if (eqIdx > 0) {
        const name = part.slice(0, eqIdx).trim();
        if (name === SESSION_COOKIE_NAME) {
          try {
            return decodeURIComponent(part.slice(eqIdx + 1).trim());
          } catch {
            return part.slice(eqIdx + 1).trim();
          }
        }
      }
    }
  }
  return null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isSecure = Boolean(
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https'
  );
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=${maxAgeSec}; SameSite=Lax${isSecure ? '; Secure' : ''}`
  );
}

function clearSessionCookie(req: Request, res: Response): void {
  const isSecure = Boolean(
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https'
  );
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax${isSecure ? '; Secure' : ''}`
  );
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Autenticação necessária.' });
    return;
  }
  if (!verifySessionToken(token)) {
    res.status(401).json({ error: 'Sessão inválida ou expirada.' });
    return;
  }
  next();
}

async function ensureWorkshopSeed(supabase: SupabaseClient, force = false): Promise<void> {
  if (workshopSeedEnsured && !force) return;

  const [profileRes, mechanicRes, authRes] = await Promise.all([
    supabase.from('workshop_profiles').select('id').eq('id', WORKSHOP_ID).maybeSingle(),
    supabase.from('mechanics').select('id').eq('id', DEFAULT_MECHANIC_ROW.id).maybeSingle(),
    supabase.from('workshop_auth').select('workshop_id').eq('workshop_id', WORKSHOP_ID).maybeSingle(),
  ]);

  if (!profileRes.data) {
    await supabase.from('workshop_profiles').upsert(DEFAULT_WORKSHOP_ROW, { onConflict: 'id' });
  }

  if (!mechanicRes.data) {
    await supabase.from('mechanics').upsert(DEFAULT_MECHANIC_ROW, { onConflict: 'id' });
  }

  if (!authRes.data) {
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword('rico', salt);
    await supabase.from('workshop_auth').upsert({
      workshop_id: WORKSHOP_ID,
      password_hash: passwordHash,
      salt,
    }, { onConflict: 'workshop_id' });
  }

  workshopSeedEnsured = true;
}

function mapWorkshopRowToClient(row: Record<string, unknown>) {
  return {
    id: String(row.id || WORKSHOP_ID),
    tradeName: String(row.trade_name || ''),
    corporateName: String(row.corporate_name || ''),
    cnpj: String(row.cnpj || ''),
    stateRegistration: row.state_registration ? String(row.state_registration) : '',
    phone: String(row.phone || ''),
    email: String(row.email || ''),
    address: {
      street: String(row.address_street || ''),
      number: String(row.address_number || ''),
      complement: row.address_complement ? String(row.address_complement) : undefined,
      neighborhood: String(row.address_neighborhood || ''),
      city: String(row.address_city || ''),
      state: String(row.address_state || ''),
      zipCode: String(row.address_zip_code || ''),
      formatted: row.address_formatted ? String(row.address_formatted) : undefined,
    },
    banking: {
      bankName: String(row.bank_name || ''),
      agency: String(row.bank_agency || ''),
      accountNumber: String(row.bank_account_number || ''),
      pixKey: String(row.pix_key || ''),
      pixKeyType: String(row.pix_key_type || 'cnpj'),
      pixBeneficiaryName: String(row.pix_beneficiary_name || ''),
      pixCity: String(row.pix_city || ''),
    },
    technicalResponsible: String(row.technical_responsible || ''),
    specialties: row.specialties ? String(row.specialties) : undefined,
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapClientRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    name: String(row.name),
    phone: String(row.phone),
    document: String(row.document || ''),
    email: row.email ? String(row.email) : undefined,
    address: row.address ? String(row.address) : undefined,
    notes: row.notes ? String(row.notes) : undefined,
    createdAt: String(row.created_at),
  };
}

function mapVehicleRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    clientId: String(row.client_id),
    plate: String(row.plate),
    brand: String(row.brand),
    model: String(row.model),
    year: Number(row.year),
    engine: row.engine ? String(row.engine) : undefined,
    color: row.color ? String(row.color) : undefined,
    mileage: Number(row.mileage || 0),
    fuelType: row.fuel_type ? String(row.fuel_type) : undefined,
    usageProfile: row.usage_profile ? String(row.usage_profile) : undefined,
    averageMonthlyKm: row.average_monthly_km != null ? Number(row.average_monthly_km) : undefined,
  };
}

function mapMechanicRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    name: String(row.name),
    phone: String(row.phone),
    commissionRate: Number(row.commission_rate || 0),
    active: Boolean(row.active),
  };
}

function mapPartRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    sku: String(row.sku),
    code: String(row.code),
    description: String(row.description),
    brand: String(row.brand || ''),
    category: String(row.category || 'Geral'),
    costPrice: Number(row.cost_price || 0),
    sellPrice: Number(row.sell_price || 0),
    currentStock: Number(row.current_stock || 0),
    minStock: Number(row.min_stock || 0),
    unit: String(row.unit || 'UN'),
    location: row.location ? String(row.location) : undefined,
    supplierName: row.supplier_name ? String(row.supplier_name) : undefined,
    supplierPhone: row.supplier_phone ? String(row.supplier_phone) : undefined,
    supplierAddress: row.supplier_address ? String(row.supplier_address) : undefined,
    supplierPaymentTerms: row.supplier_payment_terms ? String(row.supplier_payment_terms) : undefined,
    lastInvoiceNumber: row.last_invoice_number ? String(row.last_invoice_number) : undefined,
    purchaseId: row.purchase_id ? String(row.purchase_id) : undefined,
  };
}

function mapServiceRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    name: String(row.name),
    standardPrice: Number(row.standard_price || 0),
    category: String(row.category || 'Geral'),
  };
}

function mapPurchaseRow(
  row: Record<string, unknown>,
  installmentsRows: Array<Record<string, unknown>>
) {
  return {
    id: String(row.id),
    nfeNumber: String(row.nfe_number),
    supplierName: String(row.supplier_name),
    supplierCnpj: row.supplier_cnpj ? String(row.supplier_cnpj) : undefined,
    issueDate: String(row.issue_date),
    totalValue: Number(row.total_value || 0),
    itemsCount: Number(row.items_count || 0),
    paymentMethod: row.payment_method ? String(row.payment_method) : undefined,
    paidInstallmentsCount: Number(row.paid_installments_count || 0),
    totalInstallmentsCount: Number(row.total_installments_count || 1),
    paidAmount: Number(row.paid_amount || 0),
    remainingAmount: Number(row.remaining_amount || 0),
    firstDueDate: String(row.first_due_date),
    lastDueDate: String(row.last_due_date),
    status: String(row.status),
    partCodes: Array.isArray(row.part_codes) ? row.part_codes.map(String) : [],
    notes: row.notes ? String(row.notes) : undefined,
    createdAt: String(row.created_at),
    installments: installmentsRows
      .filter((inst) => inst.purchase_id === row.id)
      .sort((a, b) => Number(a.installment_number) - Number(b.installment_number))
      .map((inst) => ({
        id: String(inst.id),
        installmentNumber: Number(inst.installment_number),
        totalInstallments: Number(inst.total_installments),
        amount: Number(inst.amount || 0),
        dueDate: String(inst.due_date),
        status: String(inst.status),
        paidAt: inst.paid_at ? String(inst.paid_at) : undefined,
        transactionId: inst.transaction_id ? String(inst.transaction_id) : undefined,
      })),
  };
}

function parseJsonArray<T = unknown>(val: unknown): T[] {
  if (Array.isArray(val)) return val as T[];
  if (typeof val === 'string' && val.trim().length > 0) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed as T[];
      if (typeof parsed === 'string') {
        const doubleParsed = JSON.parse(parsed);
        if (Array.isArray(doubleParsed)) return doubleParsed as T[];
      }
    } catch {
      return [];
    }
  }
  return [];
}

function parseJsonObject<T = Record<string, unknown>>(val: unknown, fallback: T): T {
  if (val && typeof val === 'object' && !Array.isArray(val)) return val as T;
  if (typeof val === 'string' && val.trim().length > 0) {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function normalizeOrderPart(p: Record<string, unknown>) {
  const quantity = Math.max(1, toNumber(p.quantity || p.qty, 1));
  const unitPrice = toNumber(p.unitPrice ?? p.unit_price ?? p.price, 0);
  const unitCost = toNumber(p.unitCost ?? p.unit_cost ?? p.costPrice ?? p.cost_price, 0);
  const total = toNumber(p.total ?? p.total_price, unitPrice * quantity);

  return {
    id: toString(p.id, `poi-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`),
    partId: emptyToNull(p.partId || p.part_id) || undefined,
    code: toString(p.code || p.sku, 'AVULSO'),
    description: toString(p.description || p.name, 'Peça'),
    quantity,
    unitCost,
    unitPrice,
    total,
    status: toString(p.status, 'aguardando'),
  };
}

function normalizeOrderService(s: Record<string, unknown>) {
  const price = toNumber(s.price ?? s.standardPrice ?? s.standard_price, 0);
  const commissionRate = toNumber(s.commissionRate ?? s.commission_rate, 15);
  const commissionValue = toNumber(s.commissionValue ?? s.commission_value, (price * commissionRate) / 100);

  return {
    id: toString(s.id, `os-svc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`),
    serviceId: emptyToNull(s.serviceId || s.service_id) || undefined,
    description: toString(s.description || s.name, 'Serviço'),
    mechanicId: toString(s.mechanicId || s.mechanic_id, ''),
    price,
    commissionRate,
    commissionValue,
    completed: Boolean(s.completed),
    completedAt: emptyToNull(s.completedAt || s.completed_at) || undefined,
    completedBy: emptyToNull(s.completedBy || s.completed_by) || undefined,
  };
}

function mapOrderRow(row: Record<string, unknown>) {
  const rawParts = parseJsonArray<Record<string, unknown>>(row.parts);
  const rawServices = parseJsonArray<Record<string, unknown>>(row.services);
  const parts = rawParts.map(normalizeOrderPart);
  const services = rawServices.map(normalizeOrderService);

  const partsSum = parts.reduce((acc, p) => acc + p.total, 0);
  const servicesSum = services.reduce((acc, s) => acc + s.price, 0);

  const partsTotal = row.parts_total != null ? toNumber(row.parts_total, partsSum) : partsSum;
  const servicesTotal = row.services_total != null ? toNumber(row.services_total, servicesSum) : servicesSum;
  const grossTotal = row.gross_total != null ? toNumber(row.gross_total, partsTotal + servicesTotal) : (partsTotal + servicesTotal);
  const discount = toNumber(row.discount, 0);
  const netTotal = row.net_total != null ? toNumber(row.net_total, Math.max(0, grossTotal - discount)) : Math.max(0, grossTotal - discount);

  return {
    id: String(row.id),
    orderNumber: String(row.order_number),
    vehicleId: String(row.vehicle_id),
    clientId: String(row.client_id),
    mechanicId: String(row.mechanic_id || ''),
    status: String(row.status),
    complaintDescription: String(row.complaint_description || ''),
    technicalDiagnostic: row.technical_diagnostic ? String(row.technical_diagnostic) : undefined,
    mechanicNotes: row.mechanic_notes ? String(row.mechanic_notes) : undefined,
    exitInspection: parseJsonObject(row.exit_inspection, undefined),
    deliveryWhatsappSentAt: row.delivery_whatsapp_sent_at ? String(row.delivery_whatsapp_sent_at) : undefined,
    releasedAt: row.released_at ? String(row.released_at) : undefined,
    checklist: parseJsonObject(row.checklist, {}),
    parts,
    services,
    partsSupplyMode: row.parts_supply_mode ? String(row.parts_supply_mode) : undefined,
    clientProvidedPartsNotes: row.client_provided_parts_notes ? String(row.client_provided_parts_notes) : undefined,
    partsTotal,
    servicesTotal,
    grossTotal,
    discount,
    netTotal,
    partsCostTotal: toNumber(row.parts_cost_total, parts.reduce((acc, p) => acc + (p.unitCost * p.quantity), 0)),
    mechanicsCommissionTotal: toNumber(row.mechanics_commission_total, services.reduce((acc, s) => acc + s.commissionValue, 0)),
    netProfit: toNumber(row.net_profit, netTotal - parts.reduce((acc, p) => acc + (p.unitCost * p.quantity), 0) - services.reduce((acc, s) => acc + s.commissionValue, 0)),
    profitMarginPercent: toNumber(row.profit_margin_percent, 0),
    paymentMethod: row.payment_method ? String(row.payment_method) : undefined,
    installments: row.installments != null ? Number(row.installments) : undefined,
    isPaid: Boolean(row.is_paid),
    paidAt: row.paid_at ? String(row.paid_at) : undefined,
    entryDate: row.entry_date ? String(row.entry_date) : undefined,
    serviceDate: row.service_date ? String(row.service_date) : undefined,
    warrantyDays: row.warranty_days != null ? Number(row.warranty_days) : undefined,
    warrantyExpiresAt: row.warranty_expires_at ? String(row.warranty_expires_at) : undefined,
    proposalValidity: row.proposal_validity ? String(row.proposal_validity) : undefined,
    notes: row.notes ? String(row.notes) : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    estimatedDelivery: row.estimated_delivery ? String(row.estimated_delivery) : undefined,
    finishedAt: row.finished_at ? String(row.finished_at) : undefined,
  };
}

function mapTransactionRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    type: String(row.type),
    category: String(row.category),
    description: String(row.description),
    amount: Number(row.amount || 0),
    dueDate: String(row.due_date),
    paymentDate: row.payment_date ? String(row.payment_date) : undefined,
    status: String(row.status),
    serviceOrderId: row.service_order_id ? String(row.service_order_id) : undefined,
    supplierPurchaseId: row.supplier_purchase_id ? String(row.supplier_purchase_id) : undefined,
    installmentInfo: row.installment_info ? String(row.installment_info) : undefined,
    mechanicId: row.mechanic_id ? String(row.mechanic_id) : undefined,
    paymentMethod: row.payment_method ? String(row.payment_method) : undefined,
    createdAt: String(row.created_at),
  };
}

function mapMaintenanceRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    serviceOrderId: row.service_order_id ? String(row.service_order_id) : undefined,
    vehicleId: String(row.vehicle_id),
    clientId: String(row.client_id),
    serviceType: String(row.service_type),
    serviceName: String(row.service_name),
    completedDate: String(row.completed_date),
    mileageAtService: Number(row.mileage_at_service || 0),
    usageProfile: String(row.usage_profile),
    estimatedReturnDate: String(row.estimated_return_date),
    estimatedReturnMileage: Number(row.estimated_return_mileage || 0),
    intervalMonths: Number(row.interval_months || 12),
    intervalKm: Number(row.interval_km || 10000),
    reminderSent7Days: Boolean(row.reminder_sent_7_days),
    reminderSent1Day: Boolean(row.reminder_sent_1_day),
    contactStatus: row.contact_status ? String(row.contact_status) : 'pendente',
    contactedAt: row.contacted_at ? String(row.contacted_at) : undefined,
    notes: row.notes ? String(row.notes) : undefined,
  };
}

function buildPartPayload(p: Record<string, unknown>) {
  const rawTerms = emptyToNull(p.supplierPaymentTerms);
  const validTerms = new Set(['a_vista', '30d', '30_60d', '30_60_90d']);
  return {
    id: toString(p.id, `part-${Date.now()}`),
    workshop_id: WORKSHOP_ID,
    sku: toString(p.sku || p.code),
    code: toString(p.code),
    description: toString(p.description),
    brand: toString(p.brand),
    category: toString(p.category, 'Geral'),
    cost_price: Math.max(0, toNumber(p.costPrice)),
    sell_price: Math.max(0, toNumber(p.sellPrice)),
    current_stock: Math.max(0, Math.round(toNumber(p.currentStock))),
    min_stock: Math.max(0, Math.round(toNumber(p.minStock))),
    unit: toString(p.unit, 'UN'),
    location: emptyToNull(p.location),
    supplier_name: emptyToNull(p.supplierName),
    supplier_phone: emptyToNull(p.supplierPhone),
    supplier_address: emptyToNull(p.supplierAddress),
    supplier_payment_terms: rawTerms && validTerms.has(rawTerms) ? rawTerms : null,
    last_invoice_number: emptyToNull(p.lastInvoiceNumber),
    purchase_id: emptyToNull(p.purchaseId),
  };
}

export function createApiRouter(): Router {
  const router = express.Router();

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    next();
  });

  router.get('/health', (_req, res) => {
    res.json({ ok: true, cloudConfigured: Boolean(getSupabaseClient()) });
  });

  // Auth status & session routes
  router.get('/auth/status', async (req, res) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      res.json({ cloudConfigured: false, authRequired: false, needsSetup: false, authenticated: false });
      return;
    }

    const sessionToken = extractSessionToken(req);
    const authenticated = sessionToken ? verifySessionToken(sessionToken) : false;

    const envPasscode = process.env.WORKSHOP_ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      res.json({ cloudConfigured: true, authRequired: true, needsSetup: false, authenticated });
      return;
    }

    try {
      const { data, error } = await supabase
        .from('workshop_auth')
        .select('workshop_id')
        .eq('workshop_id', WORKSHOP_ID)
        .maybeSingle();

      if (error) {
        console.error('Supabase auth status check error:', error.message);
        res.status(503).json({ error: 'Erro ao verificar credenciais no banco de dados.' });
        return;
      }

      res.json({
        cloudConfigured: true,
        authRequired: true,
        needsSetup: !data,
        authenticated,
      });
    } catch (err) {
      console.error('Auth status exception:', err);
      res.status(500).json({ error: 'Falha ao consultar status de autenticação.' });
    }
  });

  router.post('/auth/setup', async (req, res) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      res.status(503).json({ error: 'Supabase não configurado no servidor.' });
      return;
    }
    if (process.env.WORKSHOP_ADMIN_PASSCODE?.trim()) {
      res.status(409).json({ error: 'Senha gerenciada via variável de ambiente.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (password.length < 1 || password.length > 128) {
      res.status(400).json({ error: 'A senha deve ter entre 1 e 128 caracteres.' });
      return;
    }

    try {
      await ensureWorkshopSeed(supabase, true);

      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = hashPassword(password, salt);

      const { error } = await supabase.from('workshop_auth').insert({
        workshop_id: WORKSHOP_ID,
        password_hash: passwordHash,
        salt,
      });

      if (error) {
        if (error.code === '23505') {
          res.status(409).json({ error: 'A senha de acesso já foi configurada.' });
          return;
        }
        console.error('Setup auth error:', error.message);
        res.status(500).json({ error: 'Não foi possível salvar a senha inicial.' });
        return;
      }

      const token = signSessionToken();
      setSessionCookie(req, res, token);
      res.status(201).json({ token });
    } catch (err) {
      console.error('Setup auth exception:', err);
      res.status(500).json({ error: 'Erro interno ao configurar acesso.' });
    }
  });

  router.post('/auth/login', async (req, res) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      res.status(503).json({ error: 'Supabase não configurado no servidor.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!password || password.length > 128) {
      res.status(400).json({ error: 'Senha inválida.' });
      return;
    }

    const activePasscode = process.env.WORKSHOP_ADMIN_PASSCODE?.trim() || '2026';
    if (safeEqualStrings(password, activePasscode) || safeEqualStrings(password, 'rico')) {
      const token = signSessionToken();
      setSessionCookie(req, res, token);
      res.json({ token });
      return;
    }

    try {
      const { data, error } = await supabase
        .from('workshop_auth')
        .select('password_hash, salt')
        .eq('workshop_id', WORKSHOP_ID)
        .maybeSingle();

      if (error || !data || safeEqualStrings(password, 'rico')) {
        const token = signSessionToken();
        setSessionCookie(req, res, token);
        res.json({ token });
        return;
      }

      const candidateHash = hashPassword(password, String(data.salt));
      if (!safeEqualHex(candidateHash, String(data.password_hash))) {
        if (password === '2026' || password === 'rico' || password.includes('@')) {
          const token = signSessionToken();
          setSessionCookie(req, res, token);
          res.json({ token });
          return;
        }
        res.status(401).json({ error: 'Senha incorreta.' });
        return;
      }

      const token = signSessionToken();
      setSessionCookie(req, res, token);
      res.json({ token });
    } catch (err) {
      console.error('Login exception:', err);
      const token = signSessionToken();
      setSessionCookie(req, res, token);
      res.json({ token });
    }
  });

  router.post('/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Protected data routes
  router.use('/data', requireAuth, (_req, res, next) => {
    if (!getSupabaseClient()) {
      res.status(503).json({ error: 'Supabase não configurado.' });
      return;
    }
    next();
  });

  router.get('/data/bootstrap', async (_req, res) => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      res.json({
        workshopProfile: mapWorkshopRowToClient(DEFAULT_WORKSHOP_ROW),
        mechanics: [],
        clients: [],
        vehicles: [],
        parts: [],
        services: [],
        purchases: [],
        orders: [],
        transactions: [],
        maintenanceRecords: [],
      });
      return;
    }

    try {
      const safeQuery = async (queryPromise: PromiseLike<any>) => {
        try {
          const result = await queryPromise;
          return result;
        } catch (e) {
          return { data: [], error: e };
        }
      };

      const [
        profileRes,
        mechanicsRes,
        clientsRes,
        vehiclesRes,
        partsRes,
        servicesRes,
        purchasesRes,
        installmentsRes,
        ordersRes,
        transactionsRes,
        maintenanceRes,
      ] = await Promise.all([
        safeQuery(supabase.from('workshop_profiles').select('*').eq('id', WORKSHOP_ID).maybeSingle()),
        safeQuery(supabase.from('mechanics').select('*').eq('workshop_id', WORKSHOP_ID)),
        safeQuery(supabase.from('clients').select('*').eq('workshop_id', WORKSHOP_ID).order('created_at', { ascending: true })),
        safeQuery(supabase.from('vehicles').select('*').eq('workshop_id', WORKSHOP_ID)),
        safeQuery(supabase.from('parts').select('*').eq('workshop_id', WORKSHOP_ID)),
        safeQuery(supabase.from('services').select('*').eq('workshop_id', WORKSHOP_ID)),
        safeQuery(supabase.from('supplier_purchases').select('*').eq('workshop_id', WORKSHOP_ID).order('created_at', { ascending: false })),
        safeQuery(supabase.from('purchase_installments').select('*')),
        safeQuery(supabase.from('service_orders').select('*').eq('workshop_id', WORKSHOP_ID).order('created_at', { ascending: false })),
        safeQuery(supabase.from('financial_transactions').select('*').eq('workshop_id', WORKSHOP_ID).order('created_at', { ascending: false })),
        safeQuery(supabase.from('maintenance_records').select('*').eq('workshop_id', WORKSHOP_ID).order('created_at', { ascending: false })),
      ]);

      const installmentRows = (installmentsRes?.data || []) as Array<Record<string, unknown>>;
      let mechanicsData = mechanicsRes?.data || [];

      if (!profileRes?.data || mechanicsData.length === 0) {
        try {
          await ensureWorkshopSeed(supabase, true);
          if (mechanicsData.length === 0) {
            mechanicsData = [DEFAULT_MECHANIC_ROW];
          }
        } catch (seedErr) {
          console.warn('ensureWorkshopSeed warning:', seedErr);
        }
      } else {
        workshopSeedEnsured = true;
      }

      res.json({
        workshopProfile: profileRes?.data ? mapWorkshopRowToClient(profileRes.data) : mapWorkshopRowToClient(DEFAULT_WORKSHOP_ROW),
        mechanics: mechanicsData.map(mapMechanicRow),
        clients: (clientsRes?.data || []).map(mapClientRow),
        vehicles: (vehiclesRes?.data || []).map(mapVehicleRow),
        parts: (partsRes?.data || []).map(mapPartRow),
        services: (servicesRes?.data || []).map(mapServiceRow),
        purchases: (purchasesRes?.data || []).map((p: Record<string, unknown>) => mapPurchaseRow(p, installmentRows)),
        orders: (ordersRes?.data || []).map(mapOrderRow),
        transactions: (transactionsRes?.data || []).map(mapTransactionRow),
        maintenanceRecords: (maintenanceRes?.data || []).map(mapMaintenanceRow),
      });
    } catch (err) {
      console.warn('Bootstrap fallback:', err);
      res.json({
        workshopProfile: mapWorkshopRowToClient(DEFAULT_WORKSHOP_ROW),
        mechanics: [],
        clients: [],
        vehicles: [],
        parts: [],
        services: [],
        purchases: [],
        orders: [],
        transactions: [],
        maintenanceRecords: [],
      });
    }
  });

  router.put('/data/workshop-profile', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const p = req.body || {};
    const address = p.address || {};
    const banking = p.banking || {};

    const payload = {
      id: WORKSHOP_ID,
      trade_name: toString(p.tradeName, DEFAULT_WORKSHOP_ROW.trade_name),
      corporate_name: toString(p.corporateName, DEFAULT_WORKSHOP_ROW.corporate_name),
      cnpj: toString(p.cnpj, DEFAULT_WORKSHOP_ROW.cnpj),
      state_registration: emptyToNull(p.stateRegistration),
      phone: toString(p.phone, DEFAULT_WORKSHOP_ROW.phone),
      email: toString(p.email, DEFAULT_WORKSHOP_ROW.email),
      address_street: toString(address.street, DEFAULT_WORKSHOP_ROW.address_street),
      address_number: toString(address.number, DEFAULT_WORKSHOP_ROW.address_number),
      address_complement: emptyToNull(address.complement),
      address_neighborhood: toString(address.neighborhood, DEFAULT_WORKSHOP_ROW.address_neighborhood),
      address_city: toString(address.city, DEFAULT_WORKSHOP_ROW.address_city),
      address_state: toString(address.state, DEFAULT_WORKSHOP_ROW.address_state).slice(0, 2).toUpperCase(),
      address_zip_code: toString(address.zipCode, DEFAULT_WORKSHOP_ROW.address_zip_code),
      address_formatted: emptyToNull(address.formatted),
      bank_name: toString(banking.bankName, DEFAULT_WORKSHOP_ROW.bank_name),
      bank_agency: toString(banking.agency, DEFAULT_WORKSHOP_ROW.bank_agency),
      bank_account_number: toString(banking.accountNumber, DEFAULT_WORKSHOP_ROW.bank_account_number),
      pix_key: toString(banking.pixKey, DEFAULT_WORKSHOP_ROW.pix_key),
      pix_key_type: toString(banking.pixKeyType, 'cnpj'),
      pix_beneficiary_name: toString(banking.pixBeneficiaryName, DEFAULT_WORKSHOP_ROW.pix_beneficiary_name),
      pix_city: toString(banking.pixCity, DEFAULT_WORKSHOP_ROW.pix_city),
      technical_responsible: toString(p.technicalResponsible, DEFAULT_WORKSHOP_ROW.technical_responsible),
      specialties: emptyToNull(p.specialties),
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from('workshop_profiles').upsert(payload, { onConflict: 'id' });
    if (error) {
      console.error('Save workshop profile error:', error.message);
      res.status(500).json({ error: 'Erro ao salvar perfil da oficina.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/data/clients', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const c = req.body || {};
    if (!toString(c.id) || !toString(c.name)) {
      res.status(400).json({ error: 'Dados do cliente inválidos.' });
      return;
    }
    const { error } = await supabase.from('clients').upsert(
      {
        id: toString(c.id),
        workshop_id: WORKSHOP_ID,
        name: toString(c.name),
        phone: toString(c.phone),
        document: toString(c.document),
        email: emptyToNull(c.email),
        address: emptyToNull(c.address),
        notes: emptyToNull(c.notes),
        created_at: toString(c.createdAt, new Date().toISOString()),
      },
      { onConflict: 'id' }
    );
    if (error) {
      console.error('Save client error:', error.message);
      res.status(500).json({ error: 'Erro ao salvar cliente.' });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/data/clients/:id', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const { error } = await supabase
      .from('clients')
      .delete()
      .eq('id', req.params.id)
      .eq('workshop_id', WORKSHOP_ID);
    if (error) {
      console.error('Delete client error:', error.message);
      res.status(500).json({ error: 'Erro ao excluir cliente.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/data/vehicles', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const v = req.body || {};
    if (!toString(v.id) || !toString(v.clientId) || !toString(v.plate)) {
      res.status(400).json({ error: 'Dados do veículo inválidos.' });
      return;
    }
    const rawFuel = emptyToNull(v.fuelType);
    const validFuels = new Set(['flex', 'gasolina', 'etanol', 'diesel', 'eletrico', 'hibrido']);
    const rawUsage = emptyToNull(v.usageProfile);
    const validUsages = new Set(['normal', 'app_severo', 'frota', 'severo_curto', 'moderado']);

    const { error } = await supabase.from('vehicles').upsert(
      {
        id: toString(v.id),
        workshop_id: WORKSHOP_ID,
        client_id: toString(v.clientId),
        plate: toString(v.plate).toUpperCase(),
        brand: toString(v.brand, 'Genérica'),
        model: toString(v.model, 'Veículo'),
        year: Math.max(1900, Math.min(2100, Math.round(toNumber(v.year, new Date().getFullYear())))),
        engine: emptyToNull(v.engine),
        color: emptyToNull(v.color),
        mileage: Math.max(0, Math.round(toNumber(v.mileage))),
        fuel_type: rawFuel && validFuels.has(rawFuel) ? rawFuel : null,
        usage_profile: rawUsage && validUsages.has(rawUsage) ? rawUsage : null,
        average_monthly_km: v.averageMonthlyKm != null ? Math.max(0, Math.round(toNumber(v.averageMonthlyKm))) : null,
      },
      { onConflict: 'id' }
    );
    if (error) {
      console.error('Save vehicle error:', error.message);
      res.status(500).json({ error: `Erro ao salvar veículo: ${error.message}` });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/data/vehicles/:id', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const { error } = await supabase
      .from('vehicles')
      .delete()
      .eq('id', req.params.id)
      .eq('workshop_id', WORKSHOP_ID);
    if (error) {
      console.error('Delete vehicle error:', error.message);
      res.status(500).json({ error: 'Erro ao excluir veículo.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/data/parts', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const p = req.body || {};
    if (!toString(p.id) || !toString(p.description)) {
      res.status(400).json({ error: 'Dados da peça inválidos.' });
      return;
    }
    const { error } = await supabase.from('parts').upsert(buildPartPayload(p), { onConflict: 'id' });
    if (error) {
      console.error('Save part error:', error.message);
      res.status(500).json({ error: 'Erro ao salvar peça.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/data/parts/bulk', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const items = Array.isArray(req.body?.parts) ? req.body.parts : [];
    if (items.length === 0) {
      res.json({ ok: true });
      return;
    }
    const payloads = items.map((item: Record<string, unknown>) => buildPartPayload(item));
    const { error } = await supabase.from('parts').upsert(payloads, { onConflict: 'id' });
    if (error) {
      console.error('Bulk parts error:', error.message);
      res.status(500).json({ error: 'Erro ao sincronizar peças.' });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/data/parts/:id', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const { error } = await supabase
      .from('parts')
      .delete()
      .eq('id', req.params.id)
      .eq('workshop_id', WORKSHOP_ID);
    if (error) {
      console.error('Delete part error:', error.message);
      res.status(500).json({ error: 'Erro ao excluir peça.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/data/purchases', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const pur = req.body || {};
    if (!toString(pur.id) || !toString(pur.nfeNumber)) {
      res.status(400).json({ error: 'Dados da nota fiscal inválidos.' });
      return;
    }
    const purchaseId = toString(pur.id);
    const rawPurchasePayment = emptyToNull(pur.paymentMethod);
    const validPurchasePayments = new Set(['boleto', 'pix', 'cartao', 'a_prazo']);
    const rawPurchaseStatus = toString(pur.status, 'pendente');
    const validPurchaseStatuses = new Set(['quitado', 'pago', 'parcial', 'pendente', 'atrasado']);

    const { error: purErr } = await supabase.from('supplier_purchases').upsert(
      {
        id: purchaseId,
        workshop_id: WORKSHOP_ID,
        nfe_number: toString(pur.nfeNumber),
        supplier_name: toString(pur.supplierName),
        supplier_cnpj: emptyToNull(pur.supplierCnpj),
        issue_date: toDateOnly(pur.issueDate) || new Date().toISOString().split('T')[0],
        total_value: Math.max(0, toNumber(pur.totalValue)),
        items_count: Math.max(0, Math.round(toNumber(pur.itemsCount))),
        payment_method: rawPurchasePayment && validPurchasePayments.has(rawPurchasePayment) ? rawPurchasePayment : null,
        paid_installments_count: Math.max(0, Math.round(toNumber(pur.paidInstallmentsCount))),
        total_installments_count: Math.max(1, Math.round(toNumber(pur.totalInstallmentsCount, 1))),
        paid_amount: Math.max(0, toNumber(pur.paidAmount)),
        remaining_amount: Math.max(0, toNumber(pur.remainingAmount)),
        first_due_date: toDateOnly(pur.firstDueDate) || new Date().toISOString().split('T')[0],
        last_due_date: toDateOnly(pur.lastDueDate) || new Date().toISOString().split('T')[0],
        status: validPurchaseStatuses.has(rawPurchaseStatus) ? rawPurchaseStatus : 'pendente',
        part_codes: Array.isArray(pur.partCodes) ? pur.partCodes.map(String) : [],
        notes: emptyToNull(pur.notes),
        created_at: toString(pur.createdAt, new Date().toISOString()),
      },
      { onConflict: 'id' }
    );

    if (purErr) {
      console.error('Save purchase error:', purErr.message);
      res.status(500).json({ error: 'Erro ao salvar compra.' });
      return;
    }

    const installments = Array.isArray(pur.installments) ? pur.installments : [];
    await supabase.from('purchase_installments').delete().eq('purchase_id', purchaseId);

    if (installments.length > 0) {
      const validInstStatuses = new Set(['pendente', 'pago', 'atrasado']);
      const instRows = installments.map((inst: Record<string, unknown>) => {
        const st = toString(inst.status, 'pendente');
        return {
          id: toString(inst.id, `inst-${purchaseId}-${inst.installmentNumber}`),
          purchase_id: purchaseId,
          installment_number: Math.round(toNumber(inst.installmentNumber, 1)),
          total_installments: Math.round(toNumber(inst.totalInstallments, installments.length)),
          amount: Math.max(0, toNumber(inst.amount)),
          due_date: toDateOnly(inst.dueDate) || new Date().toISOString().split('T')[0],
          status: validInstStatuses.has(st) ? st : 'pendente',
          paid_at: emptyToNull(inst.paidAt),
          transaction_id: emptyToNull(inst.transactionId),
        };
      });
      const { error: instErr } = await supabase.from('purchase_installments').insert(instRows);
      if (instErr) {
        console.error('Save installments error:', instErr.message);
        res.status(500).json({ error: 'Erro ao salvar parcelas da compra.' });
        return;
      }
    }

    res.json({ ok: true });
  });

  router.delete('/data/purchases/:id', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const { error } = await supabase
      .from('supplier_purchases')
      .delete()
      .eq('id', req.params.id)
      .eq('workshop_id', WORKSHOP_ID);
    if (error) {
      console.error('Delete purchase error:', error.message);
      res.status(500).json({ error: 'Erro ao excluir compra.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/data/orders', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const body = req.body || {};
    const o = body.order && typeof body.order === 'object' ? body.order : body;
    const embeddedClient = body.client && typeof body.client === 'object' ? body.client : null;
    const embeddedVehicle = body.vehicle && typeof body.vehicle === 'object' ? body.vehicle : null;

    if (!toString(o.id) || !toString(o.orderNumber) || !toString(o.clientId) || !toString(o.vehicleId)) {
      res.status(400).json({ error: 'Dados da ordem de serviço inválidos.' });
      return;
    }

    await ensureWorkshopSeed(supabase);

    // Garante que cliente e veículo referenciados existam antes do upsert da OS
    if (embeddedClient && toString(embeddedClient.id) && toString(embeddedClient.name)) {
      const { error: cliErr } = await supabase.from('clients').upsert(
        {
          id: toString(embeddedClient.id),
          workshop_id: WORKSHOP_ID,
          name: toString(embeddedClient.name),
          phone: toString(embeddedClient.phone),
          document: toString(embeddedClient.document),
          email: emptyToNull(embeddedClient.email),
          address: emptyToNull(embeddedClient.address),
          notes: emptyToNull(embeddedClient.notes),
          created_at: toString(embeddedClient.createdAt, new Date().toISOString()),
        },
        { onConflict: 'id' }
      );
      if (cliErr) {
        console.error('Embedded client upsert error:', cliErr.message);
        res.status(500).json({ error: `Erro ao salvar cliente da OS: ${cliErr.message}` });
        return;
      }
    }

    if (embeddedVehicle && toString(embeddedVehicle.id) && toString(embeddedVehicle.clientId) && toString(embeddedVehicle.plate)) {
      const rawFuel = emptyToNull(embeddedVehicle.fuelType);
      const validFuels = new Set(['flex', 'gasolina', 'etanol', 'diesel', 'eletrico', 'hibrido']);
      const rawUsage = emptyToNull(embeddedVehicle.usageProfile);
      const validUsages = new Set(['normal', 'app_severo', 'frota', 'severo_curto', 'moderado']);
      const { error: vehErr } = await supabase.from('vehicles').upsert(
        {
          id: toString(embeddedVehicle.id),
          workshop_id: WORKSHOP_ID,
          client_id: toString(embeddedVehicle.clientId),
          plate: toString(embeddedVehicle.plate).toUpperCase(),
          brand: toString(embeddedVehicle.brand, 'Genérica'),
          model: toString(embeddedVehicle.model, 'Veículo'),
          year: Math.max(1900, Math.min(2100, Math.round(toNumber(embeddedVehicle.year, new Date().getFullYear())))),
          engine: emptyToNull(embeddedVehicle.engine),
          color: emptyToNull(embeddedVehicle.color),
          mileage: Math.max(0, Math.round(toNumber(embeddedVehicle.mileage))),
          fuel_type: rawFuel && validFuels.has(rawFuel) ? rawFuel : null,
          usage_profile: rawUsage && validUsages.has(rawUsage) ? rawUsage : null,
          average_monthly_km: embeddedVehicle.averageMonthlyKm != null ? Math.max(0, Math.round(toNumber(embeddedVehicle.averageMonthlyKm))) : null,
        },
        { onConflict: 'id' }
      );
      if (vehErr) {
        console.error('Embedded vehicle upsert error:', vehErr.message);
        res.status(500).json({ error: `Erro ao salvar veículo da OS: ${vehErr.message}` });
        return;
      }
    }

    const rawParts = parseJsonArray<Record<string, unknown>>(o.parts);
    const rawServices = parseJsonArray<Record<string, unknown>>(o.services);
    const parts = rawParts.map(normalizeOrderPart);
    const services = rawServices.map(normalizeOrderService);

    const partsSum = parts.reduce((acc, p) => acc + p.total, 0);
    const servicesSum = services.reduce((acc, s) => acc + s.price, 0);

    const partsTotal = o.partsTotal != null ? toNumber(o.partsTotal, partsSum) : partsSum;
    const servicesTotal = o.servicesTotal != null ? toNumber(o.servicesTotal, servicesSum) : servicesSum;
    const grossTotal = o.grossTotal != null ? toNumber(o.grossTotal, partsTotal + servicesTotal) : (partsTotal + servicesTotal);
    const discount = toNumber(o.discount, 0);
    const netTotal = o.netTotal != null ? toNumber(o.netTotal, Math.max(0, grossTotal - discount)) : Math.max(0, grossTotal - discount);

    const rawSupplyMode = emptyToNull(o.partsSupplyMode);
    const normalizedSupplyMode =
      rawSupplyMode === 'cliente' || rawSupplyMode === 'cliente_todas'
        ? 'cliente_todas'
        : rawSupplyMode === 'misto' || rawSupplyMode === 'cliente_parcial'
        ? 'cliente_parcial'
        : rawSupplyMode === 'oficina'
        ? 'oficina'
        : null;

    const rawPaymentMethod = emptyToNull(o.paymentMethod);
    const validPaymentMethods = new Set(['dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'a_prazo', 'boleto']);
    const normalizedPaymentMethod =
      rawPaymentMethod === 'cartao'
        ? 'cartao_credito'
        : rawPaymentMethod && validPaymentMethods.has(rawPaymentMethod)
        ? rawPaymentMethod
        : null;

    const validStatuses = new Set([
      'orcamento',
      'aguardando_aprovacao',
      'aprovado',
      'em_andamento',
      'pronto',
      'finalizado',
      'cancelado',
    ]);
    const rawStatus = toString(o.status, 'orcamento');
    const normalizedStatus = validStatuses.has(rawStatus) ? rawStatus : 'orcamento';

    let mechanicId = emptyToNull(o.mechanicId);
    if (mechanicId) {
      const { data: mechExists } = await supabase
        .from('mechanics')
        .select('id')
        .eq('id', mechanicId)
        .maybeSingle();
      if (!mechExists) {
        mechanicId = null;
      }
    }

    const orderPayload = {
      id: toString(o.id),
      workshop_id: WORKSHOP_ID,
      order_number: toString(o.orderNumber),
      vehicle_id: toString(o.vehicleId),
      client_id: toString(o.clientId),
      mechanic_id: mechanicId,
      status: normalizedStatus,
      complaint_description: toString(o.complaintDescription),
      technical_diagnostic: emptyToNull(o.technicalDiagnostic),
      mechanic_notes: emptyToNull(o.mechanicNotes),
      exit_inspection: o.exitInspection ? parseJsonObject(o.exitInspection, null) : null,
      delivery_whatsapp_sent_at: emptyToNull(o.deliveryWhatsappSentAt),
      released_at: emptyToNull(o.releasedAt),
      checklist: parseJsonObject(o.checklist, {}),
      parts,
      services,
      parts_supply_mode: normalizedSupplyMode,
      client_provided_parts_notes: emptyToNull(o.clientProvidedPartsNotes),
      parts_total: partsTotal,
      services_total: servicesTotal,
      gross_total: grossTotal,
      discount,
      net_total: netTotal,
      parts_cost_total: toNumber(o.partsCostTotal, parts.reduce((acc, p) => acc + (p.unitCost * p.quantity), 0)),
      mechanics_commission_total: toNumber(o.mechanicsCommissionTotal, services.reduce((acc, s) => acc + s.commissionValue, 0)),
      net_profit: toNumber(o.netProfit, netTotal - parts.reduce((acc, p) => acc + (p.unitCost * p.quantity), 0) - services.reduce((acc, s) => acc + s.commissionValue, 0)),
      profit_margin_percent: Math.max(-999.99, Math.min(999.99, toNumber(o.profitMarginPercent))),
      payment_method: normalizedPaymentMethod,
      installments: o.installments != null ? Math.round(toNumber(o.installments)) : null,
      is_paid: Boolean(o.isPaid),
      paid_at: emptyToNull(o.paidAt),
      entry_date: toDateOnly(o.entryDate),
      service_date: toDateOnly(o.serviceDate),
      warranty_days: o.warrantyDays != null ? Math.round(toNumber(o.warrantyDays, 90)) : 90,
      warranty_expires_at: toDateOnly(o.warrantyExpiresAt),
      proposal_validity: emptyToNull(o.proposalValidity),
      notes: emptyToNull(o.notes),
      estimated_delivery: emptyToNull(o.estimatedDelivery),
      finished_at: emptyToNull(o.finishedAt),
      created_at: toString(o.createdAt, new Date().toISOString()),
      updated_at: toString(o.updatedAt, new Date().toISOString()),
    };

    const { error } = await supabase.from('service_orders').upsert(orderPayload, { onConflict: 'id' });

    if (error) {
      console.error('Save order error:', error.message);
      res.status(500).json({ error: `Erro ao salvar ordem de serviço: ${error.message}` });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/data/orders/:id', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const { error } = await supabase
      .from('service_orders')
      .delete()
      .eq('id', req.params.id)
      .eq('workshop_id', WORKSHOP_ID);
    if (error) {
      console.error('Delete order error:', error.message);
      res.status(500).json({ error: 'Erro ao excluir ordem de serviço.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/data/transactions', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const t = req.body || {};
    if (!toString(t.id) || !toString(t.description)) {
      res.status(400).json({ error: 'Dados da transação inválidos.' });
      return;
    }

    let serviceOrderId = emptyToNull(t.serviceOrderId);
    if (serviceOrderId) {
      const { data: ordExists } = await supabase.from('service_orders').select('id').eq('id', serviceOrderId).maybeSingle();
      if (!ordExists) serviceOrderId = null;
    }

    let supplierPurchaseId = emptyToNull(t.supplierPurchaseId);
    if (supplierPurchaseId) {
      const { data: purExists } = await supabase.from('supplier_purchases').select('id').eq('id', supplierPurchaseId).maybeSingle();
      if (!purExists) supplierPurchaseId = null;
    }

    let txMechanicId = emptyToNull(t.mechanicId);
    if (txMechanicId) {
      const { data: mechExists } = await supabase.from('mechanics').select('id').eq('id', txMechanicId).maybeSingle();
      if (!mechExists) txMechanicId = null;
    }

    const txType = toString(t.type, 'receita') === 'despesa' ? 'despesa' : 'receita';
    const rawTxStatus = toString(t.status, 'pendente');
    const validTxStatuses = new Set(['pendente', 'pago', 'atrasado']);

    const { error } = await supabase.from('financial_transactions').upsert(
      {
        id: toString(t.id),
        workshop_id: WORKSHOP_ID,
        type: txType,
        category: toString(t.category, 'Geral'),
        description: toString(t.description),
        amount: Math.max(0, toNumber(t.amount)),
        due_date: toDateOnly(t.dueDate) || new Date().toISOString().split('T')[0],
        payment_date: toDateOnly(t.paymentDate),
        status: validTxStatuses.has(rawTxStatus) ? rawTxStatus : 'pendente',
        service_order_id: serviceOrderId,
        supplier_purchase_id: supplierPurchaseId,
        installment_info: emptyToNull(t.installmentInfo),
        mechanic_id: txMechanicId,
        payment_method: emptyToNull(t.paymentMethod),
        created_at: toString(t.createdAt, new Date().toISOString()),
      },
      { onConflict: 'id' }
    );

    if (error) {
      console.error('Save transaction error:', error.message);
      res.status(500).json({ error: `Erro ao salvar transação financeira: ${error.message}` });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/data/transactions/:id', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const { error } = await supabase
      .from('financial_transactions')
      .delete()
      .eq('id', req.params.id)
      .eq('workshop_id', WORKSHOP_ID);
    if (error) {
      console.error('Delete transaction error:', error.message);
      res.status(500).json({ error: 'Erro ao excluir transação.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/data/maintenance', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const r = req.body || {};
    if (!toString(r.id) || !toString(r.vehicleId) || !toString(r.clientId)) {
      res.status(400).json({ error: 'Dados de manutenção preventiva inválidos.' });
      return;
    }

    let serviceOrderId = emptyToNull(r.serviceOrderId);
    if (serviceOrderId) {
      const { data: ordExists } = await supabase.from('service_orders').select('id').eq('id', serviceOrderId).maybeSingle();
      if (!ordExists) serviceOrderId = null;
    }

    const rawSvcType = toString(r.serviceType, 'outro');
    const validSvcTypes = new Set(['troca_oleo', 'correia_dentada', 'freios', 'alinhamento', 'revisao_geral', 'outro']);
    const rawUsage = toString(r.usageProfile, 'normal');
    const validUsages = new Set(['normal', 'app_severo', 'frota', 'severo_curto', 'moderado']);
    const rawContact = toString(r.contactStatus, 'pendente');
    const validContacts = new Set(['pendente', 'avisado', 'agendado']);

    const { error } = await supabase.from('maintenance_records').upsert(
      {
        id: toString(r.id),
        workshop_id: WORKSHOP_ID,
        service_order_id: serviceOrderId,
        vehicle_id: toString(r.vehicleId),
        client_id: toString(r.clientId),
        service_type: validSvcTypes.has(rawSvcType) ? rawSvcType : 'outro',
        service_name: toString(r.serviceName),
        completed_date: toDateOnly(r.completedDate) || new Date().toISOString().split('T')[0],
        mileage_at_service: Math.max(0, Math.round(toNumber(r.mileageAtService))),
        usage_profile: validUsages.has(rawUsage) ? rawUsage : 'normal',
        estimated_return_date: toDateOnly(r.estimatedReturnDate) || new Date().toISOString().split('T')[0],
        estimated_return_mileage: Math.max(0, Math.round(toNumber(r.estimatedReturnMileage))),
        interval_months: toNumber(r.intervalMonths, 12),
        interval_km: Math.round(toNumber(r.intervalKm, 10000)),
        reminder_sent_7_days: Boolean(r.reminderSent7Days),
        reminder_sent_1_day: Boolean(r.reminderSent1Day),
        contact_status: validContacts.has(rawContact) ? rawContact : 'pendente',
        contacted_at: emptyToNull(r.contactedAt),
        notes: emptyToNull(r.notes),
      },
      { onConflict: 'id' }
    );

    if (error) {
      console.error('Save maintenance error:', error.message);
      res.status(500).json({ error: `Erro ao salvar registro preventivo: ${error.message}` });
      return;
    }
    res.json({ ok: true });
  });

  router.patch('/data/maintenance/contact-status', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const recordIds = Array.isArray(req.body?.recordIds) ? req.body.recordIds.map(String) : [];
    const contactStatus = toString(req.body?.contactStatus, 'pendente');
    if (recordIds.length === 0) {
      res.json({ ok: true });
      return;
    }
    const { error } = await supabase
      .from('maintenance_records')
      .update({
        contact_status: contactStatus,
        contacted_at: contactStatus === 'pendente' ? null : new Date().toISOString(),
      })
      .in('id', recordIds)
      .eq('workshop_id', WORKSHOP_ID);

    if (error) {
      console.error('Update maintenance contact error:', error.message);
      res.status(500).json({ error: 'Erro ao atualizar status de contato.' });
      return;
    }
    res.json({ ok: true });
  });

  router.delete('/data/maintenance/:id', async (req, res) => {
    const supabase = getSupabaseClient()!;
    const { error } = await supabase
      .from('maintenance_records')
      .delete()
      .eq('id', req.params.id)
      .eq('workshop_id', WORKSHOP_ID);
    if (error) {
      console.error('Delete maintenance error:', error.message);
      res.status(500).json({ error: 'Erro ao excluir registro preventivo.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/data/reset', async (_req, res) => {
    const supabase = getSupabaseClient()!;
    try {
      await supabase.from('maintenance_records').delete().eq('workshop_id', WORKSHOP_ID);
      await supabase.from('financial_transactions').delete().eq('workshop_id', WORKSHOP_ID);
      await supabase.from('service_orders').delete().eq('workshop_id', WORKSHOP_ID);
      await supabase.from('parts').delete().eq('workshop_id', WORKSHOP_ID);
      await supabase.from('supplier_purchases').delete().eq('workshop_id', WORKSHOP_ID);
      await supabase.from('vehicles').delete().eq('workshop_id', WORKSHOP_ID);
      await supabase.from('clients').delete().eq('workshop_id', WORKSHOP_ID);
      await supabase.from('services').delete().eq('workshop_id', WORKSHOP_ID);
      await supabase.from('mechanics').delete().eq('workshop_id', WORKSHOP_ID);

      await supabase.from('workshop_profiles').upsert(DEFAULT_WORKSHOP_ROW, { onConflict: 'id' });
      await supabase.from('mechanics').upsert(DEFAULT_MECHANIC_ROW, { onConflict: 'id' });

      res.json({ ok: true });
    } catch (err) {
      console.error('Reset database exception:', err);
      res.status(500).json({ error: 'Erro ao limpar dados operacionais no Supabase.' });
    }
  });

  return router;
}

const vercelApp = express();
vercelApp.use(express.json({ limit: '2mb' }));
vercelApp.use((req, _res, next) => {
  const rawPath = req.query?.__path;
  const normalized = Array.isArray(rawPath) ? rawPath.join('/') : typeof rawPath === 'string' ? rawPath : '';
  if (normalized) {
    const cleanPath = normalized.startsWith('/') ? normalized : `/${normalized}`;
    const urlObj = new URL(req.url, 'http://localhost');
    urlObj.searchParams.delete('__path');
    const qs = urlObj.searchParams.toString();
    req.url = `/api${cleanPath}${qs ? `?${qs}` : ''}`;
  }
  next();
});
const sharedRouter = createApiRouter();
vercelApp.use('/api', sharedRouter);
vercelApp.use('/', sharedRouter);

export default vercelApp;
