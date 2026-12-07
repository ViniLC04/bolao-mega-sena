-- Fase 16: novas inscrições pelo link do bolão exigem conta (login).
-- Quem já se inscreveu NÃO é afetado: aumentar cotas, PIX, comprovante e o link pessoal continuam abertos
-- (usam o link pessoal secreto, sem login). Nada é apagado nem alterado nos dados.
-- Cole no SQL Editor do Supabase e clique em Run. Pode rodar mais de uma vez.

revoke execute on function public.inscrever_no_bolao(text, text, text, int) from public, anon;
grant execute on function public.inscrever_no_bolao(text, text, text, int) to authenticated, service_role;
