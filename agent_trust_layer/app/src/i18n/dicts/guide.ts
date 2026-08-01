import type { NamespaceDict } from "../types";

export const guide: NamespaceDict = {
  pt: {
    // Chrome
    "How we built Agen": "Como construímos o Agen",
    "Distilled from the build journal at":
      "Destilado do diário de construção em",
    "Workshop transcripts coming soon — these are the reconstructed prompts.":
      "Transcrições do workshop em breve — estes são os prompts reconstruídos.",
    Tip: "Dica",
    "Copy prompt": "Copiar prompt",
    copy: "copiar",
    copied: "copiado",
    "prompt in English — paste as-is": "prompt em inglês — cole como está",
    // Phases
    Research: "Pesquisa",
    Design: "Design",
    Build: "Construção",
    Test: "Teste",
    Ship: "Lançamento",
    Audit: "Auditoria",
    Improve: "Melhoria",
    Package: "Empacotamento",
    Polish: "Polimento",
    // Intro
    "Agen was vibecoded in one workshop session using Solana AI Kit — Claude Code plus Solana-specific rules, skills, and agent teams. These are the steps and the actual style of prompts that took it from blank repo to a deployed, audited, seeded devnet product. Steal this playbook.":
      "O Agen foi vibecoded em uma única sessão de workshop usando o Solana AI Kit — Claude Code mais regras, skills e times de agentes específicos para Solana. Estes são os passos e o estilo real de prompts que o levaram de repositório vazio a um produto na devnet: implantado, auditado e populado. Roube este playbook.",
    // 1 Research
    "Validate before you build": "Valide antes de construir",
    "We started with market research, not code. The Colosseum Copilot skill searched 5,400+ past hackathon projects: the 'Solana AI agent infrastructure' cluster had 325 projects and a ~4.3% win rate — a red ocean. Winners overindexed on stablecoin payments and real infrastructure.":
      "Começamos com pesquisa de mercado, não código. A skill Colosseum Copilot vasculhou mais de 5.400 projetos de hackathons anteriores: o cluster de 'infraestrutura de agentes de IA na Solana' tinha 325 projetos e uma taxa de vitória de ~4,3% — um oceano vermelho. Os vencedores se concentravam em pagamentos com stablecoins e infraestrutura de verdade.",
    "Use Colosseum Copilot to research agentic payments on Solana. What's saturated, what actually wins, and where's the gap worth building in?":
      "Use o Colosseum Copilot para pesquisar pagamentos agênticos na Solana. O que está saturado, o que realmente vence e onde está a lacuna que vale a pena construir?",
    "A crowded category isn't a stop sign — it tells you exactly what the baseline is. Find the axis nobody else is on.":
      "Uma categoria lotada não é um sinal de pare — ela mostra exatamente qual é o padrão. Encontre o eixo em que ninguém mais está.",
    // 2 Research
    "Survive the competitor check": "Sobreviva à checagem de concorrentes",
    "Mid-research we found Mercantill had already shipped a similar spend-control idea and won money with it. Instead of pivoting away, we sharpened the moat: fully non-custodial policy vaults plus portable on-chain agent reputation — a data network effect competitors can't copy overnight.":
      "No meio da pesquisa, descobrimos que a Mercantill já havia lançado uma ideia parecida de controle de gastos e ganhado prêmio com ela. Em vez de mudar de rumo, afiamos o diferencial: cofres de política totalmente não-custodiais mais reputação de agente on-chain e portátil — um efeito de rede de dados que os concorrentes não copiam da noite para o dia.",
    "Someone already built almost this and placed 4th. Be blunt: what is our actual moat, and is it worth building anyway?":
      "Alguém já construiu quase isso e ficou em 4º lugar. Seja direto: qual é o nosso diferencial real e ainda vale a pena construir?",
    "Ask the model to argue against your idea. The moat you can defend in one sentence is the one that survives judging.":
      "Peça ao modelo para argumentar contra a sua ideia. O diferencial que você defende em uma frase é o que sobrevive à avaliação.",
    // 3 Design
    "Lock the account model first": "Trave o modelo de contas primeiro",
    "Before any handler code, a solana-architect agent designed the four core accounts — Treasury, AgentCompartment, Policy, ReputationRecord — with PDA seeds that structurally isolate each agent (blast radius = its own compartment, never the org treasury).":
      "Antes de qualquer código de handler, um agente solana-architect desenhou as quatro contas centrais — Treasury, AgentCompartment, Policy, ReputationRecord — com seeds de PDA que isolam estruturalmente cada agente (raio de impacto = seu próprio compartimento, nunca a tesouraria da org).",
    "Create an agent team: solana-architect designs the account model for per-agent spend compartments with policy caps and portable reputation. Seeds and sizes before any code.":
      "Crie um time de agentes: o solana-architect desenha o modelo de contas para compartimentos de gasto por agente, com limites de política e reputação portátil. Seeds e tamanhos antes de qualquer código.",
    "Account layout is the hardest thing to change after deploy. Spend your design tokens there — reserve bytes for upgrades (_reserved fields saved us later).":
      "O layout das contas é a coisa mais difícil de mudar depois do deploy. Gaste seu esforço de design ali — reserve bytes para upgrades (os campos _reserved nos salvaram depois).",
    // 4 Build
    "Build inside guardrails": "Construa dentro das proteções",
    "The kit's rules files (anchor.md, rust.md) enforce checked arithmetic, stored PDA bumps, no unwrap(), transfer_checked. All 9 original instructions were written under those rules — and when three contexts blew the 4KB BPF stack (ATL-STACK-1), the fix was the documented one: Box the heavy accounts.":
      "Os arquivos de regras do kit (anchor.md, rust.md) exigem aritmética checada, bumps de PDA armazenados, nada de unwrap(), transfer_checked. Todas as 9 instruções originais foram escritas sob essas regras — e quando três contextos estouraram a stack BPF de 4KB (ATL-STACK-1), a correção foi a documentada: usar Box nas contas pesadas.",
    "Implement the program: initialize_treasury, deposit, create_compartment, agent_spend with recorded (not reverted) policy blocks, human approval above a threshold. Follow the repo rules.":
      "Implemente o programa: initialize_treasury, deposit, create_compartment, agent_spend com bloqueios de política registrados (não revertidos), aprovação humana acima de um limite. Siga as regras do repositório.",
    "Encode your non-negotiables (checked math, account validation) as rules files, not memory. The model can't forget what's in its context every turn.":
      "Codifique seus inegociáveis (matemática checada, validação de contas) como arquivos de regras, não como memória. O modelo não esquece o que está no contexto dele a cada turno.",
    // 5 Test
    "Test like an adversary, in parallel":
      "Teste como um adversário, em paralelo",
    "Two agent teammates ran concurrently: qa-litesvm wrote in-process LiteSVM tests for every instruction and block path, while fuzz-trident encoded the money invariants (conservation, cap-safety, isolation) and hammered them — 100k+ invocations, zero panics. 65 unit tests today.":
      "Dois agentes de time rodaram em paralelo: o qa-litesvm escreveu testes LiteSVM in-process para cada instrução e caminho de bloqueio, enquanto o fuzz-trident codificou os invariantes de dinheiro (conservação, segurança de limites, isolamento) e os martelou — mais de 100 mil invocações, zero panics. 65 testes unitários hoje.",
    "Spawn qa-litesvm to cover every instruction including the blocked paths, and fuzz-trident to encode conservation and cap-safety invariants. Run them in parallel while we keep building.":
      "Crie o qa-litesvm para cobrir cada instrução, incluindo os caminhos bloqueados, e o fuzz-trident para codificar os invariantes de conservação e segurança de limites. Rode-os em paralelo enquanto seguimos construindo.",
    "Use LiteSVM or Mollusk, not solana-test-validator — in-process tests run in milliseconds, so the model actually runs them after every change.":
      "Use LiteSVM ou Mollusk, não o solana-test-validator — testes in-process rodam em milissegundos, então o modelo realmente os executa a cada mudança.",
    // 6 Ship
    "Deploy, then simplify": "Faça o deploy e depois simplifique",
    "Deployed to devnet with the IDL published on-chain, plus an 'Advanced' dashboard of raw instruction cards. First feedback: too technical. So a second UI — Studio mode — renders the same accounts as plain language: agents, allowances, approvals. Same program, two audiences.":
      "Deploy na devnet com o IDL publicado on-chain, mais um painel 'Avançado' de cards de instrução crus. Primeiro feedback: técnico demais. Então uma segunda UI — o modo Studio — mostra as mesmas contas em linguagem simples: agentes, mesadas, aprovações. Mesmo programa, dois públicos.",
    "This dashboard is for protocol engineers. Add a simple mode a non-crypto founder can use: name agents, give them an allowance, approve big spends.":
      "Este painel é para engenheiros de protocolo. Adicione um modo simples que um fundador não-cripto consiga usar: nomear agentes, dar uma mesada, aprovar gastos grandes.",
    "Judges and users see the simple mode; you debug in the advanced one. Build both on one read layer and it's nearly free.":
      "Jurados e usuários veem o modo simples; você depura no avançado. Construa os dois sobre uma única camada de leitura e sai quase de graça.",
    // 7 Audit
    "Audit before you brag": "Audite antes de se gabar",
    "Three parallel auditors (program, economic logic, infra/supply-chain) plus /audit-solana. The program came back clean-ish (two guards added: cosigner-independence, stale-pending) — but the infra auditor found the scary stuff: a live API key and a keypair sitting in committable files. Fixed before the first real commit.":
      "Três auditores em paralelo (programa, lógica econômica, infra/cadeia de suprimentos) mais o /audit-solana. O programa voltou quase limpo (duas proteções adicionadas: independência do co-signatário, pending obsoleto) — mas o auditor de infra achou o que assusta: uma API key ativa e um keypair em arquivos que iriam para o commit. Corrigidos antes do primeiro commit de verdade.",
    "Run an audit-and-fix team: program security, economic exploits, and infra/supply-chain. Treat anything committable holding a secret as critical.":
      "Rode um time de auditar-e-corrigir: segurança do programa, exploits econômicos e infra/cadeia de suprimentos. Trate como crítico qualquer coisa comitável que contenha um segredo.",
    "Program audits find bugs; infra audits find the API key you pasted at 2am. Run both — and gitignore before your first commit, not after.":
      "Auditorias de programa acham bugs; auditorias de infra acham a API key que você colou às 2 da manhã. Rode as duas — e coloque no gitignore antes do primeiro commit, não depois.",
    // 8 Improve
    "Make the idea earn money": "Faça a ideia gerar receita",
    "The final pass reworked the idea itself: 'sponsored rules' — brands fund on-chain rebate campaigns tied to their destinations, orgs clip coupons for their agents, and the protocol skims basis points at funding time. Plus a co-signer marketplace. One devnet hot-upgrade later, it's live.":
      "A passada final retrabalhou a própria ideia: 'regras patrocinadas' — marcas financiam campanhas de reembolso on-chain ligadas aos seus destinos, orgs resgatam cupons para seus agentes, e o protocolo retém alguns basis points no momento do financiamento. Mais um mercado de co-signatários. Um hot-upgrade na devnet depois, está no ar.",
    "Give me novel monetization ideas that make sense for this — something Solana-centric people would actually use. It's OK if we have to rework the program.":
      "Me dê ideias inéditas de monetização que façam sentido para isto — algo que gente do ecossistema Solana realmente usaria. Tudo bem se tivermos que retrabalhar o programa.",
    "Monetization bolted on reads as a slide; monetization in the instruction set reads as a product.":
      "Monetização parafusada por cima parece um slide; monetização no conjunto de instruções parece um produto.",
    // 9 Package
    "Package like a winner": "Empacote como vencedor",
    "Release pass: hardened gitignore and pinned CI before the first public commit, a seeded devnet (200+ transactions of realistic activity), the wallet-less Explorer you're looking at, a real README with architecture diagrams, and docs — including the build journal this timeline is distilled from.":
      "Passada de release: gitignore reforçado e CI travado antes do primeiro commit público, uma devnet populada (200+ transações de atividade realista), o Explorer sem carteira que você está vendo, um README de verdade com diagramas de arquitetura e docs — incluindo o diário de construção do qual esta linha do tempo foi destilada.",
    "Final release run: seed devnet with realistic activity, add a public explorer, scan for disclosure risks, and write docs a newcomer can follow.":
      "Rodada final de release: popule a devnet com atividade realista, adicione um explorer público, escaneie riscos de vazamento e escreva docs que um iniciante consiga seguir.",
    "The last 10% — README, live data, a demo that loads without a wallet — is what separates 'cool repo' from 'winner'.":
      "Os últimos 10% — README, dados ao vivo, uma demo que carrega sem carteira — é o que separa 'repositório legal' de 'vencedor'.",
    // 10 Polish
    "Sweat the demo path": "Capriche no caminho da demo",
    "After everything worked, we tuned the path a viewer actually walks: the app lands on the wallet-less Explorer and paints a baked on-chain snapshot in well under a second — real numbers before any RPC answers — then hydrates live. Heavy modes lazy-load behind it, the activity feed caches between tab switches instead of re-downloading history, polling pauses when the tab is hidden, and the seeder ran extra waves so devnet looks alive — including topping compartments back up when demo agents spent them down.":
      "Depois que tudo funcionou, ajustamos o caminho que o espectador realmente percorre: o app abre no Explorer sem carteira e pinta um snapshot on-chain pré-gerado em bem menos de um segundo — números reais antes de qualquer resposta de RPC — e depois hidrata ao vivo. Os modos pesados carregam sob demanda por trás dele, o feed de atividade fica em cache entre as abas em vez de rebaixar o histórico, o polling pausa quando a aba está oculta, e o seeder rodou ondas extras para a devnet parecer viva — inclusive recarregando compartimentos quando os agentes de demo os esvaziavam.",
    "Seed even more devnet usage data, and review whether we're being efficient with caching so everything feels smooth.":
      "Popule ainda mais dados de uso na devnet e revise se estamos sendo eficientes com cache para tudo ficar fluido.",
    "Judges never see your architecture first — they see whether the first ten seconds load fast and look alive. Budget real time for exactly that.":
      "Os jurados nunca veem sua arquitetura primeiro — eles veem se os primeiros dez segundos carregam rápido e parecem vivos. Reserve tempo de verdade para exatamente isso.",
  },
  es: {
    "How we built Agen": "Cómo construimos Agen",
    "Distilled from the build journal at":
      "Destilado del diario de construcción en",
    "Workshop transcripts coming soon — these are the reconstructed prompts.":
      "Transcripciones del taller próximamente — estos son los prompts reconstruidos.",
    Tip: "Consejo",
    "Copy prompt": "Copiar prompt",
    copy: "copiar",
    copied: "copiado",
    "prompt in English — paste as-is": "prompt en inglés — pégalo tal cual",
    Research: "Investigación",
    Design: "Diseño",
    Build: "Construcción",
    Test: "Prueba",
    Ship: "Lanzamiento",
    Audit: "Auditoría",
    Improve: "Mejora",
    Package: "Empaquetado",
    Polish: "Pulido",
    "Agen was vibecoded in one workshop session using Solana AI Kit — Claude Code plus Solana-specific rules, skills, and agent teams. These are the steps and the actual style of prompts that took it from blank repo to a deployed, audited, seeded devnet product. Steal this playbook.":
      "Agen se vibecodeó en una sola sesión de taller usando Solana AI Kit — Claude Code más reglas, skills y equipos de agentes específicos de Solana. Estos son los pasos y el estilo real de prompts que lo llevaron de un repo vacío a un producto en devnet: desplegado, auditado y poblado. Roba este playbook.",
    "Validate before you build": "Valida antes de construir",
    "We started with market research, not code. The Colosseum Copilot skill searched 5,400+ past hackathon projects: the 'Solana AI agent infrastructure' cluster had 325 projects and a ~4.3% win rate — a red ocean. Winners overindexed on stablecoin payments and real infrastructure.":
      "Empezamos con investigación de mercado, no con código. La skill Colosseum Copilot buscó en más de 5.400 proyectos de hackathons anteriores: el clúster de 'infraestructura de agentes de IA en Solana' tenía 325 proyectos y una tasa de éxito de ~4,3% — un océano rojo. Los ganadores se concentraban en pagos con stablecoins e infraestructura real.",
    "Use Colosseum Copilot to research agentic payments on Solana. What's saturated, what actually wins, and where's the gap worth building in?":
      "Usa Colosseum Copilot para investigar pagos agénticos en Solana. Qué está saturado, qué gana de verdad y dónde está el hueco que vale la pena construir.",
    "A crowded category isn't a stop sign — it tells you exactly what the baseline is. Find the axis nobody else is on.":
      "Una categoría saturada no es una señal de alto — te dice exactamente cuál es el punto de partida. Encuentra el eje en el que nadie más está.",
    "Survive the competitor check": "Sobrevive al chequeo de competidores",
    "Mid-research we found Mercantill had already shipped a similar spend-control idea and won money with it. Instead of pivoting away, we sharpened the moat: fully non-custodial policy vaults plus portable on-chain agent reputation — a data network effect competitors can't copy overnight.":
      "A mitad de la investigación descubrimos que Mercantill ya había lanzado una idea similar de control de gasto y había ganado premio con ella. En vez de pivotar, afilamos la ventaja: bóvedas de política totalmente no custodiadas más reputación de agente on-chain y portátil — un efecto de red de datos que los competidores no copian de la noche a la mañana.",
    "Someone already built almost this and placed 4th. Be blunt: what is our actual moat, and is it worth building anyway?":
      "Alguien ya construyó casi esto y quedó en 4º lugar. Sé directo: cuál es nuestra ventaja real y ¿vale la pena construirlo igual?",
    "Ask the model to argue against your idea. The moat you can defend in one sentence is the one that survives judging.":
      "Pídele al modelo que argumente en contra de tu idea. La ventaja que puedes defender en una frase es la que sobrevive a la evaluación.",
    "Lock the account model first": "Fija primero el modelo de cuentas",
    "Before any handler code, a solana-architect agent designed the four core accounts — Treasury, AgentCompartment, Policy, ReputationRecord — with PDA seeds that structurally isolate each agent (blast radius = its own compartment, never the org treasury).":
      "Antes de cualquier código de handler, un agente solana-architect diseñó las cuatro cuentas centrales — Treasury, AgentCompartment, Policy, ReputationRecord — con seeds de PDA que aíslan estructuralmente a cada agente (radio de impacto = su propio compartimento, nunca la tesorería de la org).",
    "Create an agent team: solana-architect designs the account model for per-agent spend compartments with policy caps and portable reputation. Seeds and sizes before any code.":
      "Crea un equipo de agentes: solana-architect diseña el modelo de cuentas para compartimentos de gasto por agente, con límites de política y reputación portátil. Seeds y tamaños antes de cualquier código.",
    "Account layout is the hardest thing to change after deploy. Spend your design tokens there — reserve bytes for upgrades (_reserved fields saved us later).":
      "El layout de las cuentas es lo más difícil de cambiar tras el deploy. Invierte tu esfuerzo de diseño ahí — reserva bytes para upgrades (los campos _reserved nos salvaron después).",
    "Build inside guardrails": "Construye dentro de las barreras",
    "The kit's rules files (anchor.md, rust.md) enforce checked arithmetic, stored PDA bumps, no unwrap(), transfer_checked. All 9 original instructions were written under those rules — and when three contexts blew the 4KB BPF stack (ATL-STACK-1), the fix was the documented one: Box the heavy accounts.":
      "Los archivos de reglas del kit (anchor.md, rust.md) exigen aritmética chequeada, bumps de PDA almacenados, nada de unwrap(), transfer_checked. Las 9 instrucciones originales se escribieron bajo esas reglas — y cuando tres contextos reventaron la stack BPF de 4KB (ATL-STACK-1), la solución fue la documentada: usar Box en las cuentas pesadas.",
    "Implement the program: initialize_treasury, deposit, create_compartment, agent_spend with recorded (not reverted) policy blocks, human approval above a threshold. Follow the repo rules.":
      "Implementa el programa: initialize_treasury, deposit, create_compartment, agent_spend con bloqueos de política registrados (no revertidos), aprobación humana por encima de un umbral. Sigue las reglas del repo.",
    "Encode your non-negotiables (checked math, account validation) as rules files, not memory. The model can't forget what's in its context every turn.":
      "Codifica tus innegociables (matemática chequeada, validación de cuentas) como archivos de reglas, no como memoria. El modelo no olvida lo que está en su contexto en cada turno.",
    "Test like an adversary, in parallel":
      "Prueba como un adversario, en paralelo",
    "Two agent teammates ran concurrently: qa-litesvm wrote in-process LiteSVM tests for every instruction and block path, while fuzz-trident encoded the money invariants (conservation, cap-safety, isolation) and hammered them — 100k+ invocations, zero panics. 65 unit tests today.":
      "Dos agentes del equipo corrieron en paralelo: qa-litesvm escribió pruebas LiteSVM in-process para cada instrucción y ruta de bloqueo, mientras fuzz-trident codificó los invariantes de dinero (conservación, seguridad de límites, aislamiento) y los machacó — más de 100 mil invocaciones, cero panics. 65 pruebas unitarias hoy.",
    "Spawn qa-litesvm to cover every instruction including the blocked paths, and fuzz-trident to encode conservation and cap-safety invariants. Run them in parallel while we keep building.":
      "Crea qa-litesvm para cubrir cada instrucción, incluidas las rutas bloqueadas, y fuzz-trident para codificar los invariantes de conservación y seguridad de límites. Córrelos en paralelo mientras seguimos construyendo.",
    "Use LiteSVM or Mollusk, not solana-test-validator — in-process tests run in milliseconds, so the model actually runs them after every change.":
      "Usa LiteSVM o Mollusk, no solana-test-validator — las pruebas in-process corren en milisegundos, así que el modelo de verdad las ejecuta tras cada cambio.",
    "Deploy, then simplify": "Despliega y luego simplifica",
    "Deployed to devnet with the IDL published on-chain, plus an 'Advanced' dashboard of raw instruction cards. First feedback: too technical. So a second UI — Studio mode — renders the same accounts as plain language: agents, allowances, approvals. Same program, two audiences.":
      "Deploy en devnet con el IDL publicado on-chain, más un panel 'Avanzado' de tarjetas de instrucción crudas. Primer feedback: demasiado técnico. Así que una segunda UI — el modo Studio — muestra las mismas cuentas en lenguaje sencillo: agentes, asignaciones, aprobaciones. Mismo programa, dos audiencias.",
    "This dashboard is for protocol engineers. Add a simple mode a non-crypto founder can use: name agents, give them an allowance, approve big spends.":
      "Este panel es para ingenieros de protocolo. Agrega un modo simple que un fundador no-cripto pueda usar: nombrar agentes, darles una asignación, aprobar gastos grandes.",
    "Judges and users see the simple mode; you debug in the advanced one. Build both on one read layer and it's nearly free.":
      "Jueces y usuarios ven el modo simple; tú depuras en el avanzado. Construye ambos sobre una sola capa de lectura y sale casi gratis.",
    "Audit before you brag": "Audita antes de presumir",
    "Three parallel auditors (program, economic logic, infra/supply-chain) plus /audit-solana. The program came back clean-ish (two guards added: cosigner-independence, stale-pending) — but the infra auditor found the scary stuff: a live API key and a keypair sitting in committable files. Fixed before the first real commit.":
      "Tres auditores en paralelo (programa, lógica económica, infra/cadena de suministro) más /audit-solana. El programa volvió casi limpio (dos protecciones añadidas: independencia del co-firmante, pending obsoleto) — pero el auditor de infra encontró lo que da miedo: una API key activa y un keypair en archivos que irían al commit. Corregidos antes del primer commit real.",
    "Run an audit-and-fix team: program security, economic exploits, and infra/supply-chain. Treat anything committable holding a secret as critical.":
      "Corre un equipo de auditar-y-corregir: seguridad del programa, exploits económicos e infra/cadena de suministro. Trata como crítico cualquier cosa comiteable que contenga un secreto.",
    "Program audits find bugs; infra audits find the API key you pasted at 2am. Run both — and gitignore before your first commit, not after.":
      "Las auditorías de programa encuentran bugs; las de infra encuentran la API key que pegaste a las 2 a. m. Corre ambas — y usa gitignore antes de tu primer commit, no después.",
    "Make the idea earn money": "Haz que la idea genere dinero",
    "The final pass reworked the idea itself: 'sponsored rules' — brands fund on-chain rebate campaigns tied to their destinations, orgs clip coupons for their agents, and the protocol skims basis points at funding time. Plus a co-signer marketplace. One devnet hot-upgrade later, it's live.":
      "La pasada final reformuló la idea misma: 'reglas patrocinadas' — las marcas financian campañas de reembolso on-chain ligadas a sus destinos, las orgs recortan cupones para sus agentes, y el protocolo retiene unos basis points al financiar. Más un mercado de co-firmantes. Un hot-upgrade en devnet después, está en vivo.",
    "Give me novel monetization ideas that make sense for this — something Solana-centric people would actually use. It's OK if we have to rework the program.":
      "Dame ideas novedosas de monetización que tengan sentido para esto — algo que la gente del ecosistema Solana realmente usaría. Está bien si hay que reformular el programa.",
    "Monetization bolted on reads as a slide; monetization in the instruction set reads as a product.":
      "La monetización atornillada por encima se lee como una diapositiva; la monetización en el conjunto de instrucciones se lee como un producto.",
    "Package like a winner": "Empaqueta como ganador",
    "Release pass: hardened gitignore and pinned CI before the first public commit, a seeded devnet (200+ transactions of realistic activity), the wallet-less Explorer you're looking at, a real README with architecture diagrams, and docs — including the build journal this timeline is distilled from.":
      "Pasada de release: gitignore reforzado y CI fijado antes del primer commit público, una devnet poblada (200+ transacciones de actividad realista), el Explorer sin billetera que estás viendo, un README de verdad con diagramas de arquitectura y docs — incluido el diario de construcción del que se destiló esta línea de tiempo.",
    "Final release run: seed devnet with realistic activity, add a public explorer, scan for disclosure risks, and write docs a newcomer can follow.":
      "Corrida final de release: pobla la devnet con actividad realista, agrega un explorer público, escanea riesgos de filtración y escribe docs que un principiante pueda seguir.",
    "The last 10% — README, live data, a demo that loads without a wallet — is what separates 'cool repo' from 'winner'.":
      "El último 10% — README, datos en vivo, una demo que carga sin billetera — es lo que separa 'repo genial' de 'ganador'.",
    "Sweat the demo path": "Cuida el camino de la demo",
    "After everything worked, we tuned the path a viewer actually walks: the app lands on the wallet-less Explorer and paints a baked on-chain snapshot in well under a second — real numbers before any RPC answers — then hydrates live. Heavy modes lazy-load behind it, the activity feed caches between tab switches instead of re-downloading history, polling pauses when the tab is hidden, and the seeder ran extra waves so devnet looks alive — including topping compartments back up when demo agents spent them down.":
      "Después de que todo funcionó, ajustamos el camino que el espectador realmente recorre: la app abre en el Explorer sin billetera y pinta un snapshot on-chain pregenerado en bastante menos de un segundo — números reales antes de que responda cualquier RPC — y luego hidrata en vivo. Los modos pesados cargan bajo demanda detrás, el feed de actividad queda en caché entre pestañas en vez de volver a descargar el historial, el polling se pausa cuando la pestaña está oculta, y el seeder corrió oleadas extra para que la devnet se vea viva — incluyendo recargar compartimentos cuando los agentes de demo los vaciaban.",
    "Seed even more devnet usage data, and review whether we're being efficient with caching so everything feels smooth.":
      "Pobla aún más datos de uso en devnet y revisa si estamos siendo eficientes con el caché para que todo se sienta fluido.",
    "Judges never see your architecture first — they see whether the first ten seconds load fast and look alive. Budget real time for exactly that.":
      "Los jueces nunca ven tu arquitectura primero — ven si los primeros diez segundos cargan rápido y se ven vivos. Reserva tiempo real para exactamente eso.",
  },
};
