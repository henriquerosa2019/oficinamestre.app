-- ============================================================================
-- OficinaMestre Pro — Estrutura Inicial de Banco de Dados (Supabase / PostgreSQL)
-- Ambiente de Testes Reais: Rico Auto Mecânica
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Perfil Institucional da Oficina
create table if not exists public.workshop_profiles (
  id text primary key,
  trade_name text not null,
  corporate_name text not null,
  cnpj text not null,
  state_registration text,
  phone text not null,
  email text not null,
  address_street text not null,
  address_number text not null,
  address_complement text,
  address_neighborhood text not null,
  address_city text not null,
  address_state char(2) not null,
  address_zip_code text not null,
  address_formatted text,
  bank_name text not null,
  bank_agency text not null,
  bank_account_number text not null,
  pix_key text not null,
  pix_key_type text not null check (pix_key_type in ('cnpj', 'telefone', 'email', 'aleatoria')),
  pix_beneficiary_name text not null,
  pix_city text not null,
  technical_responsible text not null,
  specialties text,
  logo_url text,
  updated_at timestamptz not null default now()
);

-- 2. Mecânicos / Responsáveis Técnicos
create table if not exists public.mechanics (
  id text primary key default ('mec-' || gen_random_uuid()::text),
  workshop_id text not null references public.workshop_profiles(id) on delete cascade default 'workshop-1',
  name text not null,
  phone text not null,
  commission_rate numeric(5,2) not null default 0 check (commission_rate >= 0 and commission_rate <= 100),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. Clientes
create table if not exists public.clients (
  id text primary key default ('cli-' || gen_random_uuid()::text),
  workshop_id text not null references public.workshop_profiles(id) on delete cascade default 'workshop-1',
  name text not null,
  phone text not null,
  document text not null default '',
  email text,
  address text,
  notes text,
  created_at timestamptz not null default now()
);

-- 4. Veículos
create table if not exists public.vehicles (
  id text primary key default ('veh-' || gen_random_uuid()::text),
  workshop_id text not null references public.workshop_profiles(id) on delete cascade default 'workshop-1',
  client_id text not null references public.clients(id) on delete cascade,
  plate text not null,
  brand text not null,
  model text not null,
  year integer not null check (year >= 1900 and year <= 2100),
  engine text,
  color text,
  mileage integer not null default 0 check (mileage >= 0),
  fuel_type text check (fuel_type in ('flex', 'gasolina', 'etanol', 'diesel', 'eletrico', 'hibrido')),
  usage_profile text check (usage_profile in ('normal', 'app_severo', 'frota', 'severo_curto', 'moderado')),
  average_monthly_km integer check (average_monthly_km >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_vehicles_client_id on public.vehicles(client_id);
create index if not exists idx_vehicles_plate on public.vehicles(plate);

-- 5. Compras de Fornecedores / Notas Fiscais (NF-e)
create table if not exists public.supplier_purchases (
  id text primary key default ('pur-' || gen_random_uuid()::text),
  workshop_id text not null references public.workshop_profiles(id) on delete cascade default 'workshop-1',
  nfe_number text not null,
  supplier_name text not null,
  supplier_cnpj text,
  issue_date date not null,
  total_value numeric(12,2) not null check (total_value >= 0),
  items_count integer not null default 0,
  payment_method text check (payment_method in ('boleto', 'pix', 'cartao', 'a_prazo')),
  paid_installments_count integer not null default 0,
  total_installments_count integer not null default 1,
  paid_amount numeric(12,2) not null default 0,
  remaining_amount numeric(12,2) not null default 0,
  first_due_date date not null,
  last_due_date date not null,
  status text not null check (status in ('quitado', 'pago', 'parcial', 'pendente', 'atrasado')),
  part_codes text[] not null default '{}',
  notes text,
  created_at timestamptz not null default now()
);

-- 6. Parcelas de Compras
create table if not exists public.purchase_installments (
  id text primary key default ('inst-' || gen_random_uuid()::text),
  purchase_id text not null references public.supplier_purchases(id) on delete cascade,
  installment_number integer not null,
  total_installments integer not null,
  amount numeric(12,2) not null check (amount >= 0),
  due_date date not null,
  status text not null check (status in ('pendente', 'pago', 'atrasado')),
  paid_at timestamptz,
  transaction_id text
);

create index if not exists idx_purchase_installments_purchase_id on public.purchase_installments(purchase_id);

-- 7. Estoque de Peças
create table if not exists public.parts (
  id text primary key default ('part-' || gen_random_uuid()::text),
  workshop_id text not null references public.workshop_profiles(id) on delete cascade default 'workshop-1',
  sku text not null,
  code text not null,
  description text not null,
  brand text not null default '',
  category text not null default 'Geral',
  cost_price numeric(12,2) not null default 0 check (cost_price >= 0),
  sell_price numeric(12,2) not null default 0 check (sell_price >= 0),
  current_stock integer not null default 0 check (current_stock >= 0),
  min_stock integer not null default 0 check (min_stock >= 0),
  unit text not null default 'UN',
  location text,
  supplier_name text,
  supplier_phone text,
  supplier_address text,
  supplier_payment_terms text check (supplier_payment_terms in ('a_vista', '30d', '30_60d', '30_60_90d')),
  last_invoice_number text,
  purchase_id text references public.supplier_purchases(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_parts_code on public.parts(code);

-- 8. Catálogo de Serviços
create table if not exists public.services (
  id text primary key default ('srv-' || gen_random_uuid()::text),
  workshop_id text not null references public.workshop_profiles(id) on delete cascade default 'workshop-1',
  name text not null,
  standard_price numeric(12,2) not null default 0 check (standard_price >= 0),
  category text not null default 'Geral',
  created_at timestamptz not null default now()
);

-- 9. Ordens de Serviço (OS)
create table if not exists public.service_orders (
  id text primary key default ('ord-' || gen_random_uuid()::text),
  workshop_id text not null references public.workshop_profiles(id) on delete cascade default 'workshop-1',
  order_number text not null,
  vehicle_id text not null references public.vehicles(id) on delete restrict,
  client_id text not null references public.clients(id) on delete restrict,
  mechanic_id text references public.mechanics(id) on delete set null,
  status text not null check (status in (
    'orcamento', 'aguardando_aprovacao', 'aprovado', 'em_andamento', 'pronto', 'finalizado', 'cancelado'
  )),
  complaint_description text not null default '',
  technical_diagnostic text,
  mechanic_notes text,
  exit_inspection jsonb,
  delivery_whatsapp_sent_at text,
  released_at timestamptz,
  checklist jsonb not null default '{}'::jsonb,
  parts jsonb not null default '[]'::jsonb,
  services jsonb not null default '[]'::jsonb,
  parts_supply_mode text check (parts_supply_mode in ('oficina', 'cliente_todas', 'cliente_parcial')),
  client_provided_parts_notes text,
  parts_total numeric(12,2) not null default 0,
  services_total numeric(12,2) not null default 0,
  gross_total numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  net_total numeric(12,2) not null default 0,
  parts_cost_total numeric(12,2) not null default 0,
  mechanics_commission_total numeric(12,2) not null default 0,
  net_profit numeric(12,2) not null default 0,
  profit_margin_percent numeric(6,2) not null default 0,
  payment_method text check (payment_method in ('dinheiro', 'pix', 'cartao_credito', 'cartao_debito', 'a_prazo', 'boleto')),
  installments integer,
  is_paid boolean not null default false,
  paid_at timestamptz,
  entry_date date,
  service_date date,
  warranty_days integer default 90,
  warranty_expires_at date,
  proposal_validity text,
  notes text,
  estimated_delivery timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_service_orders_status on public.service_orders(status);
create index if not exists idx_service_orders_client_id on public.service_orders(client_id);
create index if not exists idx_service_orders_vehicle_id on public.service_orders(vehicle_id);

-- 10. Transações Financeiras (Fluxo de Caixa)
create table if not exists public.financial_transactions (
  id text primary key default ('trx-' || gen_random_uuid()::text),
  workshop_id text not null references public.workshop_profiles(id) on delete cascade default 'workshop-1',
  type text not null check (type in ('receita', 'despesa')),
  category text not null,
  description text not null,
  amount numeric(12,2) not null check (amount >= 0),
  due_date date not null,
  payment_date date,
  status text not null check (status in ('pendente', 'pago', 'atrasado')),
  service_order_id text references public.service_orders(id) on delete set null,
  supplier_purchase_id text references public.supplier_purchases(id) on delete set null,
  installment_info text,
  mechanic_id text references public.mechanics(id) on delete set null,
  payment_method text,
  created_at timestamptz not null default now()
);

create index if not exists idx_financial_transactions_due_date on public.financial_transactions(due_date);

-- 11. Manutenção Preventiva (CRM de Retorno)
create table if not exists public.maintenance_records (
  id text primary key default ('mrec-' || gen_random_uuid()::text),
  workshop_id text not null references public.workshop_profiles(id) on delete cascade default 'workshop-1',
  service_order_id text references public.service_orders(id) on delete set null,
  vehicle_id text not null references public.vehicles(id) on delete cascade,
  client_id text not null references public.clients(id) on delete cascade,
  service_type text not null check (service_type in ('troca_oleo', 'correia_dentada', 'freios', 'alinhamento', 'revisao_geral', 'outro')),
  service_name text not null,
  completed_date date not null,
  mileage_at_service integer not null default 0,
  usage_profile text not null check (usage_profile in ('normal', 'app_severo', 'frota', 'severo_curto', 'moderado')),
  estimated_return_date date not null,
  estimated_return_mileage integer not null default 0,
  interval_months numeric(5,2) not null default 12,
  interval_km integer not null default 10000,
  reminder_sent_7_days boolean not null default false,
  reminder_sent_1_day boolean not null default false,
  contact_status text default 'pendente' check (contact_status in ('pendente', 'avisado', 'agendado')),
  contacted_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_maintenance_records_return_date on public.maintenance_records(estimated_return_date);

-- 12. Credenciais de Acesso da Oficina (Hash scrypt para acesso seguro à API)
create table if not exists public.workshop_auth (
  workshop_id text primary key references public.workshop_profiles(id) on delete cascade default 'workshop-1',
  password_hash text not null,
  salt text not null,
  claimed_at timestamptz not null default now()
);

-- ============================================================================
-- Segurança: Row Level Security (RLS) ativado em todas as tabelas
-- (O acesso inicial é feito via backend seguro / service_role ou políticas Auth)
-- ============================================================================
alter table public.workshop_profiles enable row level security;
alter table public.mechanics enable row level security;
alter table public.clients enable row level security;
alter table public.vehicles enable row level security;
alter table public.supplier_purchases enable row level security;
alter table public.purchase_installments enable row level security;
alter table public.parts enable row level security;
alter table public.services enable row level security;
alter table public.service_orders enable row level security;
alter table public.financial_transactions enable row level security;
alter table public.maintenance_records enable row level security;
alter table public.workshop_auth enable row level security;

-- ============================================================================
-- Seed Inicial Limpo: APENAS Dados Oficiais da Rico Auto Mecânica
-- ============================================================================
insert into public.workshop_profiles (
  id, trade_name, corporate_name, cnpj, state_registration, phone, email,
  address_street, address_number, address_complement, address_neighborhood,
  address_city, address_state, address_zip_code, address_formatted,
  bank_name, bank_agency, bank_account_number, pix_key, pix_key_type,
  pix_beneficiary_name, pix_city, technical_responsible, specialties
) values (
  'workshop-1',
  'Rico Auto Mecânica',
  'Henrique César Madureira Arantes',
  '49.430.991/0001-31',
  'Isento',
  '(21) 96463-2820',
  'contato@oficinamestre.com.br',
  'Rua Barão do Bom Retiro',
  '1406',
  'Loja e Galpão',
  'Engenho Novo',
  'Rio de Janeiro',
  'RJ',
  '20715-005',
  'Rua Barão do Bom Retiro, 1406 - Engenho Novo, Rio de Janeiro - RJ',
  'Itaú',
  '0001',
  '12345-6',
  '49.430.991/0001-31',
  'cnpj',
  'Henrique César Madureira Arantes',
  'RIO DE JANEIRO',
  'Henrique César / Rico',
  'Manutenção Preventiva, Freios, Suspensão & Injeção Eletrônica'
)
on conflict (id) do nothing;

insert into public.mechanics (id, workshop_id, name, phone, commission_rate, active)
values (
  'mec-1',
  'workshop-1',
  'Rico (Responsável Técnico)',
  '(21) 96463-2820',
  20.00,
  true
)
on conflict (id) do nothing;
