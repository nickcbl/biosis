# Corretor de questões discursivas por IA

Pequeno serviço gratuito (Cloudflare Worker + Workers AI) que corrige as
questões `tipo="discursiva"` do site. O site no GitHub Pages é estático e não
pode guardar chaves de API com segurança; por isso a chamada à IA passa por
este Worker, que roda na conta Cloudflare do professor e não expõe nenhuma chave.

## Custos e limites

- Plano gratuito da Cloudflare: 100 mil requisições/dia no Worker e
  **10.000 "neurons"/dia** no Workers AI (renova à 00:00 UTC, 21h em Brasília).
- Com o modelo padrão (`@cf/google/gemma-4-26b-a4b-it`), uma correção gasta
  cerca de 15 a 25 neurons: **algo como 400 a 600 correções por dia**.
  Com `llama-3.3-70b-instruct-fp8-fast` são cerca de 100 por dia.
- Quando a cota acaba, o site mostra uma mensagem e o aluno ainda pode ver a
  resposta esperada. Nada é cobrado se você não cadastrar forma de pagamento.

## Como publicar pelo navegador (sem instalar nada)

1. Crie a conta gratuita em <https://dash.cloudflare.com/sign-up> (só e-mail e senha) e confirme o e-mail.
2. No painel, abra **Workers & Pages** → **Create application** e escolha
   o modelo **Hello World** (Worker simples). Dê o nome `corretor-biosis` e
   clique em **Deploy**. Na primeira vez, a Cloudflare pede para escolher o
   subdomínio `*.workers.dev` (por exemplo, `nickcbl`).
3. Abra o Worker e clique em **Edit code**. Apague o código de exemplo, cole
   todo o conteúdo de `src/index.js` e clique em **Deploy**.
4. Volte ao Worker → **Settings** → **Bindings** → **Add binding** →
   **Workers AI**. No nome da variável, escreva exatamente `AI` e salve
   (isso faz um novo deploy sozinho).
5. Copie a URL do Worker (algo como `https://corretor-biosis.nickcbl.workers.dev`) e coloque no `_quarto.yml`:

   ```yaml
   quiz:
     ia-endpoint: https://corretor-biosis.nickcbl.workers.dev
   ```

As variáveis `ALLOWED_ORIGINS` e `MODEL` são opcionais (em Settings →
Variables and Secrets). Sem elas, o Worker aceita só `nickcbl.github.io` e
`localhost:4200` e usa o modelo Gemma.

## Como publicar pela linha de comando (alternativa, ~10 minutos)

1. Crie uma conta gratuita em <https://dash.cloudflare.com/sign-up>.
2. Instale o Node.js e rode, dentro desta pasta:

   ```bash
   npx wrangler login
   npx wrangler deploy
   ```

3. O comando mostra a URL do Worker, algo como
   `https://corretor-biosis.SEU-USUARIO.workers.dev`.
4. No `_quarto.yml` do site, descomente e preencha:

   ```yaml
   quiz:
     ia-endpoint: https://corretor-biosis.SEU-USUARIO.workers.dev
   ```

5. Renderize e publique o site. O botão **Corrigir com IA** aparece nas
   questões discursivas.

## Limitações a ter em mente

- A resposta esperada fica no HTML da página (escondida até o aluno clicar),
  e o gabarito das objetivas só está codificado, não protegido. Para
  exercícios de fixação isso não é problema; para avaliações valendo nota,
  não use este sistema.
- O Worker só aceita chamadas vindas de `nickcbl.github.io` (variável
  `ALLOWED_ORIGINS`), mas isso não impede abuso por scripts. Se a cota começar
  a acabar cedo, dá para adicionar o Cloudflare Turnstile (captcha gratuito).
- A IA pode errar. O site avisa que a nota é só uma orientação.
