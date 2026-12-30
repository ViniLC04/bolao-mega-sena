-- Fase 22: (1) jogos só para conta logada que participa do bolão; (2) foto do recibo da Caixa e comprovantes
-- próprios visíveis ao dono; (3) registro das mensagens enviadas (para valer em qualquer aparelho).

-- Conta logada ligada a uma inscrição neste bolão (paga ou não).
create or replace function public.sou_participante_do_bolao(p_bolao uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1
    from public.participantes p
    join public.cotas c on c.participante_id = p.id
    where p.user_id = auth.uid() and p.link_ativo and c.bolao_id = p_bolao
  )
$$;

-- ---------- Jogos: só com login (os três caminhos antigos sem login deixam de mostrar) ----------
create or replace function public.publico_bolao_jogos(p_token text) returns table (
  recibo_ordem smallint, k smallint, g smallint, jogo_ordem smallint, dezenas smallint[]
)
language sql stable security definer set search_path = public as $$
  select r.ordem, r.k, r.g, j.ordem, j.dezenas
  from public.bolao_links l
  join public.bolaos b on b.id = l.bolao_id and b.status = 'congelado'
  join public.recibos r on r.bolao_id = b.id
  join public.jogos j on j.recibo_id = r.id
  where l.ativo and length(coalesce(p_token, '')) = 64 and l.token = p_token
    and public.sou_participante_do_bolao(b.id)
  order by r.ordem, j.ordem
$$;

create or replace function public.publico_jogos(p_bolao uuid) returns table (
  recibo_ordem smallint, k smallint, g smallint, jogo_ordem smallint, dezenas smallint[]
)
language sql stable security definer set search_path = public as $$
  select r.ordem, r.k, r.g, j.ordem, j.dezenas
  from public.bolaos b
  join public.recibos r on r.bolao_id = b.id
  join public.jogos j on j.recibo_id = r.id
  where b.id = p_bolao and b.status = 'congelado'
    and public.sou_participante_do_bolao(b.id)
  order by r.ordem, j.ordem
$$;

create or replace function public.publico_participante_jogos(p_token text, p_bolao uuid) returns table (
  recibo_ordem smallint, k smallint, g smallint, jogo_ordem smallint, dezenas smallint[]
)
language sql stable security definer set search_path = public as $$
  select r.ordem, r.k, r.g, j.ordem, j.dezenas
  from public.participantes p
  join public.cotas c on c.participante_id = p.id and c.bolao_id = p_bolao
  join public.bolaos b on b.id = c.bolao_id and b.status = 'congelado'
  join public.recibos r on r.bolao_id = b.id
  join public.jogos j on j.recibo_id = r.id
  where p.link_ativo and p.link_token is not null and length(coalesce(p_token, '')) = 64 and p.link_token = p_token
    and auth.uid() is not null and p.user_id = auth.uid()
  order by r.ordem, j.ordem
$$;

-- ---------- Foto do recibo da Caixa (só depois de congelado, só para quem participa) ----------
create or replace function public.minhas_fotos_recibo(p_bolao uuid) returns table (ordem smallint, foto_path text)
language sql stable security definer set search_path = public as $$
  select r.ordem, r.foto_path
  from public.recibos r
  join public.bolaos b on b.id = r.bolao_id and b.status = 'congelado'
  where r.bolao_id = p_bolao and r.foto_path is not null and public.sou_participante_do_bolao(p_bolao)
  order by r.ordem
$$;

create or replace function public.foto_recibo_visivel(p_nome text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.recibos r
    join public.bolaos b on b.id = r.bolao_id and b.status = 'congelado'
    where r.foto_path = p_nome and public.sou_participante_do_bolao(r.bolao_id)
  )
$$;

-- ---------- Comprovantes de pagamento: cada pessoa vê só os próprios ----------
create or replace function public.meus_comprovantes(p_bolao uuid) returns table (caminho text, nome_arquivo text, criado_em timestamptz)
language sql stable security definer set search_path = public as $$
  select cm.caminho, cm.nome_arquivo, cm.criado_em
  from public.comprovantes cm
  join public.cotas c on c.id = cm.cota_id and c.bolao_id = p_bolao
  join public.participantes p on p.id = c.participante_id
  where auth.uid() is not null and p.user_id = auth.uid()
  order by cm.criado_em
$$;

create or replace function public.comprovante_e_meu(p_nome text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from public.participantes p
    where p.user_id = auth.uid() and p.link_token is not null and p.link_token = split_part(p_nome, '/', 1)
  )
$$;

drop policy if exists recibos_participante_ler on storage.objects;
create policy recibos_participante_ler on storage.objects for select to authenticated
  using (bucket_id = 'recibos' and public.foto_recibo_visivel(name));
drop policy if exists comprovantes_dono_ler on storage.objects;
create policy comprovantes_dono_ler on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes' and public.comprovante_e_meu(name));

-- ---------- Mensagens enviadas (só o ADM) ----------
create table if not exists public.mensagens_enviadas (
  bolao_id        uuid not null references public.bolaos (id) on delete cascade,
  modelo          text not null check (char_length(modelo) between 1 and 30),
  participante_id uuid not null references public.participantes (id) on delete cascade,
  enviado_em      timestamptz not null default now(),
  primary key (bolao_id, modelo, participante_id)
);
alter table public.mensagens_enviadas enable row level security;
alter table public.mensagens_enviadas force row level security;
drop policy if exists mensagens_adm on public.mensagens_enviadas;
create policy mensagens_adm on public.mensagens_enviadas for all to authenticated using (public.is_adm()) with check (public.is_adm());
revoke all on public.mensagens_enviadas from anon, authenticated;
grant select, insert, update, delete on public.mensagens_enviadas to authenticated;
grant all on public.mensagens_enviadas to service_role;

-- ---------- Permissões ----------
revoke all on function public.sou_participante_do_bolao(uuid)             from public, anon, authenticated;
revoke all on function public.publico_bolao_jogos(text)                   from public, anon, authenticated;
revoke all on function public.publico_jogos(uuid)                         from public, anon, authenticated;
revoke all on function public.publico_participante_jogos(text, uuid)     from public, anon, authenticated;
revoke all on function public.minhas_fotos_recibo(uuid)                   from public, anon, authenticated;
revoke all on function public.foto_recibo_visivel(text)                   from public, anon, authenticated;
revoke all on function public.meus_comprovantes(uuid)                     from public, anon, authenticated;
revoke all on function public.comprovante_e_meu(text)                     from public, anon, authenticated;
-- as páginas chamam as de jogos também sem login (devolvem vazio), então anon continua podendo executar essas três
grant execute on function public.publico_bolao_jogos(text)               to anon, authenticated, service_role;
grant execute on function public.publico_jogos(uuid)                     to anon, authenticated, service_role;
grant execute on function public.publico_participante_jogos(text, uuid) to anon, authenticated, service_role;
grant execute on function public.sou_participante_do_bolao(uuid)         to authenticated, service_role;
grant execute on function public.minhas_fotos_recibo(uuid)               to authenticated, service_role;
grant execute on function public.foto_recibo_visivel(text)               to authenticated, service_role;
grant execute on function public.meus_comprovantes(uuid)                 to authenticated, service_role;
grant execute on function public.comprovante_e_meu(text)                 to authenticated, service_role;
