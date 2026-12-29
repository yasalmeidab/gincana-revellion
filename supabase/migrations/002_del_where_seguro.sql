-- ============================================================
-- Gincana Revellion — correção de compatibilidade com Safe Updates
-- Aplica sobre o banco já criado por 001_schema.sql.
--
-- A proteção "safe updates" do SQL Editor (pg_safeupdate) recusa
-- DELETE sem cláusula WHERE, inclusive dentro das funções chamadas
-- pelo painel. Este script recria as três funções que apagavam
-- tabelas inteiras usando WHERE explícito.
-- ============================================================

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
