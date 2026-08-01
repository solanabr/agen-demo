# Roteiro de narração — vídeo demo (pt-BR)

Texto para ler em voz alta, ~4 minutos. Ações de tela entre [colchetes]. Antes de gravar: siga o checklist de preparação do `DEMO-SCRIPT.md` (dry-run no Studio com sua carteira: limite diário 100, máximo por transação 25, aprovação acima de 50 — os três valores do beat 4 dependem disso). Dica: deixe o app em PT pelo seletor do topo — a narração e a tela ficam na mesma língua.

---

## 1. Abertura (0:00–0:20)

[Tela: agen-demo-bootcamp.vercel.app abrindo em aba anônima — sem carteira]

> Agentes de IA estão ganhando carteira mais rápido do que qualquer um está construindo governança pra eles. Hoje você tem duas opções ruins: entregar a chave privada pro agente e torcer, ou aprovar cada pagamento na mão. O Agen é o meio do caminho: uma camada de controle de gastos na Solana, não-custodial, onde o agente recebe dinheiro — mas nunca as chaves.

## 2. Explorer — sem carteira (0:20–1:20)

[A página já abriu no Explorar → Visão geral, populada instantaneamente]

> Isso que vocês estão vendo é devnet ao vivo — sem mock e sem carteira conectada. O app abre em menos de um segundo porque a primeira pintura vem de um snapshot on-chain, e hidrata com dados ao vivo em seguida. Seis organizações, dezoito agentes, centenas de transações reais: gastos liquidados, violações bloqueadas, aprovações humanas.

[Clicar em "Campanhas"]

> Aqui está a parte que transforma isso num produto: regras patrocinadas — cupons para agentes. Uma marca — imagina a Helius, a Jupiter — financia um pool de rebate on-chain amarrado aos endereços dela. A organização "recorta o cupom" pros seus agentes, e o agente que paga aquele fornecedor dentro da política ganha cashback direto no compartimento. O protocolo cobra basis points no momento do funding — esse é o modelo de receita. Olha esse pool: o saldo já está abaixo do total financiado porque rebates reais já foram pagos. E sim — esses nomes de marcas são dados fictícios de demo, está escrito na tela.

[Clicar em "Ranking"]

> Reputação portátil: cada agente carrega o próprio histórico on-chain — volume liquidado E violações bloqueadas — amarrado à chave do agente, não à organização. O histórico sobrevive a troca de emprego.

[Clicar em "Cossignatários"]

> E aprovação humana virou mercado: qualquer pessoa se lista como cossignatário profissional e é paga em USDC por aprovação. Human-in-the-loop como serviço.

## 3. Studio — o gate funcionando (1:20–2:40)

[Conectar a carteira, ir em "Simples"]

> Agora o lado da empresa. Conectei minha carteira: esses são meus agentes, cada um com a própria mesada num cofre isolado. Se um agente for comprometido, o raio de explosão é o compartimento dele — nunca o tesouro da empresa.

[Gasto 1: 10 tUSDC — dentro da política]

> Gasto pequeno, dentro da política: liquida na hora, velocidade de agente.

[Gasto 2: 40 tUSDC — acima do máximo por transação]

> Agora 40, acima do máximo por transação. Olha o que acontece: **bloqueado, mas registrado**. A transação não reverte — ela grava a violação no histórico do agente. Se revertesse, a evidência sumia.

[Mostrar o feed de atividade com a entrada bloqueada]

> Tá aqui no feed, em linguagem humana.

[Gasto 3: 60 tUSDC — acima do limiar de aprovação]

> E 60, acima do limiar: o agente não consegue liquidar sozinho. Vai pra caixa de aprovações…

[Abrir Aprovações, cossinar, mostrar liquidação]

> …um humano cossina, e só então liquida. Abaixo do limiar, o agente voa; acima, gente decide.

## 4. Prova on-chain (2:40–2:55)

[Aba do Solana Explorer com uma transação agent_spend_sponsored]

> Nada disso é teatro de frontend. Cada gate rodou on-chain — aqui está uma transação patrocinada na devnet, com o log do programa e o rebate pago pelo cofre da campanha.

## 5. Como foi construído (2:55–3:30)

[Voltar ao app, aba "Como construímos", rolar devagar]

> Esse projeto inteiro foi construído em uma sessão de workshop com o Solana AI Kit — Claude Code com regras, skills e times de agentes específicos de Solana. Essa aba é o playbook: os dez passos, com os prompts reais — pesquisa de mercado em cinco mil projetos de hackathon, modelo de contas antes de código, testes adversariais em paralelo, auditoria que pegou uma API key commitável antes do primeiro commit… Sessenta e cinco testes de unidade, mais de cem mil invocações de fuzz, zero pânico. Os prompts estão em inglês de propósito: é pra copiar e colar. Rouba esse playbook.

## 6. Fechamento (3:30–3:50)

[Voltar à Visão geral do Explorar]

> Agen: não-custodial, política aplicada on-chain, reputação portátil, e um modelo de receita nativo do protocolo — não um slide. Está ao vivo na devnet, com explorer público que abre sem carteira, em português, espanhol e inglês. Repo, docs e um guia de Solana pra quem vem da web2 estão no README. Dá teu agente dinheiro — sem entregar as chaves.

---

## Lembretes de gravação

- NÃO conectar a carteira antes da seção 3 — o Explorer sem carteira é diferencial.
- Não chamar as campanhas de parcerias reais ("imagina a Helius…" — a UI já diz que é fictício).
- `.env.local`, `keys/` e terminal com RPC fora do enquadramento.
- Os valores 10 / 40 / 60 assumem política 100 / 25 / 50 do dry-run — ajuste a narração se usar outros números.
