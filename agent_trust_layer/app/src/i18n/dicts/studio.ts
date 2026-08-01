import type { NamespaceDict } from "../types";

// English is the key. Studio (Simple mode) — plain, friendly, non-crypto tone.
// Strings already in the shared "common" dict are NOT repeated here.
export const studio: NamespaceDict = {
  pt: {
    // Nav
    Overview: "Visão geral",
    Approvals: "Aprovações",
    // Home
    "Company balance": "Saldo da empresa",
    Agents: "Agentes",
    "Needs approval": "Precisa de aprovação",
    "Spent this period": "Gasto neste período",
    View: "Ver",
    "Your agents": "Seus agentes",
    "Add agent": "Adicionar agente",
    "No agents yet": "Nenhum agente ainda",
    "Add your first AI agent and give it a spending allowance.":
      "Adicione seu primeiro agente de IA e dê a ele uma mesada de gastos.",
    // Agent card
    Active: "Ativo",
    "Spent today": "Gasto hoje",
    "Trust score": "Pontuação de confiança",
    Funded: "Financiado",
    // Add agent flow
    "Connect a wallet and make sure your company account is funded.":
      "Conecte uma carteira e verifique se a conta da sua empresa tem saldo.",
    "Give your agent a name.": "Dê um nome ao seu agente.",
    "Add an agent": "Adicionar um agente",
    "Give it a name and set the spending rules it has to follow.":
      "Dê um nome a ele e defina as regras de gastos que ele deve seguir.",
    "Agent name": "Nome do agente",
    "e.g. Support Bot": "ex.: Bot de Suporte",
    "Daily budget (USDC)": "Orçamento diário (USDC)",
    "Max per payment (USDC)": "Máximo por pagamento (USDC)",
    "Require my approval above (USDC)":
      "Exigir minha aprovação acima de (USDC)",
    "Starting allowance (USDC, optional)": "Mesada inicial (USDC, opcional)",
    "Allowed recipients (optional — leave blank to allow any)":
      "Destinatários permitidos (opcional — deixe em branco para permitir qualquer um)",
    "comma-separated wallet addresses":
      "endereços de carteira separados por vírgula",
    Cancel: "Cancelar",
    "Creating…": "Criando…",
    // Agent detail
    Back: "Voltar",
    "Loading agent…": "Carregando agente…",
    "Connect a wallet first.": "Conecte uma carteira primeiro.",
    "Enter a recipient wallet address.":
      "Digite o endereço da carteira do destinatário.",
    "spent of": "gasto de",
    "daily budget": "do orçamento diário",
    "Spending rules": "Regras de gastos",
    "Edit rules": "Editar regras",
    "Daily budget:": "Orçamento diário:",
    every: "a cada",
    "Max per payment:": "Máximo por pagamento:",
    "Needs my approval above:": "Precisa da minha aprovação acima de:",
    "Allowed recipients:": "Destinatários permitidos:",
    "{n} approved wallet(s)": "{n} carteira(s) aprovada(s)",
    "any wallet": "qualquer carteira",
    "Require approval above (USDC)": "Exigir aprovação acima de (USDC)",
    "Allowed recipients (optional)": "Destinatários permitidos (opcional)",
    "comma-separated addresses": "endereços separados por vírgula",
    "Save rules": "Salvar regras",
    "Saving…": "Salvando…",
    "Make a test payment": "Fazer um pagamento de teste",
    "See the rules in action — a payment within budget goes straight through; a blocked or over-threshold one shows up below and in Activity.":
      "Veja as regras em ação — um pagamento dentro do orçamento passa direto; um bloqueado ou acima do limite aparece abaixo e em Atividade.",
    "Recipient wallet": "Carteira do destinatário",
    "wallet address": "endereço da carteira",
    "Amount (USDC)": "Valor (USDC)",
    "Payment sent.": "Pagamento enviado.",
    "Above the approval threshold — sent to your approvals inbox.":
      "Acima do limite de aprovação — enviado para sua caixa de aprovações.",
    "Sending…": "Enviando…",
    "Send payment": "Enviar pagamento",
    "Waiting on your approval": "Aguardando sua aprovação",
    Pay: "Pagar",
    to: "para",
    Approve: "Aprovar",
    // Approvals inbox
    "Agent not found.": "Agente não encontrado.",
    "Payments above an agent's approval threshold wait here for your sign-off.":
      "Pagamentos acima do limite de aprovação de um agente aguardam aqui pela sua autorização.",
    "Nothing needs your approval.": "Nada precisa da sua aprovação.",
    "wants to pay": "quer pagar",
    "Approving…": "Aprovando…",
    // Onboarding
    "Missing wallet or mint.": "Carteira ou mint ausente.",
    "Create account": "Criar conta",
    "Add funds": "Adicionar fundos",
    Done: "Concluído",
    "Welcome to Agen": "Bem-vindo ao Agen",
    "Give AI agents a spending allowance you control — daily budgets, per-payment limits, and approvals for anything larger. Let's set up your company account.":
      "Dê aos agentes de IA uma mesada de gastos que você controla — orçamentos diários, limites por pagamento e aprovações para qualquer valor maior. Vamos configurar a conta da sua empresa.",
    "Setting up…": "Configurando…",
    "Create your company account": "Criar a conta da sua empresa",
    "We've minted 10,000 test USDC to your wallet for devnet testing. Move some into your company account so agents can start spending from it.":
      "Cunhamos 10.000 USDC de teste na sua carteira para testes na devnet. Transfira uma parte para a conta da sua empresa para que os agentes possam começar a gastar a partir dela.",
    "Adding…": "Adicionando…",
    "You're all set": "Tudo pronto",
    "Your company account is funded and ready. Add your first agent to give it a spending allowance.":
      "A conta da sua empresa está com saldo e pronta. Adicione seu primeiro agente e dê a ele uma mesada de gastos.",
    "Go to overview": "Ir para a visão geral",
    // Progress ring
    "of daily": "do diário",
  },
  es: {
    // Nav
    Overview: "Resumen",
    Approvals: "Aprobaciones",
    // Home
    "Company balance": "Saldo de la empresa",
    Agents: "Agentes",
    "Needs approval": "Necesita aprobación",
    "Spent this period": "Gastado en este período",
    View: "Ver",
    "Your agents": "Tus agentes",
    "Add agent": "Agregar agente",
    "No agents yet": "Aún no hay agentes",
    "Add your first AI agent and give it a spending allowance.":
      "Agrega tu primer agente de IA y dale una asignación de gastos.",
    // Agent card
    Active: "Activo",
    "Spent today": "Gastado hoy",
    "Trust score": "Puntuación de confianza",
    Funded: "Financiado",
    // Add agent flow
    "Connect a wallet and make sure your company account is funded.":
      "Conecta una billetera y asegúrate de que la cuenta de tu empresa tenga fondos.",
    "Give your agent a name.": "Ponle un nombre a tu agente.",
    "Add an agent": "Agregar un agente",
    "Give it a name and set the spending rules it has to follow.":
      "Ponle un nombre y define las reglas de gasto que debe seguir.",
    "Agent name": "Nombre del agente",
    "e.g. Support Bot": "p. ej.: Bot de Soporte",
    "Daily budget (USDC)": "Presupuesto diario (USDC)",
    "Max per payment (USDC)": "Máximo por pago (USDC)",
    "Require my approval above (USDC)":
      "Requerir mi aprobación por encima de (USDC)",
    "Starting allowance (USDC, optional)":
      "Asignación inicial (USDC, opcional)",
    "Allowed recipients (optional — leave blank to allow any)":
      "Destinatarios permitidos (opcional — deja en blanco para permitir cualquiera)",
    "comma-separated wallet addresses":
      "direcciones de billetera separadas por comas",
    Cancel: "Cancelar",
    "Creating…": "Creando…",
    // Agent detail
    Back: "Volver",
    "Loading agent…": "Cargando agente…",
    "Connect a wallet first.": "Conecta una billetera primero.",
    "Enter a recipient wallet address.":
      "Ingresa la dirección de billetera del destinatario.",
    "spent of": "gastado de",
    "daily budget": "del presupuesto diario",
    "Spending rules": "Reglas de gasto",
    "Edit rules": "Editar reglas",
    "Daily budget:": "Presupuesto diario:",
    every: "cada",
    "Max per payment:": "Máximo por pago:",
    "Needs my approval above:": "Necesita mi aprobación por encima de:",
    "Allowed recipients:": "Destinatarios permitidos:",
    "{n} approved wallet(s)": "{n} billetera(s) aprobada(s)",
    "any wallet": "cualquier billetera",
    "Require approval above (USDC)": "Requerir aprobación por encima de (USDC)",
    "Allowed recipients (optional)": "Destinatarios permitidos (opcional)",
    "comma-separated addresses": "direcciones separadas por comas",
    "Save rules": "Guardar reglas",
    "Saving…": "Guardando…",
    "Make a test payment": "Hacer un pago de prueba",
    "See the rules in action — a payment within budget goes straight through; a blocked or over-threshold one shows up below and in Activity.":
      "Ve las reglas en acción — un pago dentro del presupuesto pasa directo; uno bloqueado o por encima del límite aparece abajo y en Actividad.",
    "Recipient wallet": "Billetera del destinatario",
    "wallet address": "dirección de billetera",
    "Amount (USDC)": "Monto (USDC)",
    "Payment sent.": "Pago enviado.",
    "Above the approval threshold — sent to your approvals inbox.":
      "Por encima del umbral de aprobación — enviado a tu bandeja de aprobaciones.",
    "Sending…": "Enviando…",
    "Send payment": "Enviar pago",
    "Waiting on your approval": "Esperando tu aprobación",
    Pay: "Pagar",
    to: "a",
    Approve: "Aprobar",
    // Approvals inbox
    "Agent not found.": "Agente no encontrado.",
    "Payments above an agent's approval threshold wait here for your sign-off.":
      "Los pagos por encima del umbral de aprobación de un agente esperan aquí tu autorización.",
    "Nothing needs your approval.": "Nada necesita tu aprobación.",
    "wants to pay": "quiere pagar",
    "Approving…": "Aprobando…",
    // Onboarding
    "Missing wallet or mint.": "Falta la billetera o el mint.",
    "Create account": "Crear cuenta",
    "Add funds": "Agregar fondos",
    Done: "Listo",
    "Welcome to Agen": "Bienvenido a Agen",
    "Give AI agents a spending allowance you control — daily budgets, per-payment limits, and approvals for anything larger. Let's set up your company account.":
      "Dales a los agentes de IA una asignación de gastos que tú controlas — presupuestos diarios, límites por pago y aprobaciones para cualquier monto mayor. Configuremos la cuenta de tu empresa.",
    "Setting up…": "Configurando…",
    "Create your company account": "Crear la cuenta de tu empresa",
    "We've minted 10,000 test USDC to your wallet for devnet testing. Move some into your company account so agents can start spending from it.":
      "Acuñamos 10.000 USDC de prueba en tu billetera para pruebas en devnet. Transfiere una parte a la cuenta de tu empresa para que los agentes puedan empezar a gastar desde ella.",
    "Adding…": "Agregando…",
    "You're all set": "Todo listo",
    "Your company account is funded and ready. Add your first agent to give it a spending allowance.":
      "La cuenta de tu empresa tiene fondos y está lista. Agrega tu primer agente para darle una asignación de gastos.",
    "Go to overview": "Ir al resumen",
    // Progress ring
    "of daily": "del diario",
  },
};
