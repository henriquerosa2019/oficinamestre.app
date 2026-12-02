# OficinaMestre Pro — Migração do GitHub para o AI Studio

Importação direta e adaptação do aplicativo **OficinaMestre Pro** a partir do repositório público `henriquerosa2019/oficinamestre.app` (branch `main`) para rodar integralmente dentro deste ambiente do AI Studio, preservando sua interface, fluxos operacionais e dados locais.

## Decisões Críticas e Revisão

> [!IMPORTANT]
> Como o repositório no GitHub é público e utiliza **React 19 + Vite + Tailwind CSS v4** com persistência local (`localStorage`), toda a importação e configuração será feita automaticamente assim que você aprovar este plano — sem necessidade de copiar arquivos manualmente.

- **Origem da Importação (Confirmado)**: Importação direta do repositório público `henriquerosa2019/oficinamestre.app` (branch `main`), substituindo o template inicial vazio deste workspace.
- **Preservação Visual e Funcional (Padrão Recomendado)**: Manter 100% do design original (*dark slate*), componentes, fluxos de trabalho e regras de negócio do OficinaMestre Pro, aplicando apenas os ajustes técnicos obrigatórios para execução no container do AI Studio.
- **Persistência de Dados (Padrão Recomendado)**: Manter inicialmente o armazenamento local no navegador (`localStorage`) já implementado no app, garantindo compatibilidade imediata sem exigir configuração de banco externo neste primeiro passo (podendo evoluir para Cloud SQL ou Firebase no futuro, se desejar).

---

## 1. Visão Geral e Conceito

- **O que faz**: Sistema de gestão completo para oficinas mecânicas brasileiras, cobrindo quadro Kanban de Ordens de Serviço, vistoria visual de avarias no veículo, cadastro de clientes e veículos com placa Mercosul, estoque de peças (incluindo leitura de planilhas Excel e XML de notas fiscais), manutenção preventiva, financeiro/fluxo de caixa, geração de recibos e envio de orçamentos via WhatsApp.
- **Público-alvo**: Gestores, consultores técnicos e mecânicos de oficinas automotivas.
- **Valor Principal**: Trazer o código em desenvolvimento no GitHub para rodar com preview ao vivo no AI Studio, permitindo continuar evoluindo e testando o aplicativo diretamente aqui.

---

## 2. Experiência do Usuário e Design Visual

- **Fluxos Principais Preservados**:
  - Navegação principal entre Dashboard, Quadro Kanban de OS, Clientes e Veículos, Estoque de Peças, Manutenção Preventiva, Financeiro e Perfil da Oficina.
  - Abertura e edição de Ordens de Serviço com placa Mercosul, canvas interativo de avarias veiculares, ficha técnica do mecânico e checkout rápido com impressão de recibo.
  - Importação de dados via Excel/XML, geração de imagem de orçamento e compartilhamento via WhatsApp.
- **Identidade Visual**:
  - *Direção Estética*: Utilitária moderna em tema escuro (*dark mode*), fiel ao repositório original.
  - *Paleta e Estilo*: Base em tons `slate-950` / `slate-100` com Tailwind CSS v4, ícones `lucide-react` e animações pontuais (como `canvas-confetti` na conclusão de fluxos).
  - *Responsividade e Navegação*: Preservação integral da meta tag viewport, página estática auxiliar de fluxo operacional e assets visuais originais.

---

## 3. Decisões de Arquitetura e Trade-offs

- **Importação Direta vs. Upload Manual**:
  - *Abordagem Escolhida*: Clonar/baixar o conteúdo da branch `main` diretamente para o workspace e sincronizar as dependências via `npm`.
  - *Por quê*: Evita perda de arquivos, mantém assets estáticos e configurações originais consistentes e reduz erros de cópia manual.
  - *Alternativa Descartada*: Copiar arquivo por arquivo manualmente pelo chat.
- **Adaptação do Servidor de Desenvolvimento (Porta 5173 → 3000)**:
  - *Abordagem Escolhida*: Ajustar o comando de execução e a configuração do Vite para escutar em `0.0.0.0:3000`, mantendo a flag `DISABLE_HMR` exigida pelo preview em iframe do AI Studio.
  - *Por quê*: O repositório original usa a porta padrão `5173`, mas o AI Studio expõe apenas a porta `3000` e desativa HMR para evitar recarregamentos durante edições.
- **Persistência em `localStorage` vs. Banco Remoto**:
  - *Abordagem Escolhida*: Preservar o serviço de armazenamento em navegador com dados iniciais (*seed*) de demonstração.
  - *Por quê*: O aplicativo no GitHub não possui backend nem banco externo configurado; manter o `localStorage` garante funcionamento instantâneo após a migração.
- **Compatibilidade em Iframe**:
  - *Abordagem Escolhida*: Verificar chamadas de impressão, download de imagens e links externos do WhatsApp para garantir que funcionem sem bloqueios no preview embutido.
  - *Por quê*: O preview do AI Studio roda dentro de um `iframe`, onde pop-ups ou diálogos nativos (`alert`) podem sofrer restrições.

---

## 4. Arquitetura Técnica e Estratégia de Migração

### Fluxo de Migração e Execução no AI Studio

```
┌──────────────────────────────────┐
│  GitHub (main)                   │
│  henriquerosa2019/oficinamestre  │
└────────────────┬─────────────────┘
                 │ 1. Download & Sincronização
                 ▼
┌──────────────────────────────────┐
│  Normalização para AI Studio     │
│  • Porta 3000 (0.0.0.0)          │
│  • Preservar DISABLE_HMR no Vite │
│  • Instalar deps via npm         │
│  • Atualizar metadados do app    │
└────────────────┬─────────────────┘
                 │ 2. Compilação e Validação
                 ▼
┌──────────────────────────────────┐      ┌──────────────────────────┐
│  App SPA (React 19 + Vite + TW4) │─────▶│ Serviços Client-Side     │
│  • Dashboard / Kanban / OS       │      │ • localStorage (Seed)    │
│  • Vistoria Canvas & Recibos     │      │ • Parsers Excel / XML    │
│  • Clientes, Estoque, Financeiro │      │ • Imagem & WhatsApp      │
└──────────────────────────────────┘      └──────────────────────────┘
```

### Estratégia de Dados e Verificação

- **Modelo de Dados**: Entidades de clientes, veículos, mecânicos, peças, serviços, ordens de serviço, transações financeiras, registros de manutenção, compras de fornecedores e perfil da oficina persistidas localmente no navegador.
- **Validação Pós-Migração**:
  - Instalação completa dos pacotes (`lucide-react`, `xlsx`, `html-to-image`, `html2canvas`, `canvas-confetti`, `@tailwindcss/vite`, etc.).
  - Execução de build TypeScript/Vite e verificação de lint para garantir zero erros de compilação ou importação.
  - Reinício do servidor na porta `3000` para validar o carregamento completo da interface no preview.
