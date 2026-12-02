# PRD — OficinaMestre Pro (Rico Auto Mecânica)

**Versão:** 1.0 (Fase de Testes Reais)  
**Oficina Piloto:** Rico Auto Mecânica (`Henrique César Madureira Arantes`) — CNPJ `49.430.991/0001-31`  
**Stack Base:** React 19, TypeScript, Tailwind CSS v4, Vite, Supabase (PostgreSQL) + Cache Local (`localStorage`)

---

## 1. Visão Geral do Produto

O **OficinaMestre Pro** é um sistema de gestão operacional e financeira projetado para oficinas mecânicas independentes brasileiras. O produto resolve a desorganização no atendimento de balcão, perda de histórico de veículos, falhas no controle de estoque de peças, falta de previsibilidade sobre margem real por Ordem de Serviço (OS) e ausência de reativação preventiva de clientes.

### Objetivos desta Fase (Testes Reais)
1. Operar em ambiente limpo contendo exclusivamente os dados institucionais da **Rico Auto Mecânica** (nome, CNPJ, endereço, telefone, dados bancários/Pix e logotipo).
2. Persistir todos os cadastros e movimentações de testes reais em banco de dados na nuvem com segurança por usuário autenticado.
3. Validar o ciclo completo de oficina — da entrada do veículo no pátio até o recebimento e agendamento de retorno preventivo.

---

## 2. Personas e Perfis de Uso

| Persona | Responsabilidades no Sistema |
| :--- | :--- |
| **Gestor / Proprietário (Rico)** | Acompanhar faturamento, lucro líquido real por OS (DRE), contas a pagar/receber, compras de fornecedores, comissões e perfil institucional da oficina. |
| **Consultor / Recepção** | Cadastrar clientes e veículos (placa Mercosul), abrir OS, registrar checklist de entrada e avarias, enviar orçamentos e comprovantes via WhatsApp e realizar checkout. |
| **Mecânico / Responsável Técnico** | Consultar ficha técnica da OS no pátio, registrar diagnóstico técnico, marcar checklist de serviços executados, realizar vistoria de saída e liberar veículo. |

---

## 3. Requisitos Funcionais por Módulo

### 3.1. Perfil Institucional da Oficina (`WorkshopProfile`)
- Armazenar Razão Social, Nome Fantasia, CNPJ, Inscrição Estadual, Responsável Técnico, Telefone/WhatsApp, E-mail, Endereço completo, Especialidades, Logotipo e Dados Bancários/Pix (Itaú).
- Exibir automaticamente identidade visual, contato e endereço no cabeçalho global, nos orçamentos gerados em imagem e nos recibos de entrega.

### 3.2. Dashboard Executivo
- Indicadores de carros ativos no pátio, OS aguardando aprovação, OS prontas para entrega, alertas de manutenção preventiva e alertas de estoque mínimo / boletos próximos do vencimento.
- Atalhos rápidos para abertura de OS, navegação para pátio e relatório de compras/fornecedores.

### 3.3. Ordens de Serviço e Quadro Kanban (`ServiceOrder`)
- Fluxo de status: `orcamento` → `aguardando_aprovacao` → `aprovado` → `em_andamento` → `pronto` → `finalizado` (ou `cancelado`).
- **Checklist de Entrada e Canvas de Avarias**: Nível de combustível, hodômetro, itens obrigatórios (estepe, macaco, chave de roda, triângulo, manual, chaveiro, iluminação, buzina, limpadores) e marcação visual de riscos/amassados/trincas na silhueta do veículo.
- **Modo de Fornecimento de Peças**: Oficina fornece (`oficina`), cliente traz todas (`cliente_todas`) ou parcial (`cliente_parcial`).
- **DRE Automática da OS**: Cálculo de total de peças, total de serviços, valor bruto, desconto, total líquido, custo das peças, comissão dos mecânicos, lucro líquido real e margem percentual.
- **Baixa Automática de Estoque**: Ao aprovar/executar/finalizar OS, deduzir automaticamente a quantidade aplicada do estoque de peças.
- **Ficha Técnica do Mecânico & Vistoria de Saída**: Checklist de conclusão por serviço com carimbo de horário e conferência final (test drive, ausência de vazamentos, limpeza de cabine, fluídos).

### 3.4. Clientes e Veículos (`Client`, `Vehicle`)
- Cadastro de cliente (nome, telefone/WhatsApp, CPF/CNPJ, e-mail, endereço, observações).
- Cadastro de veículo vinculado ao cliente com validação de placa padrão antigo e **Mercosul**, marca, modelo, ano, motor, cor, quilometragem, combustível, perfil de uso (`normal`, `moderado`, `severo_curto`, `app_severo`, `frota`) e média mensal de km.

### 3.5. Estoque de Peças e Compras de Fornecedores (`Part`, `SupplierPurchase`)
- Controle de SKU, código OEM, descrição, marca, categoria, preço de custo, preço de venda, estoque atual, estoque mínimo, unidade e localização física.
- **Importação de NF-e (XML)** e **Planilhas Excel (`.xlsx`)**: Leitura automática de itens, fornecedor, CNPJ, data de emissão e parcelamento de boletos, gerando contas a pagar no financeiro e atualizando o estoque.

### 3.6. Financeiro e Fluxo de Caixa (`FinancialTransaction`)
- Lançamento automático de receitas ao quitar OS e despesas ao registrar/pagar parcelas de notas fiscais de fornecedores.
- Gestão de custos fixos, comissões por mecânico, formas de pagamento (`pix`, `dinheiro`, `cartao_credito`, `cartao_debito`, `a_prazo`, `boleto`) e status (`pendente`, `pago`, `atrasado`).

### 3.7. CRM de Manutenção Preventiva (`MaintenanceRecord`)
- Ao finalizar uma OS, registrar serviços preventivos (troca de óleo, correia, freios, alinhamento, revisão geral) calculando data e quilometragem estimadas de retorno conforme o perfil de uso do veículo.
- Classificação automática de alertas (`vencido`, `urgente_1dia`, `alerta_7dias`, `em_dia`) e registro de contato via WhatsApp (`pendente`, `avisado`, `agendado`).

### 3.8. Comunicação WhatsApp e Comprovantes
- Geração de mensagens formatadas por status da OS e lembretes preventivos.
- Geração de imagem do orçamento/recibo (`html-to-image` / `html2canvas`) para cópia, download ou envio ao cliente, com garantia legal configurável (padrão 90 dias — Art. 26 CDC).

---

## 4. Arquitetura de Dados e Persistência

### Entidades Principais
1. **`workshop_profile`**: Configurações institucionais e bancárias da oficina (1 registro ativo por oficina).
2. **`mechanics`**: Equipe técnica e percentuais de comissão.
3. **`clients`**: Cadastro de proprietários/empresas.
4. **`vehicles`**: Frota/veículos vinculados a `clients` (`clientId`).
5. **`parts`**: Catálogo e saldo de estoque de peças.
6. **`services`**: Catálogo padronizado de serviços e mão de obra.
7. **`service_orders`**: Ordens de serviço vinculadas a `clientId`, `vehicleId` e `mechanicId`, contendo checklist, peças aplicadas, serviços executados e DRE.
8. **`supplier_purchases`**: Notas fiscais de entrada e parcelas vinculadas ao estoque.
9. **`financial_transactions`**: Movimentações financeiras vinculadas opcionalmente a `serviceOrderId`, `supplierPurchaseId` e `mechanicId`.
10. **`maintenance_records`**: Histórico preventivo vinculado a `serviceOrderId`, `vehicleId` e `clientId`.

---

## 5. Requisitos Não-Funcionais e Segurança

- **Controle de Acesso**: Autenticação de usuário antes de ler ou gravar registros em nuvem; regras de segurança estritas impedindo acesso não autorizado ou payloads inválidos.
- **Integridade Financeira e de Estoque**: Validação de valores numéricos positivos, proteção contra dupla baixa ou duplicidade de lançamentos e backup/exportação em JSON.
- **Compatibilidade Web/Mobile**: Layout responsivo utilizável tanto no computador da recepção quanto no celular/tablet do mecânico no pátio.

---

## 6. Roteiro de Testes Reais (Critérios de Aceite)

1. **Conferência Inicial**: Verificar painel zerado (0 clientes, 0 veículos, 0 OS, 0 peças, R$ 0,00 no caixa) exibindo corretamente nome, CNPJ, telefone, endereço e logo da **Rico Auto Mecânica**.
2. **Cadastro Real**: Cadastrar 1 cliente real, 1 veículo com placa Mercosul e 1 entrada de peça (manual ou via XML/Excel).
3. **Ciclo Completo de OS**: Criar OS em orçamento → aprovar (validar baixa de estoque) → executar checklist na Ficha do Mecânico → finalizar e receber pagamento (validar lançamento de receita no Financeiro e criação de alerta em Manutenção Preventiva).
4. **Persistência em Nuvem**: Recarregar a sessão/navegador e confirmar que todos os registros de teste permanecem íntegros na base de dados.
