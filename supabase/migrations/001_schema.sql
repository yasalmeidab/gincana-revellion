-- ============================================================
-- Gincana Revellion — Supabase schema, RLS, RPCs, seed e cron
-- Aplicar no SQL Editor do projeto Supabase (uma vez).
-- ============================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- ------------------------------------------------------------
-- Utilidades
-- ------------------------------------------------------------

create or replace function public.normalizar_nome(txt text)
returns text
language sql
immutable
set search_path = public
as $$
  select btrim(regexp_replace(
    translate(
      lower(coalesce(txt, '')),
      'áàâãäéèêëíìîïóòôõöúùûüçñýÿ',
      'aaaaaeeeeiiiiooooouuuucnyy'
    ),
    '[[:space:]]+', ' ', 'g'
  ));
$$;

-- ------------------------------------------------------------
-- Tabelas
-- ------------------------------------------------------------

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  criado_em timestamptz not null default now()
);

create table if not exists public.participantes (
  id text primary key,
  nome text not null,
  categoria text not null check (categoria in ('adulto', 'crianca')),
  pontos integer not null default 0 check (pontos >= 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create unique index if not exists participantes_nome_normalizado_idx
  on public.participantes (public.normalizar_nome(nome));

create table if not exists public.jogos (
  id text primary key,
  nome text not null,
  icone text not null default '🎯',
  formulario text not null default 'colocacao',
  resumo text not null default '',
  regras jsonb not null default '[]'::jsonb,
  config jsonb not null default '{}'::jsonb,
  personalizado boolean not null default false,
  ordem integer not null default 0,
  criado_em timestamptz not null default now()
);

create table if not exists public.lancamentos (
  id text primary key default ('l_' || replace(gen_random_uuid()::text, '-', '')),
  evento_id text,
  data_iso timestamptz not null default now(),
  tipo text not null,
  jogo_id text,
  jogo_nome text,
  participante_id text,
  participante_nome text,
  pontos integer not null default 0,
  motivo text,
  admin text not null default 'Administrador',
  extras jsonb,
  assinatura text,
  criado_em timestamptz not null default now()
);

create index if not exists lancamentos_data_idx on public.lancamentos (data_iso desc);
create index if not exists lancamentos_jogo_idx on public.lancamentos (jogo_id);
create index if not exists lancamentos_participante_idx on public.lancamentos (participante_id);

create table if not exists public.config (
  id smallint primary key default 1 check (id = 1),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  revisao bigint not null default 0,
  competicao_encerrada boolean not null default false,
  podio_liberado boolean not null default false,
  apostas_bexigas integer not null default 10 check (apostas_bexigas >= 1),
  desempates jsonb not null default '{}'::jsonb
);

create table if not exists public.whatsapp_config (
  id smallint primary key default 1 check (id = 1),
  ativo boolean not null default false,
  telefone text not null default '',
  chave_api text not null default '',
  data date,
  silencio_inicio text not null default '00:00',
  silencio_fim text not null default '08:00',
  intervalo_min integer not null default 90 check (intervalo_min >= 1),
  ultima_tentativa_iso timestamptz,
  ultimo_envio_iso timestamptz,
  ultimo_status text not null default '',
  ultimo_erro text not null default '',
  atualizado_em timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Segurança (RLS)
-- ------------------------------------------------------------

alter table public.admins enable row level security;
alter table public.participantes enable row level security;
alter table public.jogos enable row level security;
alter table public.lancamentos enable row level security;
alter table public.config enable row level security;
alter table public.whatsapp_config enable row level security;

revoke all on public.admins from anon, authenticated;
revoke all on public.whatsapp_config from anon, authenticated;

revoke insert, update, delete on public.participantes from anon, authenticated;
revoke insert, update, delete on public.jogos from anon, authenticated;
revoke insert, update, delete on public.lancamentos from anon, authenticated;
revoke insert, update, delete on public.config from anon, authenticated;
grant select on public.participantes to anon, authenticated;
grant select on public.jogos to anon, authenticated;
grant select on public.lancamentos to anon, authenticated;
grant select on public.config to anon, authenticated;

drop policy if exists "leitura publica participantes" on public.participantes;
create policy "leitura publica participantes" on public.participantes
  for select to anon, authenticated using (true);

drop policy if exists "leitura publica jogos" on public.jogos;
create policy "leitura publica jogos" on public.jogos
  for select to anon, authenticated using (true);

drop policy if exists "leitura publica lancamentos" on public.lancamentos;
create policy "leitura publica lancamentos" on public.lancamentos
  for select to anon, authenticated using (true);

drop policy if exists "leitura publica config" on public.config;
create policy "leitura publica config" on public.config
  for select to anon, authenticated using (true);

-- admins e whatsapp_config: sem policies = acesso direto negado para anon/authenticated.
-- O Edge Function usa a service_role; o painel usa apenas RPCs security definer.

-- ------------------------------------------------------------
-- Funções auxiliares
-- ------------------------------------------------------------

create or replace function public.eh_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins a where a.user_id = auth.uid()
  ) or (
    not exists (select 1 from public.admins)
    and lower(coalesce(auth.jwt() ->> 'email', '')) = lower('yasmin.a.bernardes@gmail.com')
  );
$$;

create or replace function public.exigir_admin()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.eh_admin() then
    raise exception 'Ação administrativa: faça login no painel administrativo.';
  end if;
end;
$$;

create or replace function public.marcar_revisao()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rev bigint;
begin
  update public.config
     set revisao = revisao + 1,
         atualizado_em = now()
   where id = 1
  returning revisao into v_rev;
  return coalesce(v_rev, 0);
end;
$$;

create or replace function public.registrar_log(p_tipo text, p_descricao text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.lancamentos (evento_id, data_iso, tipo, pontos, motivo, admin)
  values (null, now(), p_tipo, 0, p_descricao, 'Administrador');
$$;

revoke all on function public.marcar_revisao() from public, anon, authenticated;
revoke all on function public.registrar_log(text, text) from public, anon, authenticated;
grant execute on function public.marcar_revisao() to service_role;

-- ------------------------------------------------------------
-- Seeds padrão
-- ------------------------------------------------------------

create or replace function public.participantes_padrao()
returns jsonb
language sql
immutable
as $$
  select $json$[
    {"id":"p_alice","nome":"Alice","categoria":"crianca"},
    {"id":"p_aldeir","nome":"Aldeir","categoria":"adulto"},
    {"id":"p_ana","nome":"Ana","categoria":"adulto"},
    {"id":"p_ana-claudia","nome":"Ana Cláudia","categoria":"adulto"},
    {"id":"p_augusto","nome":"Augusto","categoria":"crianca"},
    {"id":"p_aurora","nome":"Aurora","categoria":"crianca"},
    {"id":"p_claudio","nome":"Cláudio","categoria":"adulto"},
    {"id":"p_denise","nome":"Denise","categoria":"adulto"},
    {"id":"p_ene","nome":"Ene","categoria":"adulto"},
    {"id":"p_gesiel","nome":"Gesiel","categoria":"adulto"},
    {"id":"p_gilberto","nome":"Gilberto","categoria":"adulto"},
    {"id":"p_guilherme","nome":"Guilherme","categoria":"adulto"},
    {"id":"p_gustavo","nome":"Gustavo","categoria":"adulto"},
    {"id":"p_hugo","nome":"Hugo","categoria":"adulto"},
    {"id":"p_luciana","nome":"Luciana","categoria":"adulto"},
    {"id":"p_natalia","nome":"Natália","categoria":"adulto"},
    {"id":"p_neia","nome":"Neia","categoria":"adulto"},
    {"id":"p_oseas","nome":"Oseas","categoria":"adulto"},
    {"id":"p_queila","nome":"Queila","categoria":"adulto"},
    {"id":"p_robson","nome":"Robson","categoria":"adulto"},
    {"id":"p_stephanny","nome":"Stephanny","categoria":"adulto"},
    {"id":"p_suliane","nome":"Suliane","categoria":"adulto"},
    {"id":"p_theo","nome":"Théo","categoria":"crianca"},
    {"id":"p_uderson","nome":"Uderson","categoria":"adulto"},
    {"id":"p_william","nome":"William","categoria":"adulto"},
    {"id":"p_yasmin","nome":"Yasmin","categoria":"adulto"},
    {"id":"p_zefinha","nome":"Zefinha","categoria":"adulto"}
  ]$json$::jsonb;
$$;

create or replace function public.jogos_padrao()
returns jsonb
language sql
immutable
as $$
  select $json$[
    {
      "id": "danca",
      "nome": "Dança das Cadeiras",
      "icone": "🪑",
      "formulario": "colocacao",
      "resumo": "Participação 5 · 1º 50 · 2º 25 · 3º 15",
      "regras": [
        "Participação: 5 pontos.",
        "1º lugar: 50 pontos.",
        "2º lugar: 25 pontos.",
        "3º lugar: 15 pontos."
      ],
      "config": {
        "participacao": 5,
        "colocacao": {"1": 50, "2": 25, "3": 15}
      }
    },
    {
      "id": "bexigas",
      "nome": "Bexigas na Barriga",
      "icone": "🎈",
      "formulario": "colocacao",
      "resumo": "Participação 5 · 1º 50 · 2º 25 · 3º 15 · apostas",
      "regras": [
        "Participação: 5 pontos.",
        "1º lugar: 50 pontos.",
        "2º lugar: 25 pontos.",
        "3º lugar: 15 pontos.",
        "Quem não participar pode apostar em um participante.",
        "A pontuação das apostas é configurável pelo administrador."
      ],
      "config": {
        "participacao": 5,
        "colocacao": {"1": 50, "2": 25, "3": 15},
        "apostas": "bexigas"
      }
    },
    {
      "id": "torta",
      "nome": "Torta na Cara",
      "icone": "🥧",
      "formulario": "acertos",
      "resumo": "Participação 10 · cada acerto 10",
      "regras": [
        "Participação: 10 pontos.",
        "Cada resposta correta: 10 pontos.",
        "O administrador registra os acertos e o sistema calcula a pontuação."
      ],
      "config": {"participacao": 10, "acerto": 10}
    },
    {
      "id": "bexiga-estourar",
      "nome": "Responda Antes da Bexiga Estourar",
      "icone": "⏱️",
      "formulario": "acertos",
      "resumo": "Participação 10 · cada acerto 10",
      "regras": [
        "Participação: 10 pontos.",
        "Cada resposta correta: 10 pontos.",
        "O administrador registra os acertos e o sistema calcula a pontuação."
      ],
      "config": {"participacao": 10, "acerto": 10}
    },
    {
      "id": "panetone",
      "nome": "Acerte o Panetone no Quadrado",
      "icone": "🍞",
      "formulario": "panetone",
      "resumo": "Participação 5 · 1º 70 · muito perto 15",
      "regras": [
        "Participação: 5 pontos.",
        "1º lugar: 70 pontos.",
        "Muito perto: 15 pontos."
      ],
      "config": {"participacao": 5, "primeiro": 70, "perto": 15}
    },
    {
      "id": "karaoke",
      "nome": "Karaokê",
      "icone": "🎤",
      "formulario": "dupla",
      "resumo": "Melhor dupla: 50 pontos para cada integrante",
      "regras": [
        "Melhor dupla: 50 pontos para cada integrante.",
        "O sistema permite cadastrar os dois integrantes da dupla vencedora."
      ],
      "config": {"pontos": 50}
    },
    {
      "id": "paredao",
      "nome": "Paredão da Louça",
      "icone": "🍽️",
      "formulario": "sorteio",
      "resumo": "Sorteado recebe 25 pontos",
      "regras": ["A pessoa sorteada recebe 25 pontos."],
      "config": {"pontos": 25}
    },
    {
      "id": "bozo",
      "nome": "Bozó",
      "icone": "🎲",
      "formulario": "bozo",
      "resumo": "1º 50 · 2º 25 · 3º 15 · individual ou duplas",
      "regras": [
        "Pode ser disputado individualmente ou em duplas.",
        "1º lugar: 50 pontos.",
        "2º lugar: 25 pontos.",
        "3º lugar: 15 pontos.",
        "Em duplas, cada integrante recebe a pontuação definida para a colocação da equipe."
      ],
      "config": {"colocacao": {"1": 50, "2": 25, "3": 15}}
    },
    {
      "id": "batida",
      "nome": "Desafio da Batida",
      "icone": "🥁",
      "formulario": "batida",
      "resumo": "Quem acertar recebe 30 pontos",
      "regras": [
        "Quem acertar recebe 30 pontos.",
        "A dinâmica deve ser descrita pelo administrador antes do registro dos resultados."
      ],
      "config": {"pontos": 30}
    },
    {
      "id": "bingo",
      "nome": "Bingo",
      "icone": "🎟️",
      "formulario": "bingo",
      "resumo": "Bingo 50 · linhas 25 · uma premiação por pessoa",
      "regras": [
        "Primeiro bingo completo: 50 pontos.",
        "Primeira cartela com linha vertical: 25 pontos.",
        "Primeira cartela com linha horizontal: 25 pontos.",
        "Primeira cartela com linha cruzada: 25 pontos.",
        "Cada participante recebe apenas uma premiação por bingo.",
        "Prêmios materiais são registrados separadamente dos pontos."
      ],
      "config": {
        "categorias": [
          {"id": "completo", "nome": "Bingo completo", "pontos": 50},
          {"id": "vertical", "nome": "Linha vertical", "pontos": 25},
          {"id": "horizontal", "nome": "Linha horizontal", "pontos": 25},
          {"id": "cruzada", "nome": "Linha cruzada", "pontos": 25}
        ]
      }
    },
    {
      "id": "volei",
      "nome": "Campeonato de Vôlei",
      "icone": "🏐",
      "formulario": "volei",
      "resumo": "1º 100 · 2º 50 · aposta no vencedor 50",
      "regras": [
        "1º lugar: 100 pontos.",
        "2º lugar: 50 pontos.",
        "Quem não participar pode apostar em um dos times.",
        "Quem apostar no time vencedor recebe 50 pontos (metade da pontuação do 1º lugar).",
        "Quem apostar no time perdedor não recebe pontos pela aposta."
      ],
      "config": {"colocacao": {"1": 100, "2": 50}, "aposta": 50}
    },
    {
      "id": "chupa",
      "nome": "Chupa o Pirulito, Cheira o Limão",
      "icone": "🍭",
      "formulario": "colocacao",
      "resumo": "Participação 10 · 1º 50 · 2º 25 · 3º 15",
      "regras": [
        "Participação: 10 pontos.",
        "1º lugar: 50 pontos.",
        "2º lugar: 25 pontos.",
        "3º lugar: 15 pontos."
      ],
      "config": {"participacao": 10, "colocacao": {"1": 50, "2": 25, "3": 15}}
    }
  ]$json$::jsonb;
$$;

insert into public.config (id, competicao_encerrada, podio_liberado, apostas_bexigas, desempates)
values (1, false, false, 10, '{}'::jsonb)
on conflict (id) do nothing;

insert into public.whatsapp_config (id, ativo, telefone, chave_api, data, silencio_inicio, silencio_fim, intervalo_min)
values (
  1, false, '', '',
  case when extract(month from current_date) = 1 and extract(day from current_date) = 1
       then current_date
       else make_date(extract(year from current_date)::int + 1, 1, 1)
  end,
  '00:00', '08:00', 90
)
on conflict (id) do nothing;

insert into public.participantes (id, nome, categoria, pontos, ativo)
select x->>'id', x->>'nome', x->>'categoria', 0, true
from jsonb_array_elements(public.participantes_padrao()) as x
on conflict (id) do nothing;

insert into public.jogos (id, nome, icone, formulario, resumo, regras, config, personalizado, ordem)
select
  x->>'id', x->>'nome', coalesce(x->>'icone', '🎯'), coalesce(x->>'formulario', 'colocacao'),
  coalesce(x->>'resumo', ''), coalesce(x->'regras', '[]'::jsonb), coalesce(x->'config', '{}'::jsonb),
  false, (ord - 1)::int
from jsonb_array_elements(public.jogos_padrao()) with ordinality as t(x, ord)
on conflict (id) do nothing;

-- Admin inicial (se o usuário já existir no Auth). Se ainda não existir,
-- crie o usuário no painel e rode novamente apenas este trecho:
-- insert into public.admins (user_id, email)
-- select id, email from auth.users where lower(email) = lower('yasmin.a.bernardes@gmail.com')
-- on conflict (user_id) do nothing;
insert into public.admins (user_id, email)
select id, email from auth.users where lower(email) = lower('yasmin.a.bernardes@gmail.com')
on conflict (user_id) do nothing;

-- ------------------------------------------------------------
-- Ranking autoritativo (mesmas regras do sistema anterior)
-- ------------------------------------------------------------

create or replace function public.ranking()
returns table (
  posicao bigint,
  id text,
  nome text,
  categoria text,
  pontos integer,
  desempate boolean,
  justificativa_desempate text
)
language sql
stable
security invoker
set search_path = public
as $$
  with cfg as (
    select coalesce(desempates, '{}'::jsonb) as desempates
    from public.config where id = 1
  ),
  ativos as (
    select p.id, p.nome, p.categoria, p.pontos,
           public.normalizar_nome(p.nome) as nome_norm
    from public.participantes p
    where p.ativo
  ),
  grupos as (
    select a.pontos, string_agg(a.id, '|' order by a.id collate "C") as chave
    from ativos a
    group by a.pontos
  ),
  ordenados as (
    select a.*,
           cfg.desempates -> g.chave as decisao,
           case
             when jsonb_typeof(cfg.desempates -> g.chave -> 'ordem') = 'array'
             then cfg.desempates -> g.chave -> 'ordem'
             else null
           end as ordem_arr
    from ativos a
    join grupos g on g.pontos = a.pontos
    cross join cfg
  ),
  com_indice as (
    select o.*,
           coalesce((
             select (t.ord - 1)::int
             from jsonb_array_elements_text(o.ordem_arr) with ordinality as t(pid, ord)
             where t.pid = o.id
             order by t.ord
             limit 1
           ), 2147483647) as ordem_idx
    from ordenados o
  )
  select
    row_number() over (order by c.pontos desc, c.ordem_idx asc, c.nome_norm asc, c.id asc) as posicao,
    c.id,
    c.nome,
    c.categoria,
    c.pontos,
    (c.ordem_arr is not null) as desempate,
    case when c.ordem_arr is not null then c.decisao ->> 'justificativa' else null end as justificativa_desempate
  from com_indice c
  order by 1;
$$;

-- ------------------------------------------------------------
-- Leitura pública / admin
-- ------------------------------------------------------------

create or replace function public.estado_publico()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  select jsonb_build_object(
    'revisao', coalesce((select revisao from public.config where id = 1), 0),
    'config', (
      select jsonb_build_object(
        'versao', 1,
        'criadoEm', c.criado_em,
        'competicaoEncerrada', c.competicao_encerrada,
        'podioLiberado', c.podio_liberado,
        'apostas', jsonb_build_object('bexigas', c.apostas_bexigas),
        'desempates', c.desempates
      )
      from public.config c where c.id = 1
    ),
    'participantes', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id,
        'nome', p.nome,
        'categoria', p.categoria,
        'pontos', p.pontos,
        'ativo', p.ativo,
        'criadoEm', p.criado_em
      ) order by public.normalizar_nome(p.nome), p.id collate "C"), '[]'::jsonb)
      from public.participantes p
    ),
    'lancamentos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id,
        'eventoId', l.evento_id,
        'dataISO', l.data_iso,
        'tipo', l.tipo,
        'jogoId', l.jogo_id,
        'jogoNome', l.jogo_nome,
        'participanteId', l.participante_id,
        'participanteNome', l.participante_nome,
        'pontos', l.pontos,
        'motivo', l.motivo,
        'admin', l.admin,
        'extras', l.extras,
        'assinatura', l.assinatura
      ) order by l.data_iso asc, l.criado_em asc, l.id collate "C"), '[]'::jsonb)
      from public.lancamentos l
    ),
    'jogos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', j.id,
        'nome', j.nome,
        'icone', j.icone,
        'formulario', j.formulario,
        'resumo', j.resumo,
        'regras', j.regras,
        'config', j.config,
        'personalizado', j.personalizado,
        'criadoEm', j.criado_em
      ) order by j.ordem asc, j.criado_em asc, j.id collate "C"), '[]'::jsonb)
      from public.jogos j
    ),
    'ranking', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id,
        'nome', r.nome,
        'categoria', r.categoria,
        'pontos', r.pontos,
        'desempate', r.desempate,
        'justificativaDesempate', r.justificativa_desempate
      ) order by r.posicao asc), '[]'::jsonb)
      from public.ranking() r
    )
  ) into v_result;
  return v_result;
end;
$$;

create or replace function public.whatsapp_json(w public.whatsapp_config)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'ativo', w.ativo,
    'telefone', w.telefone,
    'data', coalesce(to_char(w.data, 'YYYY-MM-DD'), ''),
    'silencioInicio', w.silencio_inicio,
    'silencioFim', w.silencio_fim,
    'intervaloMin', w.intervalo_min,
    'temChave', length(coalesce(w.chave_api, '')) > 0,
    'ultimaTentativaISO', w.ultima_tentativa_iso,
    'ultimoEnvioISO', w.ultimo_envio_iso,
    'ultimoStatus', coalesce(w.ultimo_status, ''),
    'ultimoErro', coalesce(w.ultimo_erro, '')
  );
$$;

create or replace function public.admin_whatsapp_obter()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_w public.whatsapp_config%rowtype;
begin
  perform public.exigir_admin();
  select * into v_w from public.whatsapp_config where id = 1;
  if not found then
    return jsonb_build_object(
      'ativo', false, 'telefone', '', 'data', '',
      'silencioInicio', '00:00', 'silencioFim', '08:00', 'intervaloMin', 90,
      'temChave', false, 'ultimaTentativaISO', null, 'ultimoEnvioISO', null,
      'ultimoStatus', '', 'ultimoErro', ''
    );
  end if;
  return public.whatsapp_json(v_w);
end;
$$;

-- ------------------------------------------------------------
-- RPCs administrativas — participantes
-- ------------------------------------------------------------

create or replace function public.admin_participante_adicionar(p_nome text, p_categoria text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nome text;
  v_chave text;
  v_slug text;
  v_id text;
  v_base text;
  v_sufixo int := 2;
  v_row public.participantes%rowtype;
begin
  perform public.exigir_admin();
  v_nome := btrim(regexp_replace(coalesce(p_nome, ''), '[[:space:]]+', ' ', 'g'));
  if char_length(v_nome) < 2 then
    raise exception 'Informe o nome do participante.';
  end if;
  if p_categoria is null or p_categoria not in ('adulto', 'crianca') then
    raise exception 'Categoria inválida.';
  end if;
  v_chave := public.normalizar_nome(v_nome);
  if exists (select 1 from public.participantes where public.normalizar_nome(nome) = v_chave) then
    raise exception 'Já existe um participante com esse nome.';
  end if;
  v_slug := btrim(regexp_replace(v_chave, '[^a-z0-9]+', '-', 'g'), '-');
  if v_slug = '' then v_slug := 'participante'; end if;
  v_base := 'p_' || v_slug;
  v_id := v_base;
  while exists (select 1 from public.participantes where id = v_id) loop
    v_id := v_base || '-' || v_sufixo;
    v_sufixo := v_sufixo + 1;
  end loop;
  insert into public.participantes (id, nome, categoria, pontos, ativo, criado_em)
  values (v_id, v_nome, p_categoria, 0, true, now())
  returning * into v_row;
  perform public.registrar_log(
    'participante',
    'Participante adicionado: ' || v_nome || ' (' ||
      case p_categoria when 'crianca' then 'Criança' else 'Adulto' end || ').'
  );
  perform public.marcar_revisao();
  return jsonb_build_object(
    'id', v_row.id, 'nome', v_row.nome, 'categoria', v_row.categoria,
    'pontos', v_row.pontos, 'ativo', v_row.ativo, 'criadoEm', v_row.criado_em
  );
end;
$$;

create or replace function public.admin_participante_editar(p_id text, p_nome text, p_categoria text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.participantes%rowtype;
  v_nome text;
  v_chave text;
  v_antes text;
begin
  perform public.exigir_admin();
  v_nome := btrim(regexp_replace(coalesce(p_nome, ''), '[[:space:]]+', ' ', 'g'));
  if char_length(v_nome) < 2 then
    raise exception 'Informe o nome do participante.';
  end if;
  if p_categoria is null or p_categoria not in ('adulto', 'crianca') then
    raise exception 'Categoria inválida.';
  end if;
  select * into v_row from public.participantes where id = p_id for update;
  if not found then raise exception 'Participante não encontrado.'; end if;
  v_chave := public.normalizar_nome(v_nome);
  if exists (
    select 1 from public.participantes
    where id <> p_id and public.normalizar_nome(nome) = v_chave
  ) then
    raise exception 'Já existe um participante com esse nome.';
  end if;
  v_antes := v_row.nome || ' (' ||
    case v_row.categoria when 'crianca' then 'Criança' else 'Adulto' end || ')';
  update public.participantes
     set nome = v_nome, categoria = p_categoria
   where id = p_id
  returning * into v_row;
  perform public.registrar_log(
    'participante',
    'Participante editado: ' || v_antes || ' → ' || v_nome || ' (' ||
      case p_categoria when 'crianca' then 'Criança' else 'Adulto' end || ').'
  );
  perform public.marcar_revisao();
  return jsonb_build_object(
    'id', v_row.id, 'nome', v_row.nome, 'categoria', v_row.categoria,
    'pontos', v_row.pontos, 'ativo', v_row.ativo, 'criadoEm', v_row.criado_em
  );
end;
$$;

create or replace function public.admin_participante_definir_ativo(p_id text, p_ativo boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.participantes%rowtype;
begin
  perform public.exigir_admin();
  select * into v_row from public.participantes where id = p_id for update;
  if not found then raise exception 'Participante não encontrado.'; end if;
  update public.participantes set ativo = coalesce(p_ativo, false) where id = p_id
  returning * into v_row;
  perform public.registrar_log(
    'participante',
    (case when v_row.ativo then 'Participante reativado: ' else 'Participante desativado: ' end)
      || v_row.nome || '.'
  );
  perform public.marcar_revisao();
  return jsonb_build_object(
    'id', v_row.id, 'nome', v_row.nome, 'categoria', v_row.categoria,
    'pontos', v_row.pontos, 'ativo', v_row.ativo, 'criadoEm', v_row.criado_em
  );
end;
$$;

-- ------------------------------------------------------------
-- RPCs administrativas — lançamentos e ajustes
-- ------------------------------------------------------------

create or replace function public.admin_registrar_evento(
  p_jogo_id text,
  p_jogo_nome text,
  p_lancamentos jsonb,
  p_extras jsonb default null,
  p_assinatura text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.config%rowtype;
  v_item jsonb;
  v_pid text;
  v_pontos int;
  v_part public.participantes%rowtype;
  v_evento text;
  v_data timestamptz := now();
  v_aplicados jsonb := '[]'::jsonb;
  v_motivo text;
  v_extras jsonb;
  v_total int := 0;
begin
  perform public.exigir_admin();
  select * into v_cfg from public.config where id = 1;
  if v_cfg.competicao_encerrada then
    raise exception 'A competição está encerrada. Reabra no painel para lançar pontos.';
  end if;
  if p_lancamentos is null or jsonb_typeof(p_lancamentos) <> 'array'
     or jsonb_array_length(p_lancamentos) = 0 then
    raise exception 'Nenhum ponto para registrar.';
  end if;
  v_evento := 'ev_' || replace(gen_random_uuid()::text, '-', '');
  for v_item in select value from jsonb_array_elements(p_lancamentos) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Lançamento inválido.';
    end if;
    v_pid := v_item->>'participanteId';
    if v_pid is null or v_pid = '' then
      raise exception 'Participante não encontrado no lançamento.';
    end if;
    select * into v_part from public.participantes where id = v_pid for update;
    if not found then
      raise exception 'Participante não encontrado no lançamento.';
    end if;
    if not v_part.ativo then
      raise exception '% está desativado e não pode receber pontos.', v_part.nome;
    end if;
    v_pontos := 0;
    begin
      v_pontos := round(coalesce((v_item->>'pontos')::numeric, 0))::int;
    exception when others then
      v_pontos := 0;
    end;
    if v_pontos = 0 then continue; end if;
    if v_part.pontos + v_pontos < 0 then
      raise exception 'O saldo não pode ficar negativo (% tem % pontos).', v_part.nome, v_part.pontos;
    end if;
    update public.participantes set pontos = pontos + v_pontos where id = v_pid;
    v_motivo := coalesce(nullif(v_item->>'motivo', ''), nullif(p_jogo_nome, ''), 'Lançamento de jogo');
    v_extras := coalesce(v_item->'extras', p_extras);
    insert into public.lancamentos (
      evento_id, data_iso, tipo, jogo_id, jogo_nome, participante_id,
      participante_nome, pontos, motivo, admin, extras, assinatura
    ) values (
      v_evento, v_data, 'jogo', nullif(p_jogo_id, ''), nullif(p_jogo_nome, ''),
      v_part.id, v_part.nome, v_pontos, v_motivo, 'Administrador', v_extras,
      nullif(p_assinatura, '')
    );
    v_aplicados := v_aplicados || jsonb_build_array(jsonb_build_object(
      'participanteId', v_part.id,
      'nome', v_part.nome,
      'pontos', v_pontos,
      'motivo', coalesce(v_item->>'motivo', '')
    ));
    v_total := v_total + 1;
  end loop;
  if v_total = 0 then
    raise exception 'Nenhum ponto para registrar.';
  end if;
  perform public.marcar_revisao();
  return jsonb_build_object('eventoId', v_evento, 'dataISO', v_data, 'aplicados', v_aplicados);
end;
$$;

create or replace function public.admin_ajustar_pontos(
  p_participante_id text,
  p_pontos numeric,
  p_justificativa text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.config%rowtype;
  v_part public.participantes%rowtype;
  v_just text;
  v_valor int;
  v_saldo_anterior int;
  v_saldo_novo int;
begin
  perform public.exigir_admin();
  select * into v_cfg from public.config where id = 1;
  if v_cfg.competicao_encerrada then
    raise exception 'A competição está encerrada. Reabra no painel para corrigir pontos.';
  end if;
  v_just := btrim(coalesce(p_justificativa, ''));
  if char_length(v_just) < 3 then
    raise exception 'Toda correção administrativa exige justificativa.';
  end if;
  if p_pontos is null then
    raise exception 'Informe uma quantidade de pontos diferente de zero.';
  end if;
  v_valor := round(p_pontos)::int;
  if v_valor = 0 then
    raise exception 'Informe uma quantidade de pontos diferente de zero.';
  end if;
  select * into v_part from public.participantes where id = p_participante_id for update;
  if not found then raise exception 'Participante não encontrado.'; end if;
  v_saldo_anterior := v_part.pontos;
  v_saldo_novo := v_saldo_anterior + v_valor;
  if v_saldo_novo < 0 then
    raise exception 'O saldo não pode ficar negativo (% tem % pontos).', v_part.nome, v_saldo_anterior;
  end if;
  update public.participantes set pontos = v_saldo_novo where id = p_participante_id;
  insert into public.lancamentos (
    evento_id, data_iso, tipo, jogo_id, jogo_nome, participante_id,
    participante_nome, pontos, motivo, admin
  ) values (
    'ev_' || replace(gen_random_uuid()::text, '-', ''), now(), 'ajuste', 'ajuste',
    'Correção administrativa', v_part.id, v_part.nome, v_valor, v_just, 'Administrador'
  );
  perform public.marcar_revisao();
  return jsonb_build_object(
    'participante', jsonb_build_object('id', v_part.id, 'nome', v_part.nome),
    'saldoAnterior', v_saldo_anterior,
    'saldoNovo', v_saldo_novo
  );
end;
$$;

-- ------------------------------------------------------------
-- RPCs administrativas — brincadeiras
-- ------------------------------------------------------------

create or replace function public.admin_jogo_adicionar(p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nome text;
  v_icone text;
  v_modo text;
  v_pontos int;
  v_participacao int;
  v_colocacao jsonb := '{}'::jsonb;
  v_config jsonb;
  v_formulario text;
  v_resumo text;
  v_regras jsonb := '[]'::jsonb;
  v_custom jsonb := '[]'::jsonb;
  v_slug text;
  v_id text;
  v_base text;
  v_sufixo int := 2;
  v_ordem int;
  v_pos int;
  v_txt text;
  v_val numeric;
  v_criado timestamptz := now();
  v_item text;
begin
  perform public.exigir_admin();
  if p_dados is null or jsonb_typeof(p_dados) <> 'object' then
    raise exception 'Dados da brincadeira inválidos.';
  end if;
  v_nome := btrim(regexp_replace(coalesce(p_dados->>'nome', ''), '[[:space:]]+', ' ', 'g'));
  if char_length(v_nome) < 2 then
    raise exception 'Informe o nome da brincadeira.';
  end if;
  v_icone := coalesce(nullif(btrim(coalesce(p_dados->>'icone', '')), ''), '🎯');
  v_modo := case when p_dados->>'modo' = 'livre' then 'livre' else 'colocacao' end;

  if v_modo = 'livre' then
    v_pontos := 0;
    v_txt := coalesce(p_dados->>'pontos', '');
    if v_txt ~ '^-?[0-9]+([.][0-9]+)?$' then v_pontos := round(v_txt::numeric)::int; end if;
    if v_pontos <= 0 then
      raise exception 'Informe quantos pontos cada participante selecionado recebe.';
    end if;
    v_config := jsonb_build_object('pontos', v_pontos);
    v_formulario := 'livre';
    v_resumo := 'Cada selecionado recebe ' || v_pontos || ' pontos';
    v_regras := jsonb_build_array(
      'Cada participante marcado recebe ' || v_pontos || ' pontos.',
      'O administrador seleciona quem pontua no lançamento.'
    );
  else
    v_participacao := 0;
    v_txt := coalesce(p_dados->>'participacao', '');
    if v_txt ~ '^-?[0-9]+([.][0-9]+)?$' then
      v_participacao := greatest(0, round(v_txt::numeric))::int;
    end if;
    for v_pos in 1..3 loop
      v_txt := coalesce(p_dados->'colocacao'->>(v_pos::text), '');
      v_val := 0;
      if v_txt ~ '^-?[0-9]+([.][0-9]+)?$' then
        v_val := round(v_txt::numeric);
      end if;
      if v_val > 0 then
        v_colocacao := v_colocacao || jsonb_build_object(v_pos::text, v_val::int);
      end if;
    end loop;
    if v_colocacao = '{}'::jsonb then
      raise exception 'Informe a pontuação de pelo menos uma colocação (1º, 2º ou 3º).';
    end if;
    v_config := jsonb_build_object('participacao', v_participacao, 'colocacao', v_colocacao);
    v_formulario := 'colocacao';
    v_resumo := '';
    if v_participacao > 0 then
      v_resumo := 'Participação ' || v_participacao;
      v_regras := v_regras || jsonb_build_array('Participação: ' || v_participacao || ' pontos.');
    end if;
    for v_pos in 1..3 loop
      if v_colocacao ? v_pos::text then
        if v_resumo <> '' then v_resumo := v_resumo || ' · '; end if;
        v_resumo := v_resumo || v_pos::text || 'º ' || (v_colocacao->>(v_pos::text));
        v_regras := v_regras || jsonb_build_array(
          v_pos::text || 'º lugar: ' || (v_colocacao->>(v_pos::text)) || ' pontos.'
        );
      end if;
    end loop;
    if v_participacao > 0 then
      v_regras := v_regras || jsonb_build_array('Os pontos de participação são acumulativos com a colocação.');
    end if;
  end if;

  if p_dados ? 'regras' and jsonb_typeof(p_dados->'regras') = 'array' then
    for v_item in select value from jsonb_array_elements_text(p_dados->'regras') loop
      if btrim(coalesce(v_item, '')) <> '' then
        v_custom := v_custom || jsonb_build_array(btrim(v_item));
      end if;
    end loop;
    if jsonb_array_length(v_custom) > 0 then
      v_regras := v_custom;
    end if;
  end if;

  v_slug := btrim(regexp_replace(public.normalizar_nome(v_nome), '[^a-z0-9]+', '-', 'g'), '-');
  if v_slug = '' then v_slug := 'brincadeira'; end if;
  v_base := v_slug;
  v_id := v_base;
  while exists (select 1 from public.jogos where id = v_id) loop
    v_id := v_base || '-' || v_sufixo;
    v_sufixo := v_sufixo + 1;
  end loop;
  select coalesce(max(ordem), -1) + 1 into v_ordem from public.jogos;
  insert into public.jogos (id, nome, icone, formulario, resumo, regras, config, personalizado, ordem, criado_em)
  values (v_id, v_nome, v_icone, v_formulario, v_resumo, v_regras, v_config, true, v_ordem, v_criado);
  perform public.registrar_log('jogo', 'Brincadeira adicionada: ' || v_nome || ' (' || v_resumo || ').');
  perform public.marcar_revisao();
  return jsonb_build_object(
    'id', v_id, 'nome', v_nome, 'icone', v_icone, 'formulario', v_formulario,
    'resumo', v_resumo, 'regras', v_regras, 'config', v_config,
    'personalizado', true, 'criadoEm', v_criado
  );
end;
$$;

create or replace function public.admin_jogo_remover(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.jogos%rowtype;
begin
  perform public.exigir_admin();
  select * into v_row from public.jogos where id = p_id for update;
  if not found then raise exception 'Brincadeira não encontrada.'; end if;
  delete from public.jogos where id = p_id;
  perform public.registrar_log('jogo', 'Brincadeira removida: ' || v_row.nome || '.');
  perform public.marcar_revisao();
  return jsonb_build_object('id', v_row.id, 'nome', v_row.nome);
end;
$$;

create or replace function public.admin_jogos_restaurar()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total int := 0;
begin
  perform public.exigir_admin();
  delete from public.jogos where id is not null;
  insert into public.jogos (id, nome, icone, formulario, resumo, regras, config, personalizado, ordem)
  select
    x->>'id', x->>'nome', coalesce(x->>'icone', '🎯'), coalesce(x->>'formulario', 'colocacao'),
    coalesce(x->>'resumo', ''), coalesce(x->'regras', '[]'::jsonb), coalesce(x->'config', '{}'::jsonb),
    false, (ord - 1)::int
  from jsonb_array_elements(public.jogos_padrao()) with ordinality as t(x, ord);
  get diagnostics v_total = row_count;
  perform public.registrar_log('jogo', 'Catálogo padrão de brincadeiras restaurado (' || v_total || ' jogos).');
  perform public.marcar_revisao();
  return jsonb_build_object('ok', true, 'total', v_total);
end;
$$;

-- ------------------------------------------------------------
-- RPCs administrativas — desempate e configuração
-- ------------------------------------------------------------

create or replace function public.admin_definir_desempate(
  p_ids text[],
  p_ordem text[],
  p_justificativa text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_just text;
  v_chave text;
  v_ordem_chave text;
  v_entry jsonb;
  v_nomes text;
  v_qtd int;
begin
  perform public.exigir_admin();
  v_just := btrim(coalesce(p_justificativa, ''));
  if char_length(v_just) < 5 then
    raise exception 'Registre a justificativa da decisão de desempate (mínimo 5 caracteres).';
  end if;
  if p_ids is null or p_ordem is null or array_length(p_ids, 1) is null
     or array_length(p_ids, 1) <> coalesce(array_length(p_ordem, 1), 0) then
    raise exception 'Ordem de desempate inválida.';
  end if;
  select array_to_string(array_agg(t.x order by t.x collate "C"), '|') into v_chave
    from unnest(p_ids) as t(x);
  select array_to_string(array_agg(t.x order by t.x collate "C"), '|') into v_ordem_chave
    from unnest(p_ordem) as t(x);
  if v_chave is distinct from v_ordem_chave then
    raise exception 'A ordem precisa conter exatamente os participantes empatados.';
  end if;
  v_qtd := array_length(p_ids, 1);
  v_entry := jsonb_build_object(
    'ordem', to_jsonb(p_ordem),
    'justificativa', v_just,
    'dataISO', now(),
    'admin', 'Administrador'
  );
  update public.config
     set desempates = jsonb_set(coalesce(desempates, '{}'::jsonb), array[v_chave], v_entry, true)
   where id = 1;
  select string_agg(coalesce(p.nome, x.id), ' > ' order by x.ord) into v_nomes
    from unnest(p_ordem) with ordinality as x(id, ord)
    left join public.participantes p on p.id = x.id;
  perform public.registrar_log(
    'desempate',
    'Critério de desempate definido para ' || v_qtd || ' participantes: ' ||
      coalesce(v_nomes, '') || '. Justificativa: ' || v_just
  );
  perform public.marcar_revisao();
  return v_entry;
end;
$$;

create or replace function public.admin_atualizar_config(p_alteracoes jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.config%rowtype;
  v_bexigas int;
  v_podio boolean;
  v_encerrada boolean;
  v_num numeric;
begin
  perform public.exigir_admin();
  select * into v_cfg from public.config where id = 1 for update;
  v_bexigas := v_cfg.apostas_bexigas;
  v_podio := v_cfg.podio_liberado;
  v_encerrada := v_cfg.competicao_encerrada;
  if p_alteracoes is not null and jsonb_typeof(p_alteracoes) = 'object' then
    if p_alteracoes ? 'apostasBexigas' and jsonb_typeof(p_alteracoes->'apostasBexigas') = 'number' then
      v_num := (p_alteracoes->>'apostasBexigas')::numeric;
      if v_num < 1 then
        raise exception 'Os pontos de aposta devem ser um número maior que zero.';
      end if;
      v_bexigas := round(v_num)::int;
    end if;
    if p_alteracoes ? 'podioLiberado' and jsonb_typeof(p_alteracoes->'podioLiberado') = 'boolean' then
      v_podio := (p_alteracoes->>'podioLiberado')::boolean;
    end if;
    if p_alteracoes ? 'competicaoEncerrada' and jsonb_typeof(p_alteracoes->'competicaoEncerrada') = 'boolean' then
      v_encerrada := (p_alteracoes->>'competicaoEncerrada')::boolean;
    end if;
  end if;
  update public.config
     set apostas_bexigas = v_bexigas,
         podio_liberado = v_podio,
         competicao_encerrada = v_encerrada
   where id = 1;
  if v_cfg.competicao_encerrada is distinct from v_encerrada then
    perform public.registrar_log(
      'sistema',
      case when v_encerrada then 'Competição encerrada pelo administrador.'
           else 'Competição reaberta pelo administrador.' end
    );
  end if;
  if v_cfg.podio_liberado is distinct from v_podio then
    perform public.registrar_log(
      'sistema',
      case when v_podio then 'Divulgação do pódio liberada na página inicial.'
           else 'Divulgação do pódio ocultada na página inicial.' end
    );
  end if;
  perform public.marcar_revisao();
  update public.config set atualizado_em = now() where id = 1;
  return jsonb_build_object(
    'versao', 1,
    'competicaoEncerrada', v_encerrada,
    'podioLiberado', v_podio,
    'apostas', jsonb_build_object('bexigas', v_bexigas),
    'desempates', v_cfg.desempates
  );
end;
$$;

-- ------------------------------------------------------------
-- RPCs administrativas — WhatsApp (configuração privada)
-- ------------------------------------------------------------

create or replace function public.admin_whatsapp_configurar(p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_w public.whatsapp_config%rowtype;
  v_ativo boolean;
  v_telefone text;
  v_chave text;
  v_data date;
  v_data_anterior date;
  v_intervalo int;
  v_inicio text;
  v_fim text;
  v_txt text;
begin
  perform public.exigir_admin();
  select * into v_w from public.whatsapp_config where id = 1 for update;
  if not found then
    insert into public.whatsapp_config (id) values (1)
    on conflict (id) do nothing;
    select * into v_w from public.whatsapp_config where id = 1 for update;
  end if;
  if p_dados is null then p_dados := '{}'::jsonb; end if;
  if jsonb_typeof(p_dados) <> 'object' then
    raise exception 'Dados do WhatsApp inválidos.';
  end if;
  v_ativo := v_w.ativo;
  v_telefone := v_w.telefone;
  v_chave := v_w.chave_api;
  v_data := v_w.data;
  v_data_anterior := v_w.data;
  v_intervalo := v_w.intervalo_min;
  v_inicio := v_w.silencio_inicio;
  v_fim := v_w.silencio_fim;

  if p_dados ? 'ativo' then
    if jsonb_typeof(p_dados->'ativo') = 'boolean' then
      v_ativo := (p_dados->>'ativo')::boolean;
    else
      v_ativo := lower(coalesce(p_dados->>'ativo', '')) in ('true', 't', '1', 'sim');
    end if;
  end if;
  if p_dados ? 'telefone' then
    v_telefone := regexp_replace(coalesce(p_dados->>'telefone', ''), '[^0-9]', '', 'g');
    if v_telefone <> '' and (length(v_telefone) < 10 or length(v_telefone) > 15) then
      raise exception 'Informe o telefone com DDI + DDD + número, somente números (ex.: 5564999999999).';
    end if;
  end if;
  if p_dados ? 'chaveApi' then
    v_txt := btrim(coalesce(p_dados->>'chaveApi', ''));
    if v_txt <> '' then
      v_chave := v_txt;
    end if;
  end if;
  if p_dados ? 'data' then
    v_txt := btrim(coalesce(p_dados->>'data', ''));
    if v_txt = '' then
      v_data := null;
    elsif v_txt ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      begin
        v_data := v_txt::date;
      exception when others then
        raise exception 'Data inválida. Use o formato AAAA-MM-DD.';
      end;
    else
      raise exception 'Data inválida. Use o formato AAAA-MM-DD.';
    end if;
  end if;
  if p_dados ? 'intervaloMin' then
    begin
      v_intervalo := round((p_dados->>'intervaloMin')::numeric)::int;
    exception when others then
      raise exception 'Intervalo inválido.';
    end;
    if v_intervalo < 10 or v_intervalo > 1440 then
      raise exception 'O intervalo deve ficar entre 10 e 1440 minutos.';
    end if;
  end if;
  if p_dados ? 'silencioInicio' then
    v_txt := btrim(coalesce(p_dados->>'silencioInicio', ''));
    if v_txt <> '' and v_txt !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Horário de início do silêncio inválido (use HH:MM).';
    end if;
    v_inicio := coalesce(nullif(v_txt, ''), '00:00');
  end if;
  if p_dados ? 'silencioFim' then
    v_txt := btrim(coalesce(p_dados->>'silencioFim', ''));
    if v_txt <> '' and v_txt !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Horário de fim do silêncio inválido (use HH:MM).';
    end if;
    v_fim := coalesce(nullif(v_txt, ''), '08:00');
  end if;

  if v_ativo then
    if coalesce(v_telefone, '') = '' then
      raise exception 'Informe o telefone do WhatsApp antes de ativar os envios.';
    end if;
    if v_data is null then
      raise exception 'Informe a data do envio antes de ativar os envios.';
    end if;
    if coalesce(v_chave, '') = '' then
      raise exception 'Informe a chave da API do CallMeBot antes de ativar os envios.';
    end if;
  end if;

  update public.whatsapp_config
     set ativo = v_ativo,
         telefone = coalesce(v_telefone, ''),
         chave_api = coalesce(v_chave, ''),
         data = v_data,
         silencio_inicio = coalesce(v_inicio, '00:00'),
         silencio_fim = coalesce(v_fim, '08:00'),
         intervalo_min = v_intervalo,
         ultima_tentativa_iso = case when v_data is distinct from v_data_anterior then null else ultima_tentativa_iso end,
         ultimo_envio_iso = case when v_data is distinct from v_data_anterior then null else ultimo_envio_iso end,
         ultimo_status = case when v_data is distinct from v_data_anterior then '' else ultimo_status end,
         ultimo_erro = case when v_data is distinct from v_data_anterior then '' else ultimo_erro end,
         atualizado_em = now()
   where id = 1
  returning * into v_w;
  perform public.marcar_revisao();
  return public.whatsapp_json(v_w);
end;
$$;

-- ------------------------------------------------------------
-- Backup / restauração
-- ------------------------------------------------------------

create or replace function public.admin_importar_backup(p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.config%rowtype;
  v_cfg_in jsonb;
  v_item jsonb;
  v_jogos jsonb;
  v_id text;
  v_nome text;
  v_cat text;
  v_pontos int;
  v_ativo boolean;
  v_criado timestamptz;
  v_ordem int;
  v_icon text;
  v_form text;
  v_resumo text;
  v_regras jsonb;
  v_config jsonb;
  v_pers bool;
  v_lanc_id text;
  v_evento text;
  v_data timestamptz;
  v_tipo text;
  v_jogo_id text;
  v_jogo_nome text;
  v_part_id text;
  v_part_nome text;
  v_l_pontos int;
  v_motivo text;
  v_admin text;
  v_extras jsonb;
  v_assin text;
  v_bexigas int;
  v_podio boolean;
  v_encerrada boolean;
  v_desemp jsonb;
  v_num numeric;
begin
  perform public.exigir_admin();
  if p_dados is null or jsonb_typeof(p_dados) <> 'object'
     or coalesce(jsonb_typeof(p_dados->'participantes'), '') <> 'array'
     or coalesce(jsonb_typeof(p_dados->'config'), '') <> 'object' then
    raise exception 'Arquivo de backup inválido.';
  end if;
  select * into v_cfg from public.config where id = 1 for update;
  v_cfg_in := p_dados->'config';
  for v_item in select value from jsonb_array_elements(p_dados->'participantes') loop
    if jsonb_typeof(v_item) <> 'object' or coalesce(v_item->>'id', '') = '' or v_item->>'nome' is null then
      raise exception 'Participante inválido no backup.';
    end if;
  end loop;
  if p_dados ? 'jogos' and jsonb_typeof(p_dados->'jogos') = 'array' then
    v_jogos := p_dados->'jogos';
  else
    v_jogos := public.jogos_padrao();
  end if;

  delete from public.lancamentos where id is not null;
  delete from public.participantes where id is not null;
  delete from public.jogos where id is not null;

  for v_item in select value from jsonb_array_elements(p_dados->'participantes') loop
    v_id := v_item->>'id';
    v_nome := btrim(regexp_replace(coalesce(v_item->>'nome', ''), '[[:space:]]+', ' ', 'g'));
    v_cat := coalesce(v_item->>'categoria', '');
    if v_cat not in ('adulto', 'crianca') then
      raise exception 'Categoria inválida para %.', v_nome;
    end if;
    v_pontos := 0;
    begin
      v_pontos := round(coalesce((v_item->>'pontos')::numeric, 0))::int;
    exception when others then
      raise exception 'Pontuação inválida para %.', v_nome;
    end;
    if v_pontos < 0 then
      raise exception 'Pontuação inválida para %.', v_nome;
    end if;
    v_ativo := true;
    if jsonb_typeof(v_item->'ativo') = 'boolean' then
      v_ativo := (v_item->>'ativo')::boolean;
    end if;
    v_criado := now();
    begin
      if nullif(v_item->>'criadoEm', '') is not null then
        v_criado := (v_item->>'criadoEm')::timestamptz;
      end if;
    exception when others then
      v_criado := now();
    end;
    insert into public.participantes (id, nome, categoria, pontos, ativo, criado_em)
    values (v_id, v_nome, v_cat, v_pontos, v_ativo, v_criado);
  end loop;

  v_ordem := 0;
  for v_item in select value from jsonb_array_elements(v_jogos) loop
    if jsonb_typeof(v_item) <> 'object' or coalesce(v_item->>'id', '') = '' or v_item->>'nome' is null then
      raise exception 'Brincadeira inválida no backup.';
    end if;
    v_icon := coalesce(nullif(btrim(coalesce(v_item->>'icone', '')), ''), '🎯');
    v_form := coalesce(nullif(btrim(coalesce(v_item->>'formulario', '')), ''), 'colocacao');
    v_resumo := coalesce(v_item->>'resumo', '');
    v_regras := case when jsonb_typeof(v_item->'regras') = 'array' then v_item->'regras' else '[]'::jsonb end;
    v_config := case when jsonb_typeof(v_item->'config') = 'object' then v_item->'config' else '{}'::jsonb end;
    v_pers := false;
    if jsonb_typeof(v_item->'personalizado') = 'boolean' then
      v_pers := (v_item->>'personalizado')::boolean;
    end if;
    v_criado := now();
    begin
      if nullif(v_item->>'criadoEm', '') is not null then
        v_criado := (v_item->>'criadoEm')::timestamptz;
      end if;
    exception when others then
      v_criado := now();
    end;
    insert into public.jogos (id, nome, icone, formulario, resumo, regras, config, personalizado, ordem, criado_em)
    values (v_item->>'id', v_item->>'nome', v_icon, v_form, v_resumo, v_regras, v_config, v_pers, v_ordem, v_criado);
    v_ordem := v_ordem + 1;
  end loop;

  if p_dados ? 'lancamentos' and jsonb_typeof(p_dados->'lancamentos') = 'array' then
    for v_item in select value from jsonb_array_elements(p_dados->'lancamentos') loop
      if jsonb_typeof(v_item) <> 'object' then continue; end if;
      v_lanc_id := coalesce(nullif(v_item->>'id', ''), 'l_' || replace(gen_random_uuid()::text, '-', ''));
      v_evento := nullif(v_item->>'eventoId', '');
      v_data := now();
      begin
        if nullif(v_item->>'dataISO', '') is not null then
          v_data := (v_item->>'dataISO')::timestamptz;
        end if;
      exception when others then
        v_data := now();
      end;
      v_tipo := coalesce(nullif(v_item->>'tipo', ''), 'sistema');
      v_jogo_id := nullif(v_item->>'jogoId', '');
      v_jogo_nome := nullif(v_item->>'jogoNome', '');
      v_part_id := nullif(v_item->>'participanteId', '');
      v_part_nome := nullif(v_item->>'participanteNome', '');
      v_l_pontos := 0;
      begin
        v_l_pontos := round(coalesce((v_item->>'pontos')::numeric, 0))::int;
      exception when others then
        v_l_pontos := 0;
      end;
      v_motivo := coalesce(v_item->>'motivo', '');
      v_admin := coalesce(nullif(v_item->>'admin', ''), 'Administrador');
      v_extras := case when v_item ? 'extras' and jsonb_typeof(v_item->'extras') <> 'null'
                       then v_item->'extras' else null end;
      v_assin := nullif(v_item->>'assinatura', '');
      insert into public.lancamentos (
        id, evento_id, data_iso, tipo, jogo_id, jogo_nome, participante_id,
        participante_nome, pontos, motivo, admin, extras, assinatura
      ) values (
        v_lanc_id, v_evento, v_data, v_tipo, v_jogo_id, v_jogo_nome, v_part_id,
        v_part_nome, v_l_pontos, v_motivo, v_admin, v_extras, v_assin
      );
    end loop;
  end if;

  v_bexigas := 10;
  v_podio := false;
  v_encerrada := false;
  v_desemp := '{}'::jsonb;
  if jsonb_typeof(v_cfg_in->'competicaoEncerrada') = 'boolean' then
    v_encerrada := (v_cfg_in->>'competicaoEncerrada')::boolean;
  end if;
  if jsonb_typeof(v_cfg_in->'podioLiberado') = 'boolean' then
    v_podio := (v_cfg_in->>'podioLiberado')::boolean;
  end if;
  if jsonb_typeof(v_cfg_in->'apostas') = 'object' then
    begin
      v_num := round((v_cfg_in->'apostas'->>'bexigas')::numeric);
      if v_num >= 1 then v_bexigas := v_num::int; end if;
    exception when others then
      v_bexigas := 10;
    end;
  end if;
  if jsonb_typeof(v_cfg_in->'desempates') = 'object' then
    v_desemp := v_cfg_in->'desempates';
  end if;
  update public.config
     set competicao_encerrada = v_encerrada,
         podio_liberado = v_podio,
         apostas_bexigas = v_bexigas,
         desempates = v_desemp
   where id = 1;
  perform public.marcar_revisao();
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_restaurar_inicial()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.exigir_admin();
  delete from public.lancamentos where id is not null;
  delete from public.participantes where id is not null;
  delete from public.jogos where id is not null;
  insert into public.participantes (id, nome, categoria, pontos, ativo)
  select x->>'id', x->>'nome', x->>'categoria', 0, true
  from jsonb_array_elements(public.participantes_padrao()) as x;
  insert into public.jogos (id, nome, icone, formulario, resumo, regras, config, personalizado, ordem)
  select
    x->>'id', x->>'nome', coalesce(x->>'icone', '🎯'), coalesce(x->>'formulario', 'colocacao'),
    coalesce(x->>'resumo', ''), coalesce(x->'regras', '[]'::jsonb), coalesce(x->'config', '{}'::jsonb),
    false, (ord - 1)::int
  from jsonb_array_elements(public.jogos_padrao()) with ordinality as t(x, ord);
  update public.config
     set competicao_encerrada = false,
         podio_liberado = false,
         apostas_bexigas = 10,
         desempates = '{}'::jsonb
   where id = 1;
  perform public.marcar_revisao();
  return jsonb_build_object('ok', true);
end;
$$;

-- ------------------------------------------------------------
-- Grants das RPCs
-- ------------------------------------------------------------

grant execute on function public.estado_publico() to anon, authenticated;
grant execute on function public.ranking() to anon, authenticated;
grant execute on function public.eh_admin() to anon, authenticated;
grant execute on function public.admin_whatsapp_obter() to authenticated;
grant execute on function public.admin_participante_adicionar(text, text) to authenticated;
grant execute on function public.admin_participante_editar(text, text, text) to authenticated;
grant execute on function public.admin_participante_definir_ativo(text, boolean) to authenticated;
grant execute on function public.admin_registrar_evento(text, text, jsonb, jsonb, text) to authenticated;
grant execute on function public.admin_ajustar_pontos(text, numeric, text) to authenticated;
grant execute on function public.admin_jogo_adicionar(jsonb) to authenticated;
grant execute on function public.admin_jogo_remover(text) to authenticated;
grant execute on function public.admin_jogos_restaurar() to authenticated;
grant execute on function public.admin_definir_desempate(text[], text[], text) to authenticated;
grant execute on function public.admin_atualizar_config(jsonb) to authenticated;
grant execute on function public.admin_whatsapp_configurar(jsonb) to authenticated;
grant execute on function public.admin_importar_backup(jsonb) to authenticated;
grant execute on function public.admin_restaurar_inicial() to authenticated;

revoke all on function public.admin_whatsapp_obter() from public, anon;
revoke all on function public.admin_participante_adicionar(text, text) from public, anon;
revoke all on function public.admin_participante_editar(text, text, text) from public, anon;
revoke all on function public.admin_participante_definir_ativo(text, boolean) from public, anon;
revoke all on function public.admin_registrar_evento(text, text, jsonb, jsonb, text) from public, anon;
revoke all on function public.admin_ajustar_pontos(text, numeric, text) from public, anon;
revoke all on function public.admin_jogo_adicionar(jsonb) from public, anon;
revoke all on function public.admin_jogo_remover(text) from public, anon;
revoke all on function public.admin_jogos_restaurar() from public, anon;
revoke all on function public.admin_definir_desempate(text[], text[], text) from public, anon;
revoke all on function public.admin_atualizar_config(jsonb) from public, anon;
revoke all on function public.admin_whatsapp_configurar(jsonb) from public, anon;
revoke all on function public.admin_importar_backup(jsonb) from public, anon;
revoke all on function public.admin_restaurar_inicial() from public, anon;

-- ------------------------------------------------------------
-- Realtime (atualizações ao vivo)
-- ------------------------------------------------------------

do $$
declare
  v_tabela text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach v_tabela in array array['participantes', 'jogos', 'lancamentos', 'config'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_tabela
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_tabela);
    end if;
  end loop;
end;
$$;

-- ------------------------------------------------------------
-- Agendador do WhatsApp: chama o Edge Function a cada minuto
-- ------------------------------------------------------------

do $$
begin
  begin
    perform cron.unschedule('revellion-whatsapp');
  exception when others then
    null;
  end;
  perform cron.schedule(
    'revellion-whatsapp',
    '* * * * *',
    $cron$
      select net.http_post(
        url := 'https://ejgcuyucbbftsehvpafj.supabase.co/functions/v1/whatsapp',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', 'sb_publishable_k4r0qiZYHTBA0uZ2ENRlIg_zzRFDNpy',
          'Authorization', 'Bearer sb_publishable_k4r0qiZYHTBA0uZ2ENRlIg_zzRFDNpy'
        ),
        body := '{"acao":"verificar"}'::jsonb,
        timeout_milliseconds := 20000
      );
    $cron$
  );
end;
$$;

notify pgrst, 'reload schema';
