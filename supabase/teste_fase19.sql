-- =====================================================================================================
-- TESTE dos jogos recorrentes (Fase 19), rodado DENTRO do banco. Rode DEPOIS de 016_jogos_recorrentes.sql.
-- COMO USAR: SQL Editor → New query → cole TUDO → Run.
-- O RESULTADO APARECE COMO UM "ERRO": "TUDO OK: ..." = passou; "FALHOU: ..." = falhou. Nada fica gravado (rollback).
-- =====================================================================================================
do $$
declare
  v_adm  uuid;
  v_rec  uuid;
  v_b1   uuid;
  v_b2   uuid;
  v_hash text := repeat('b', 64);
begin
  select user_id into v_adm from public.admins limit 1;
  if v_adm is null then
    raise exception 'FALHOU: cadastre o ADM antes (supabase/bootstrap_adm.sql).';
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', v_adm, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_adm::text, true);

  -- Jogo recorrente de 6 dezenas: sua única sena tem rank 100 (valor fictício só para o teste)
  v_rec := public.salvar_jogo_recorrente(null, 'TESTE', array[1,2,3,4,5,6]::smallint[], array[100]);

  -- ranks que não batem com as dezenas são recusados
  begin
    perform public.salvar_jogo_recorrente(null, 'X', array[1,2,3,4,5,6]::smallint[], array[1,2]);
    raise exception 'FALHOU: aceitou ranks que não batem';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;

  -- Bolão com a sena do recorrente (rank 100) é recusado ao congelar
  insert into public.bolaos (concurso_alvo, nome, n_cotas) values (999998, 'TESTE REC 1', 10) returning id into v_b1;
  begin
    perform public.congelar_bolao(v_b1, v_hash, array[100, 101]);
    raise exception 'FALHOU: congelou com sena de jogo recorrente';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
    if sqlerrm not like '%jogos recorrentes%' then raise exception 'FALHOU: mensagem inesperada: %', sqlerrm; end if;
  end;

  -- Desligado, deixa congelar
  perform public.ligar_jogo_recorrente(v_rec, false);
  perform public.congelar_bolao(v_b1, v_hash, array[100, 101]);

  -- Ligado de novo, outro bolão com a mesma sena é recusado (vale em qualquer concurso)
  perform public.ligar_jogo_recorrente(v_rec, true);
  insert into public.bolaos (concurso_alvo, nome, n_cotas) values (999997, 'TESTE REC 2', 10) returning id into v_b2;
  begin
    perform public.congelar_bolao(v_b2, v_hash, array[100]);
    raise exception 'FALHOU: congelou outro bolão com a mesma sena';
  exception when others then
    if sqlerrm like 'FALHOU%' then raise; end if;
  end;

  perform public.remover_jogo_recorrente(v_rec);
  raise exception 'TUDO OK: jogos recorrentes bloqueiam o congelamento e podem ser ligados, desligados e removidos.';
end;
$$;
