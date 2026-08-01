import type { NamespaceDict } from "../types";

export const advanced: NamespaceDict = {
  pt: {
    // AdvancedPanel
    "Devnet test setup": "Configuração de teste na devnet",
    "Org setup — treasury & funding":
      "Configuração da org — tesouraria e fundos",
    "Agent — identity, compartments & policy":
      "Agente — identidade, compartimentos e política",
    "Spend — agent execution & human approval":
      "Gasto — execução do agente e aprovação humana",
    Admin: "Administração",
    "Live reads": "Leituras ao vivo",
    "Audit trail": "Trilha de auditoria",

    // DevnetSetupPanel
    "Devnet test mint": "Mint de teste na devnet",
    "Creates a fresh 6-decimal SPL mint (mint authority = your wallet), your ATA, and mints 10,000 test tokens. All later forms default to this mint so you can exercise the full flow without real USDC.":
      "Cria um novo mint SPL de 6 casas decimais (autoridade de mint = sua carteira), sua ATA e emite 10.000 tokens de teste. Todos os formulários seguintes usam este mint por padrão, para você exercitar o fluxo completo sem USDC real.",
    "active mint": "mint ativo",
    "no test mint yet": "ainda não há mint de teste",
    "Working…": "Processando…",
    "Create new test mint + mint 10,000":
      "Criar novo mint de teste + emitir 10.000",
    amount: "quantia",
    "Top up": "Recarregar",
    "Or use an existing mint": "Ou usar um mint existente",
    "mint pubkey": "pubkey do mint",

    // PolicyFields
    "Spend cap / period (tokens)": "Limite de gasto / período (tokens)",
    "Period duration (secs)": "Duração do período (segs)",
    "Max amount / tx (tokens)": "Valor máximo / tx (tokens)",
    "Approval threshold (tokens)": "Limite de aprovação (tokens)",
    "Human co-signer pubkey": "Pubkey do co-signatário humano",
    "Allowlist (comma-separated destination owner pubkeys, max 10)":
      "Lista de permissões (pubkeys de donos de destino separadas por vírgula, máx. 10)",
    optional: "opcional",
    "Enforce allowlist": "Aplicar lista de permissões",

    // Shared
    "Connect a wallet first.": "Conecte uma carteira primeiro.",
    "Sending…": "Enviando…",
    "Agent authority pubkey": "Pubkey da autoridade do agente",
    "Amount (tokens)": "Quantia (tokens)",
    "Org authority pubkey (treasury owner)":
      "Pubkey da autoridade da org (dono da tesouraria)",
    "Org authority pubkey": "Pubkey da autoridade da org",
    "Destination owner wallet": "Carteira do dono de destino",
    Nonce: "Nonce",

    // InitializeTreasuryCard
    "Initialize treasury": "Inicializar tesouraria",
    "Creates your org treasury PDA + its USDC ATA. One per connected wallet (org authority). Uses the active test mint above.":
      "Cria a PDA da tesouraria da sua org + sua ATA de USDC. Uma por carteira conectada (autoridade da org). Usa o mint de teste ativo acima.",

    // DepositCard
    Deposit: "Depositar",
    "Moves test tokens from your wallet's ATA into the org treasury ATA.":
      "Move tokens de teste da ATA da sua carteira para a ATA da tesouraria da org.",

    // RegisterAgentCard
    "Register agent": "Registrar agente",
    "Creates the agent's global, portable reputation record (not org-scoped). Required before creating a compartment for this agent.":
      "Cria o registro de reputação global e portátil do agente (não vinculado à org). Necessário antes de criar um compartimento para este agente.",
    "e.g. your own wallet pubkey for local testing":
      "ex.: a pubkey da sua própria carteira para testes locais",

    // CreateCompartmentCard
    "Create compartment": "Criar compartimento",
    "Isolated per-agent sub-vault + policy under your treasury. The agent must already be registered (reputation PDA must exist).":
      "Sub-cofre por agente + política isolados sob sua tesouraria. O agente já precisa estar registrado (a PDA de reputação deve existir).",
    "Initial fund (tokens, from treasury)":
      "Fundo inicial (tokens, da tesouraria)",

    // SetPolicyCard
    "Set policy": "Definir política",
    "Updates an existing compartment's policy. Org authority only.":
      "Atualiza a política de um compartimento existente. Apenas autoridade da org.",
    "Update policy": "Atualizar política",

    // AgentSpendCard
    "Agent spend": "Gasto do agente",
    'Your connected wallet acts as the agent authority (signer). Routine policy blocks (over max/tx, over rolling cap, not allowlisted) do NOT revert — they succeed as a recorded, blocked AuditEvent (see live feed below). Amounts above the approval threshold will error — use "Request human approval" instead.':
      'Sua carteira conectada atua como autoridade do agente (signatário). Bloqueios rotineiros de política (acima do máx./tx, acima do limite acumulado, fora da lista de permissões) NÃO revertem — eles têm sucesso como um AuditEvent registrado e bloqueado (veja o feed ao vivo abaixo). Valores acima do limite de aprovação darão erro — use "Solicitar aprovação humana".',
    Spend: "Gastar",

    // RequestHumanApprovalCard
    "Request human approval": "Solicitar aprovação humana",
    "Stages an above-threshold spend for human co-signature. Your wallet acts as the agent authority + payer. Note the nonce — you'll need it to approve.":
      "Prepara um gasto acima do limite para co-assinatura humana. Sua carteira atua como autoridade do agente + pagador. Anote o nonce — você vai precisar dele para aprovar.",
    "Request approval": "Solicitar aprovação",

    // ApproveSpendCard
    "Approve spend": "Aprovar gasto",
    "Settles a pending above-threshold spend and closes it. This dashboard requires your connected wallet to be":
      "Liquida um gasto pendente acima do limite e o encerra. Este painel exige que sua carteira conectada seja",
    "all three": "as três",
    "of rent_destination, human_cosigner and agent_authority — set human_cosigner to your own wallet when creating the policy to test this flow single-handedly.":
      "de rent_destination, human_cosigner e agent_authority — defina human_cosigner como sua própria carteira ao criar a política para testar este fluxo sozinho.",
    "Load pending": "Carregar pendente",
    "amount:": "quantia:",
    "Approve + settle": "Aprovar + liquidar",

    // CloseCompartmentCard
    "Close compartment": "Fechar compartimento",
    "Sweeps residual compartment balance back to treasury and closes the compartment + policy (reputation record is preserved). Org authority only.":
      "Varre o saldo residual do compartimento de volta para a tesouraria e encerra o compartimento + política (o registro de reputação é preservado). Apenas autoridade da org.",

    // LiveReadsPanel
    "Not found — agent may not be registered.":
      "Não encontrado — o agente pode não estar registrado.",
    Treasury: "Tesouraria",
    "Org authority (connected wallet by default).":
      "Autoridade da org (carteira conectada por padrão).",
    Refresh: "Atualizar",
    "treasury pda": "pda da tesouraria",
    mint: "mint",
    "total deposited": "total depositado",
    "total allocated": "total alocado",
    compartments: "compartimentos",
    "No treasury found for this org authority yet.":
      "Nenhuma tesouraria encontrada para esta autoridade da org ainda.",
    Compartments: "Compartimentos",
    "Click a row to inspect its policy + pending spends below.":
      "Clique em uma linha para inspecionar sua política + gastos pendentes abaixo.",
    "No compartments found.": "Nenhum compartimento encontrado.",
    agent: "agente",
    "total funded": "total financiado",
    created: "criado",
    "Policy — {id}": "Política — {id}",
    "spent / cap (window)": "gasto / limite (janela)",
    period: "período",
    "window start": "início da janela",
    "max / tx": "máx. / tx",
    "approval threshold": "limite de aprovação",
    "human co-signer": "co-signatário humano",
    allowlist: "lista de permissões",
    enforced: "aplicada",
    disabled: "desativada",
    "{n} entries": "{n} entradas",
    "Pending spends": "Gastos pendentes",
    "None pending.": "Nenhum pendente.",
    nonce: "nonce",
    destination: "destino",
    expires: "expira",
    "Reputation lookup": "Consulta de reputação",
    "Global, portable per-agent record — not org-scoped.":
      "Registro global e portátil por agente — não vinculado à org.",
    "agent authority pubkey": "pubkey da autoridade do agente",
    "Look up": "Consultar",
    "total settled": "total liquidado",
    "spend count": "contagem de gastos",
    "violations blocked": "violações bloqueadas",
    "first seen": "primeira vez visto",
    "last activity": "última atividade",

    // AuditFeed
    live: "ao vivo",
    "connecting…": "conectando…",
    "Every agent_spend / approve_spend emits an AuditEvent — settled or blocked, with reason. This is the product's core value: a portable, program-enforced record of agent spend behavior.":
      "Cada agent_spend / approve_spend emite um AuditEvent — liquidado ou bloqueado, com motivo. Este é o valor central do produto: um registro portátil, imposto pelo programa, do comportamento de gasto do agente.",
    "No audit events yet on this program.":
      "Ainda não há eventos de auditoria neste programa.",
    time: "hora",
    status: "status",
    tx: "tx",
    blocked: "bloqueado",
    settled: "liquidado",
  },
  es: {
    // AdvancedPanel
    "Devnet test setup": "Configuración de prueba en devnet",
    "Org setup — treasury & funding":
      "Configuración de la organización — tesorería y fondos",
    "Agent — identity, compartments & policy":
      "Agente — identidad, compartimentos y política",
    "Spend — agent execution & human approval":
      "Gasto — ejecución del agente y aprobación humana",
    Admin: "Administración",
    "Live reads": "Lecturas en vivo",
    "Audit trail": "Registro de auditoría",

    // DevnetSetupPanel
    "Devnet test mint": "Mint de prueba en devnet",
    "Creates a fresh 6-decimal SPL mint (mint authority = your wallet), your ATA, and mints 10,000 test tokens. All later forms default to this mint so you can exercise the full flow without real USDC.":
      "Crea un nuevo mint SPL de 6 decimales (autoridad de mint = tu billetera), tu ATA y emite 10.000 tokens de prueba. Todos los formularios posteriores usan este mint por defecto, para que ejerzas el flujo completo sin USDC real.",
    "active mint": "mint activo",
    "no test mint yet": "aún no hay mint de prueba",
    "Working…": "Procesando…",
    "Create new test mint + mint 10,000":
      "Crear nuevo mint de prueba + emitir 10.000",
    amount: "cantidad",
    "Top up": "Recargar",
    "Or use an existing mint": "O usar un mint existente",
    "mint pubkey": "pubkey del mint",

    // PolicyFields
    "Spend cap / period (tokens)": "Límite de gasto / período (tokens)",
    "Period duration (secs)": "Duración del período (segs)",
    "Max amount / tx (tokens)": "Monto máximo / tx (tokens)",
    "Approval threshold (tokens)": "Umbral de aprobación (tokens)",
    "Human co-signer pubkey": "Pubkey del co-firmante humano",
    "Allowlist (comma-separated destination owner pubkeys, max 10)":
      "Lista de permitidos (pubkeys de dueños de destino separadas por comas, máx. 10)",
    optional: "opcional",
    "Enforce allowlist": "Aplicar lista de permitidos",

    // Shared
    "Connect a wallet first.": "Conecta una billetera primero.",
    "Sending…": "Enviando…",
    "Agent authority pubkey": "Pubkey de la autoridad del agente",
    "Amount (tokens)": "Cantidad (tokens)",
    "Org authority pubkey (treasury owner)":
      "Pubkey de la autoridad de la organización (dueño de la tesorería)",
    "Org authority pubkey": "Pubkey de la autoridad de la organización",
    "Destination owner wallet": "Billetera del dueño de destino",
    Nonce: "Nonce",

    // InitializeTreasuryCard
    "Initialize treasury": "Inicializar tesorería",
    "Creates your org treasury PDA + its USDC ATA. One per connected wallet (org authority). Uses the active test mint above.":
      "Crea la PDA de la tesorería de tu organización + su ATA de USDC. Una por billetera conectada (autoridad de la organización). Usa el mint de prueba activo de arriba.",

    // DepositCard
    Deposit: "Depositar",
    "Moves test tokens from your wallet's ATA into the org treasury ATA.":
      "Mueve tokens de prueba desde la ATA de tu billetera a la ATA de la tesorería de la organización.",

    // RegisterAgentCard
    "Register agent": "Registrar agente",
    "Creates the agent's global, portable reputation record (not org-scoped). Required before creating a compartment for this agent.":
      "Crea el registro de reputación global y portátil del agente (no vinculado a la organización). Necesario antes de crear un compartimento para este agente.",
    "e.g. your own wallet pubkey for local testing":
      "p. ej., la pubkey de tu propia billetera para pruebas locales",

    // CreateCompartmentCard
    "Create compartment": "Crear compartimento",
    "Isolated per-agent sub-vault + policy under your treasury. The agent must already be registered (reputation PDA must exist).":
      "Sub-bóveda por agente + política aislados bajo tu tesorería. El agente ya debe estar registrado (la PDA de reputación debe existir).",
    "Initial fund (tokens, from treasury)":
      "Fondo inicial (tokens, desde la tesorería)",

    // SetPolicyCard
    "Set policy": "Definir política",
    "Updates an existing compartment's policy. Org authority only.":
      "Actualiza la política de un compartimento existente. Solo autoridad de la organización.",
    "Update policy": "Actualizar política",

    // AgentSpendCard
    "Agent spend": "Gasto del agente",
    'Your connected wallet acts as the agent authority (signer). Routine policy blocks (over max/tx, over rolling cap, not allowlisted) do NOT revert — they succeed as a recorded, blocked AuditEvent (see live feed below). Amounts above the approval threshold will error — use "Request human approval" instead.':
      'Tu billetera conectada actúa como autoridad del agente (firmante). Los bloqueos rutinarios de política (por encima del máx./tx, por encima del límite acumulado, fuera de la lista de permitidos) NO revierten — se registran con éxito como un AuditEvent bloqueado (mira el feed en vivo abajo). Los montos por encima del umbral de aprobación darán error — usa "Solicitar aprobación humana".',
    Spend: "Gastar",

    // RequestHumanApprovalCard
    "Request human approval": "Solicitar aprobación humana",
    "Stages an above-threshold spend for human co-signature. Your wallet acts as the agent authority + payer. Note the nonce — you'll need it to approve.":
      "Prepara un gasto por encima del umbral para la co-firma humana. Tu billetera actúa como autoridad del agente + pagador. Anota el nonce — lo necesitarás para aprobar.",
    "Request approval": "Solicitar aprobación",

    // ApproveSpendCard
    "Approve spend": "Aprobar gasto",
    "Settles a pending above-threshold spend and closes it. This dashboard requires your connected wallet to be":
      "Liquida un gasto pendiente por encima del umbral y lo cierra. Este panel exige que tu billetera conectada sea",
    "all three": "las tres",
    "of rent_destination, human_cosigner and agent_authority — set human_cosigner to your own wallet when creating the policy to test this flow single-handedly.":
      "de rent_destination, human_cosigner y agent_authority — establece human_cosigner como tu propia billetera al crear la política para probar este flujo por tu cuenta.",
    "Load pending": "Cargar pendiente",
    "amount:": "cantidad:",
    "Approve + settle": "Aprobar + liquidar",

    // CloseCompartmentCard
    "Close compartment": "Cerrar compartimento",
    "Sweeps residual compartment balance back to treasury and closes the compartment + policy (reputation record is preserved). Org authority only.":
      "Barre el saldo residual del compartimento de vuelta a la tesorería y cierra el compartimento + política (el registro de reputación se conserva). Solo autoridad de la organización.",

    // LiveReadsPanel
    "Not found — agent may not be registered.":
      "No encontrado — el agente puede no estar registrado.",
    Treasury: "Tesorería",
    "Org authority (connected wallet by default).":
      "Autoridad de la organización (billetera conectada por defecto).",
    Refresh: "Actualizar",
    "treasury pda": "pda de la tesorería",
    mint: "mint",
    "total deposited": "total depositado",
    "total allocated": "total asignado",
    compartments: "compartimentos",
    "No treasury found for this org authority yet.":
      "Aún no se encontró tesorería para esta autoridad de la organización.",
    Compartments: "Compartimentos",
    "Click a row to inspect its policy + pending spends below.":
      "Haz clic en una fila para inspeccionar su política + gastos pendientes abajo.",
    "No compartments found.": "No se encontraron compartimentos.",
    agent: "agente",
    "total funded": "total financiado",
    created: "creado",
    "Policy — {id}": "Política — {id}",
    "spent / cap (window)": "gastado / límite (ventana)",
    period: "período",
    "window start": "inicio de la ventana",
    "max / tx": "máx. / tx",
    "approval threshold": "umbral de aprobación",
    "human co-signer": "co-firmante humano",
    allowlist: "lista de permitidos",
    enforced: "aplicada",
    disabled: "desactivada",
    "{n} entries": "{n} entradas",
    "Pending spends": "Gastos pendientes",
    "None pending.": "Ninguno pendiente.",
    nonce: "nonce",
    destination: "destino",
    expires: "expira",
    "Reputation lookup": "Consulta de reputación",
    "Global, portable per-agent record — not org-scoped.":
      "Registro global y portátil por agente — no vinculado a la organización.",
    "agent authority pubkey": "pubkey de la autoridad del agente",
    "Look up": "Consultar",
    "total settled": "total liquidado",
    "spend count": "conteo de gastos",
    "violations blocked": "violaciones bloqueadas",
    "first seen": "primera vez visto",
    "last activity": "última actividad",

    // AuditFeed
    live: "en vivo",
    "connecting…": "conectando…",
    "Every agent_spend / approve_spend emits an AuditEvent — settled or blocked, with reason. This is the product's core value: a portable, program-enforced record of agent spend behavior.":
      "Cada agent_spend / approve_spend emite un AuditEvent — liquidado o bloqueado, con motivo. Este es el valor central del producto: un registro portátil, impuesto por el programa, del comportamiento de gasto del agente.",
    "No audit events yet on this program.":
      "Aún no hay eventos de auditoría en este programa.",
    time: "hora",
    status: "estado",
    tx: "tx",
    blocked: "bloqueado",
    settled: "liquidado",
  },
};
