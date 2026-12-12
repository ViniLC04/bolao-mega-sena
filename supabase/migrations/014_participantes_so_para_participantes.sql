-- Fase 17: a lista de quem apostou só aparece para quem participa do bolão (conta logada, ligada
-- a uma participação com pagamento confirmado). Os demais veem só a quantidade de cotas.

create or replace function public.sou_participante_confirmado(p_bolao uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1
    from public.participantes p
    join public.cotas c on c.participante_id = p.id
    where p.user_id = auth.uid() and p.link_ativo
      and c.bolao_id = p_bolao
      and (c.origem = 'adm' or c.qtd_paga > 0)
  )
$$;

-- Lista "primeiro nome + cotas" de um bolão (homônimos numerados). Uso interno.
create or replace function public.lista_primeiros_nomes(p_bolao uuid) returns table (nome text, qtd int)
language sql stable security definer set search_path = public as $$
  with base as (
    select left(split_part(btrim(p.nome), ' ', 1), 30) as primeiro, c.qtd, c.criado_em, p.id
    from public.cotas c
    join public.participantes p on p.id = c.participante_id
    where c.bolao_id = p_bolao and (c.origem = 'adm' or c.qtd_paga > 0)
  ),
  numerado as (
    select primeiro, qtd,
           row_number() over (partition by lower(primeiro) order by criado_em, id) as n,
           count(*) over (partition by lower(primeiro)) as total
    from base
  )
  select case when total > 1 then primeiro || ' (' || n || ')' else primeiro end, qtd::int
  from numerado order by qtd desc, primeiro, n
$$;

create or replace function public.publico_bolao_participantes(p_token text) returns table (nome text, qtd int)
language sql stable security definer set search_path = public as $$
  select x.nome, x.qtd
  from public.bolao_links l
  cross join lateral public.lista_primeiros_nomes(l.bolao_id) x
  where l.ativo and length(coalesce(p_token, '')) = 64 and l.token = p_token
    and public.sou_participante_confirmado(l.bolao_id)
$$;

create or replace function public.detalhe_do_meu_bolao(p_bolao uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  b public.bolaos%rowtype;
begin
  if not public.sou_participante_confirmado(p_bolao) then
    return null;
  end if;
  select * into b from public.bolaos where id = p_bolao;
  return jsonb_build_object(
    'status', b.status,
    'n_cotas', b.n_cotas,
    'inscricoes_ate', b.inscricoes_ate,
    'cotas_vendidas', (select coalesce(sum(c.qtd), 0) from public.cotas c where c.bolao_id = p_bolao),
    'cotas_pagas', (select coalesce(sum(c.qtd_paga), 0) from public.cotas c where c.bolao_id = p_bolao),
    'participantes', coalesce((select jsonb_agg(jsonb_build_object('nome', x.nome, 'qtd', x.qtd)) from public.lista_primeiros_nomes(p_bolao) x), '[]'::jsonb)
  );
end
$$;

revoke all on function public.sou_participante_confirmado(uuid) from public, anon, authenticated;
revoke all on function public.lista_primeiros_nomes(uuid)       from public, anon, authenticated;
revoke all on function public.detalhe_do_meu_bolao(uuid)        from public, anon, authenticated;
revoke all on function public.publico_bolao_participantes(text) from public, anon, authenticated;
grant execute on function public.sou_participante_confirmado(uuid) to authenticated, service_role;
grant execute on function public.detalhe_do_meu_bolao(uuid)        to authenticated, service_role;
grant execute on function public.publico_bolao_participantes(text) to anon, authenticated, service_role;
grant execute on function public.lista_primeiros_nomes(uuid)       to service_role;
