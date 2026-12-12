-- Fase 18: nenhum nome de apostador sai do banco. Participantes veem uma lista anônima
-- ("Apostador N", cotas, pagamento, "Você"); o painel público ganha nº de apostadores e maior participação.

drop function if exists public.publico_bolao_participantes(text);
drop function if exists public.lista_primeiros_nomes(uuid);

create function public.lista_anonima(p_bolao uuid) returns table (rotulo text, qtd int, qtd_paga int, minha boolean)
language sql stable security definer set search_path = public as $$
  select 'Apostador ' || row_number() over (order by c.qtd desc, c.criado_em, p.id),
         c.qtd::int, c.qtd_paga::int,
         (p.user_id is not null and p.user_id = auth.uid())
  from public.cotas c
  join public.participantes p on p.id = c.participante_id
  where c.bolao_id = p_bolao and (c.origem = 'adm' or c.qtd_paga > 0)
  order by c.qtd desc, c.criado_em, p.id
$$;

create function public.publico_bolao_participantes(p_token text) returns table (rotulo text, qtd int, qtd_paga int, minha boolean)
language sql stable security definer set search_path = public as $$
  select x.rotulo, x.qtd, x.qtd_paga, x.minha
  from public.bolao_links l
  cross join lateral public.lista_anonima(l.bolao_id) x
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
    'participantes', coalesce((select jsonb_agg(jsonb_build_object('rotulo', x.rotulo, 'qtd', x.qtd, 'qtd_paga', x.qtd_paga, 'minha', x.minha)) from public.lista_anonima(p_bolao) x), '[]'::jsonb)
  );
end
$$;

-- Painel público: acrescenta n_apostadores e maior_qtd (sem dizer quem)
drop function if exists public.publico_bolao(text);
create function public.publico_bolao(p_token text) returns table (
  bolao_id uuid, nome text, concurso_alvo int, n_cotas int, cota_cent bigint, status text, congelado_em timestamptz, hash text,
  jogos int, custo_cent bigint,
  cotas_vendidas int, cotas_pagas int, previsto_cent bigint, arrecadado_cent bigint, vias_entregues int,
  inscricoes_ate timestamptz, autoinscricao boolean, max_cotas_pessoa int, descricao text,
  n_apostadores int, maior_qtd int
)
language sql stable security definer set search_path = public as $$
  select b.id, b.nome, b.concurso_alvo, b.n_cotas,
         coalesce(nullif(b.regras_snapshot -> 'plano' ->> 'cotaCobradaCent', '')::bigint, b.cota_base_cent),
         b.status, b.congelado_em, b.hash,
         (select count(*) from public.jogos j join public.recibos r on r.id = j.recibo_id where r.bolao_id = b.id)::int,
         (select coalesce(sum(r.total_cent), 0) from public.recibos r where r.bolao_id = b.id)::bigint,
         coalesce(c.vendidas, 0)::int, coalesce(c.pagas, 0)::int,
         coalesce(c.previsto, 0)::bigint, coalesce(c.arrecadado, 0)::bigint, coalesce(c.vias, 0)::int,
         b.inscricoes_ate,
         (l.autoinscricao and b.status = 'aberto' and (b.inscricoes_ate is null or now() <= b.inscricoes_ate)),
         l.max_cotas_pessoa,
         b.descricao,
         coalesce(c.apostadores, 0)::int, coalesce(c.maior, 0)::int
  from public.bolao_links l
  join public.bolaos b on b.id = l.bolao_id
  left join lateral (
    select sum(qtd) as vendidas,
           sum(qtd_paga) as pagas,
           sum(valor_devido_cent) as previsto,
           sum(valor_devido_cent * qtd_paga / nullif(qtd, 0)) as arrecadado,
           sum(qtd) filter (where via_entregue) as vias,
           count(*) filter (where origem = 'adm' or qtd_paga > 0) as apostadores,
           max(qtd) filter (where origem = 'adm' or qtd_paga > 0) as maior
    from public.cotas where bolao_id = b.id
  ) c on true
  where l.ativo and length(coalesce(p_token, '')) = 64 and l.token = p_token
$$;

revoke all on function public.lista_anonima(uuid)                from public, anon, authenticated;
revoke all on function public.publico_bolao_participantes(text)  from public, anon, authenticated;
revoke all on function public.detalhe_do_meu_bolao(uuid)         from public, anon, authenticated;
revoke all on function public.publico_bolao(text)                from public, anon, authenticated;
grant execute on function public.lista_anonima(uuid)               to service_role;
grant execute on function public.publico_bolao_participantes(text) to anon, authenticated, service_role;
grant execute on function public.detalhe_do_meu_bolao(uuid)        to authenticated, service_role;
grant execute on function public.publico_bolao(text)               to anon, authenticated, service_role;
