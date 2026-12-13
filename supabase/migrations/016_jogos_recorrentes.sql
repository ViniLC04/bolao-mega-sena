-- Fase 19: jogos recorrentes do organizador. Nenhuma sena (combinação de 6 dezenas) deles pode sair em bolão.
-- Só o ADM lê e escreve. O bloqueio é feito também no congelamento do bolão.

create table if not exists public.jogos_recorrentes (
  id        uuid primary key default gen_random_uuid(),
  apelido   text not null default '' check (char_length(apelido) <= 60),
  dezenas   smallint[] not null,
  ativo     boolean not null default true,
  criado_em timestamptz not null default now(),
  constraint recorrente_dezenas_ok check (
    array_length(dezenas, 1) between 6 and 20
    and public.dezenas_jogo_validas(dezenas)
  )
);

-- Todas as senas (combo_rank, calculado pelo motor) de cada jogo recorrente.
create table if not exists public.recorrentes_cobertas (
  recorrente_id uuid not null references public.jogos_recorrentes (id) on delete cascade,
  combo_rank    int  not null check (combo_rank >= 0 and combo_rank < 50063860),
  primary key (recorrente_id, combo_rank)
);
create index if not exists recorrentes_cobertas_rank_idx on public.recorrentes_cobertas (combo_rank);

alter table public.jogos_recorrentes    enable row level security;
alter table public.recorrentes_cobertas enable row level security;
alter table public.jogos_recorrentes    force row level security;
alter table public.recorrentes_cobertas force row level security;

drop policy if exists recorrentes_ler_adm on public.jogos_recorrentes;
create policy recorrentes_ler_adm on public.jogos_recorrentes for select to authenticated using (public.is_adm());
-- (a tabela de senas é só do servidor: nenhuma política = ninguém lê pela API)

revoke all on public.jogos_recorrentes, public.recorrentes_cobertas from anon, authenticated;
grant select on public.jogos_recorrentes to authenticated;

drop trigger if exists t_audit_recorrentes on public.jogos_recorrentes;
create trigger t_audit_recorrentes after insert or update or delete on public.jogos_recorrentes
  for each row execute function public.auditar();

-- Cria ou altera um jogo recorrente. p_ranks = combo_rank de TODAS as senas do jogo (motor do app).
create or replace function public.salvar_jogo_recorrente(p_id uuid, p_apelido text, p_dezenas smallint[], p_ranks int[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := p_id;
  v_n  int;
  v_esperado int;
begin
  if not public.is_adm() then
    raise exception 'Acesso negado: só o ADM mexe nos jogos recorrentes.' using errcode = '42501';
  end if;
  v_n := coalesce(array_length(p_dezenas, 1), 0);
  v_esperado := case v_n when 6 then 1 when 7 then 7 when 8 then 28 when 9 then 84 when 10 then 210 when 11 then 462
                 when 12 then 924 when 13 then 1716 when 14 then 3003 when 15 then 5005 when 16 then 8008
                 when 17 then 12376 when 18 then 18564 when 19 then 27132 when 20 then 38760 else 0 end;
  if v_esperado = 0 then
    raise exception 'O jogo recorrente precisa ter de 6 a 20 dezenas.' using errcode = '22023';
  end if;
  if coalesce(array_length(p_ranks, 1), 0) <> v_esperado
     or (select count(distinct r) from unnest(p_ranks) as r) <> v_esperado then
    raise exception 'As combinações enviadas não batem com as dezenas do jogo.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_ranks) as r where r is null or r < 0 or r >= 50063860) then
    raise exception 'Há combinação fora do intervalo válido.' using errcode = '22023';
  end if;

  if v_id is null then
    insert into public.jogos_recorrentes (apelido, dezenas) values (coalesce(p_apelido, ''), p_dezenas) returning id into v_id;
  else
    update public.jogos_recorrentes set apelido = coalesce(p_apelido, ''), dezenas = p_dezenas where id = v_id;
    if not found then
      raise exception 'Jogo recorrente não encontrado.' using errcode = 'P0002';
    end if;
    delete from public.recorrentes_cobertas where recorrente_id = v_id;
  end if;

  insert into public.recorrentes_cobertas (recorrente_id, combo_rank)
  select v_id, r from unnest(p_ranks) as r;
  return v_id;
end;
$$;

create or replace function public.ligar_jogo_recorrente(p_id uuid, p_ativo boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_adm() then
    raise exception 'Acesso negado: só o ADM mexe nos jogos recorrentes.' using errcode = '42501';
  end if;
  update public.jogos_recorrentes set ativo = coalesce(p_ativo, true) where id = p_id;
end;
$$;

create or replace function public.remover_jogo_recorrente(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_adm() then
    raise exception 'Acesso negado: só o ADM mexe nos jogos recorrentes.' using errcode = '42501';
  end if;
  delete from public.jogos_recorrentes where id = p_id;
end;
$$;

revoke all on function public.salvar_jogo_recorrente(uuid, text, smallint[], int[]) from public, anon, authenticated;
revoke all on function public.ligar_jogo_recorrente(uuid, boolean)                  from public, anon, authenticated;
revoke all on function public.remover_jogo_recorrente(uuid)                         from public, anon, authenticated;
grant execute on function public.salvar_jogo_recorrente(uuid, text, smallint[], int[]) to authenticated, service_role;
grant execute on function public.ligar_jogo_recorrente(uuid, boolean)                  to authenticated, service_role;
grant execute on function public.remover_jogo_recorrente(uuid)                         to authenticated, service_role;

-- Congelar: além de outros bolões do concurso, recusa qualquer sena dos jogos recorrentes ATIVOS.
create or replace function public.congelar_bolao(p_bolao uuid, p_hash text, p_ranks int[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_bolao     public.bolaos%rowtype;
  v_total     int;
  v_distintos int;
  v_conflitos int;
  v_recorr    int;
  v_agora     timestamptz := now();
begin
  if not public.is_adm() then
    raise exception 'Acesso negado: só o ADM pode congelar um bolão.' using errcode = '42501';
  end if;

  select * into v_bolao from public.bolaos where id = p_bolao for update;
  if not found then
    raise exception 'Bolão não encontrado.' using errcode = 'P0002';
  end if;
  if v_bolao.status <> 'rascunho' then
    raise exception 'Este bolão já está congelado.' using errcode = 'P0001';
  end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Hash inválido: esperado SHA-256 em 64 caracteres hexadecimais.' using errcode = '22023';
  end if;

  v_total := coalesce(array_length(p_ranks, 1), 0);
  if v_total = 0 then
    raise exception 'Nenhuma combinação informada para congelar.' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_ranks) as r where r is null or r < 0 or r >= 50063860) then
    raise exception 'Há combinação fora do intervalo válido (0 a 50.063.859).' using errcode = '22023';
  end if;

  select count(distinct r) into v_distintos from unnest(p_ranks) as r;
  if v_distintos <> v_total then
    raise exception 'Há % combinação(ões) repetida(s) dentro do próprio bolão.', v_total - v_distintos using errcode = '23505';
  end if;

  select count(*) into v_conflitos
  from unnest(p_ranks) as r
  join public.combinacoes_cobertas c on c.concurso = v_bolao.concurso_alvo and c.combo_rank = r;
  if v_conflitos > 0 then
    raise exception 'Congelamento recusado: % combinação(ões) deste bolão já estão cobertas por outro bolão do concurso %.',
      v_conflitos, v_bolao.concurso_alvo using errcode = '23505';
  end if;

  select count(distinct r) into v_recorr
  from unnest(p_ranks) as r
  join public.recorrentes_cobertas rc on rc.combo_rank = r
  join public.jogos_recorrentes jr on jr.id = rc.recorrente_id and jr.ativo;
  if v_recorr > 0 then
    raise exception 'Congelamento recusado: % combinação(ões) deste bolão já estão nos seus jogos recorrentes. Gere os jogos de novo.',
      v_recorr using errcode = '23505';
  end if;

  insert into public.combinacoes_cobertas (concurso, combo_rank, bolao_id)
  select v_bolao.concurso_alvo, r, p_bolao from unnest(p_ranks) as r;

  update public.bolaos set status = 'congelado', congelado_em = v_agora, hash = p_hash where id = p_bolao;

  insert into public.auditoria (usuario, acao, tabela, registro, detalhe)
  values (auth.uid(), 'CONGELAR', 'bolaos', p_bolao::text,
          jsonb_build_object('hash', p_hash, 'combinacoes', v_total, 'concurso', v_bolao.concurso_alvo));

  return jsonb_build_object('combinacoes', v_total, 'congelado_em', v_agora);
end;
$$;

revoke all on function public.congelar_bolao(uuid, text, int[]) from public, anon, authenticated;
grant execute on function public.congelar_bolao(uuid, text, int[]) to authenticated;
