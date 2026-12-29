# Gincana Revellion

Sistema de pontuação da gincana de fim de ano em família: ranking ao vivo, participantes, brincadeiras, painel administrativo e avisos do top 5 no WhatsApp.

O site é **100% estático** (HTML, CSS e JavaScript puro, sem build), publicado pelo **GitHub Pages** a partir da pasta `pontuacao/`. Os dados compartilhados, o login do administrador, as regras de pontuação e o agendamento do WhatsApp ficam no **Supabase** (plano gratuito).

---

## Arquitetura

```
Navegador (GitHub Pages / pontuacao)
   │  supabase-js (CDN) + chave publishable
   ▼
Supabase
   ├── Postgres + RLS + funções SQL (ranking, histórico, RPCs administrativas)
   ├── Auth (login do administrador por e-mail e senha)
   ├── Realtime + polling (atualização das telas)
   ├── Edge Function `whatsapp` (CallMeBot)
   └── pg_cron + pg_net → chama a função `whatsapp` a cada minuto
```

- Não existe mais servidor local, túnel nem computador ligado: a versão antiga em Python (`servidor.py`) foi retirada do projeto e permanece apenas no histórico do Git.
- A chave `publishable` do Supabase é pública por natureza (pode ficar no front-end). Ela só permite leitura dos dados públicos e chamadas às RPCs, que validam se quem está chamando é o administrador autenticado.
- **Nunca** coloque no repositório ou no front-end: senha do banco, chave `service_role`/secret do Supabase ou a chave do CallMeBot.

---

## Estrutura do repositório

| Caminho | Conteúdo |
| --- | --- |
| `pontuacao/` | Site estático publicado no GitHub Pages (HTML, CSS, JS e imagens). |
| `pontuacao/js/dados.js` | Camada de dados (`Store`): Supabase Auth, leitura do estado público e chamadas às RPCs. |
| `pontuacao/js/pagina-*.js` | Controllers de cada página. |
| `pontuacao/js/ui.js`, `formularios-jogos.js`, `jogos.js` | Interface compartilhada e catálogo/formulários de brincadeiras. |
| `supabase/migrations/001_schema.sql` | Schema, RLS, funções (ranking, RPCs), seed de 27 participantes e 12 brincadeiras, Realtime e agendamento `pg_cron`. |
| `supabase/functions/whatsapp/index.ts` | Edge Function que envia o top 5 e a mensagem de teste pelo CallMeBot. |
| `supabase/config.toml` | Configuração da função (`verify_jwt = false`). |
| `.github/workflows/pages.yml` | Deploy automático da pasta `pontuacao/` no GitHub Pages a cada push em `main`. |

---

## Configuração única no Supabase

Projeto atual: `https://ejgcuyucbbftsehvpafj.supabase.co`.

### 1. Criar o usuário administrador no Auth

1. No painel do Supabase, abra **Authentication → Users → Add user → Create new user**.
2. E-mail: `yasmin.a.bernardes@gmail.com` (ou o e-mail que será usado no login).
3. Defina uma senha forte e marque **Auto Confirm User** (o cadastro público já está desativado; não é preciso habilitar signup).
4. Se usar outro e-mail, ajuste também a função `public.eh_admin()` e o `ADMIN_EMAIL` da Edge Function, ou cadastre o usuário na tabela `public.admins`.

> A senha é gerenciada pelo Supabase Auth. Ela pode ser alterada depois no próprio painel administrativo do site (**Configurações → Alterar senha do administrador**) ou em **Authentication → Users**. Ela nunca fica visível no site.

### 2. Aplicar o SQL

1. No painel do Supabase, abra **SQL Editor → New query**.
2. Copie todo o conteúdo de `supabase/migrations/001_schema.sql`, cole e clique em **Run**.
3. O script cria/atualiza:
   - tabelas `participantes`, `jogos`, `lancamentos`, `config`, `admins` (privada) e `whatsapp_config` (privada);
   - RLS: leitura pública apenas de participantes, jogos, lançamentos e configurações (sem dados privados); nenhuma escrita direta pelo cliente;
   - funções RPC administrativas (`admin_*`), a função pública `estado_publico()` e o ranking oficial `ranking()`;
   - seed com os **27 participantes** e as **12 brincadeiras**;
   - registro do e-mail do administrador na tabela `admins` (se o usuário já existir no Auth);
   - publicação Realtime das tabelas públicas;
   - job `pg_cron` `revellion-whatsapp`, que chama a Edge Function `whatsapp` a cada minuto.

O script pode ser reaplicado sem duplicar participantes, jogos ou configurações (ele não apaga lançamentos existentes). Ele **não** restaura nem sobrescreve dados já lançados.

> Observação: o e-mail do administrador é reconhecido por `public.admins`. Se o usuário do Auth for criado depois do SQL, rode novamente o trecho final de `admins` do script **ou** apenas faça login no site com o e-mail `yasmin.a.bernardes@gmail.com` — a função `eh_admin()` também aceita esse e-mail enquanto a tabela `admins` estiver vazia.

### 3. Publicar a Edge Function do WhatsApp

**Opção A — pelo painel (sem instalar nada):**

1. Abra **Edge Functions → Deploy a new function** (ou selecione a função existente).
2. Nome: `whatsapp`.
3. Cole o conteúdo de `supabase/functions/whatsapp/index.ts` e publique.
4. Em **Edge Functions → whatsapp → Settings**, desative **Enforce JWT verification** (*Verify JWT* / *JWT verification*). Isso é necessário porque:
   - o agendador `pg_cron` chama a função usando a chave publishable (que não é um JWT de usuário);
   - a ação `teste` valida por conta própria se o token recebido pertence ao administrador.
5. A chave do CallMeBot é salva pelo próprio painel do site e fica guardada na tabela privada `whatsapp_config`, sem nunca ser devolvida ao navegador (o painel mostra apenas se já existe uma chave salva). Opcionalmente, você pode definir o segredo `CALLMEBOT_API_KEY` em **Edge Functions → Manage secrets**; se existir, ele tem prioridade sobre a chave salva no banco (mesmo assim, informe uma chave no painel para conseguir ativar o envio automático).

**Opção B — pela CLI (a partir da raiz do repositório, com Docker/Supabase CLI instalados):**

```bash
supabase login
supabase link --project-ref ejgcuyucbbftsehvpafj
supabase functions deploy whatsapp --no-verify-jwt
```

O `supabase/config.toml` já define `verify_jwt = false` para a função `whatsapp`.

### 4. Conferir o agendador

1. Abra **Integrations → Cron** (ou rode `select * from cron.job;` no SQL Editor) e confira o job `revellion-whatsapp` com a expressão `* * * * *`.
2. A cada minuto o job faz um POST para `https://ejgcuyucbbftsehvpafj.supabase.co/functions/v1/whatsapp` com `{"acao":"verificar"}`.
3. A própria função decide se deve enviar: só envia se o envio automático estiver ativo, se hoje for a data configurada, se estiver fora do horário de silêncio e se já passou o intervalo desde a última tentativa/envio. Fora dessas condições a chamada é barata e não envia nada.
4. Para ver o histórico das chamadas: `select * from cron.job_run_details order by start_time desc limit 10;` e, para as respostas HTTP do `pg_net`: `select * from net._http_response order by created desc limit 10;`.

---

## Como usar o WhatsApp (CallMeBot)

1. Ative o CallMeBot no seu WhatsApp: envie a mensagem `I allow callmebot to send me messages` para o número **+34 644 51 95 23**. O bot responde com a sua chave de API.
2. No site, entre no **Admin → Configurações → Avisos de ranking no WhatsApp**.
3. Informe:
   - telefone no formato DDI + DDD + número, só dígitos (ex.: `5564999999999`);
   - chave da API do CallMeBot (deixe em branco para manter a chave já salva);
   - data do envio (padrão: próximo 1º de janeiro, ex.: `2027-01-01`), intervalo em minutos (padrão: `90`, aceito entre 10 e 1440) e horário de silêncio (padrão: `00:00`–`08:00`; início igual ao fim desativa o silêncio);
   - marque **Ativar envios no dia** e salve.
4. Use **Enviar mensagem de teste** para confirmar que o telefone e a chave funcionam.
5. No dia configurado, a mensagem enviada contém o top 5 do ranking (🥇🥈🥉 + 4º e 5º) com data/hora de atualização, no fuso de Brasília (`America/Sao_Paulo`).
6. Alterar a data zera o histórico de última tentativa/envio e o status. Desativar o envio automático interrompe os envios sem apagar a configuração.

> O plano gratuito do Supabase **pausa o projeto após 1 semana sem atividade**. Com o projeto pausado o site e o agendador param; basta restaurar o projeto no painel do Supabase. Perto da virada do ano, faça login no site ou no painel para manter o projeto ativo.

---

## Segurança e permissões

- **Somente leitura pública:** `participantes`, `jogos`, `lancamentos` e `config` têm política de `SELECT` para `anon`/`authenticated`. Não há política nem `INSERT/UPDATE/DELETE` para esses papéis; toda escrita passa por RPCs `security definer`.
- **Administração:** cada RPC `admin_*` chama `exigir_admin()`, que valida o usuário do Supabase Auth contra `public.admins` (ou o e-mail administrador padrão enquanto `admins` estiver vazio). As permissões de execução são revogadas de `public`/`anon`.
- **Dados privados:** `admins` e `whatsapp_config` têm RLS habilitada, sem políticas e sem privilégios para `anon`/`authenticated`. A coluna `chave_api` nunca é devolvida pelas RPCs (o painel só recebe `temChave`). O Edge Function usa a chave `service_role` apenas no servidor.
- **Chave publishable no front-end:** pode ser pública; sem uma sessão administrativa válida ela só lê o estado público (`estado_publico`) e recebe erro em qualquer ação administrativa.
- **Cadastro público desabilitado** no Supabase Auth; somente o usuário administrador criado no painel consegue entrar.
- **Backup:** o plano gratuito não tem backup automático. Exporte periodicamente em **Admin → Configurações → Baixar backup** (JSON com configuração, participantes, lançamentos e jogos) e guarde o arquivo em local seguro. **Importar backup** substitui os dados atuais e **Restaurar dados iniciais** volta ao seed original.

---

## Regras do sistema

- Só participantes **ativos** aparecem no ranking e podem receber pontos.
- Ranking: maior pontuação primeiro. Em caso de empate:
  1. se existir uma decisão de desempate registrada para o grupo exato de empatados (`config.desempates["id1|id2|..."].ordem`), vale essa ordem;
  2. caso contrário, ordem alfabética do nome (ignorando acentos e maiúsculas).
- Toda decisão de desempate exige justificativa (mínimo 5 caracteres) e a ordem deve conter exatamente os participantes empatados.
- Lançamentos de jogo são agrupados por `eventoId`, ignoram itens com 0 pontos e não podem deixar saldo negativo. Lançamentos idênticos (mesma assinatura) pedem confirmação antes de repetir.
- Correções administrativas (`ajuste`) exigem justificativa (mínimo 3 caracteres), pontos diferentes de zero e saldo final não negativo.
- Competição encerrada bloqueia lançamentos e correções (mas não bloqueia configurações, participantes, desempate ou backup).
- Novas brincadeiras: modo `colocacao` (participação + 1º/2º/3º) ou `livre` (pontos fixos para selecionados); ids são slugs únicos.
- Histórico global aceita filtro por tipo e busca sem acento por nome, jogo, motivo ou administrador.

---

## Desenvolvimento local

Não há build. Para testar localmente, sirva a pasta `pontuacao/` com qualquer servidor estático, por exemplo:

```bash
cd pontuacao
py -3 -m http.server 5500
```

Depois abra `http://localhost:5500`. O site conversa diretamente com o Supabase já configurado (o mesmo projeto de produção). Não use `file://` para testar o login, pois o Supabase Auth precisa de uma origem HTTP(S).

Para atualizar o site publicado, basta fazer push na branch `main`; o GitHub Actions publica a pasta `pontuacao/`.

---

## Solução de problemas

- **“Não foi possível carregar os dados”** — verifique a internet, se o projeto do Supabase não está pausado e se o SQL foi aplicado no projeto correto (`ejgcuyucbbftsehvpafj`).
- **Login diz “E-mail ou senha incorretos” ou “E-mail ainda não confirmado”** — confira o usuário em **Authentication → Users** e se ele está confirmado (Auto Confirm).
- **Login diz “Esta conta não tem permissão de administrador”** — o usuário existe no Auth, mas o e-mail não corresponde ao administrador configurado; ajuste `public.admins`/`eh_admin()`.
- **Mensagem de teste falha com “função indisponível”** — a Edge Function `whatsapp` não foi publicada ou está com JWT obrigatório; publique-a e desative **Enforce JWT verification**.
- **Mensagem de teste retorna erro do CallMeBot** — confira telefone (DDI + DDD + número, só dígitos), se a chave foi copiada corretamente e se você autorizou o CallMeBot no WhatsApp.
- **O envio automático não acontece** — confira no painel se está ativo, a data, o intervalo, o silêncio e o status; no SQL Editor veja `cron.job` e `net._http_response`.

---

## Identidade visual

O layout segue a referência visual da gincana (paleta neon sobre fundo escuro, tipografia Anton/Poppins, cartões e detalhes em rosa, amarelo e ciano). Os arquivos de estilo ficam em `pontuacao/css/estilo.css` e a imagem de referência em `pontuacao/img1revellion.png`.
