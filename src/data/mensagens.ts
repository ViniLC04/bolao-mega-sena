// Registro das mensagens já enviadas (por bolão, modelo e pessoa). Só o ADM lê e escreve (RLS).
import { supabase } from './supabase'

export type EnviosPorPessoa = Record<string, string> // participante_id → data/hora (ISO) do envio

export async function carregarEnvios(bolaoId: string, modelo: string): Promise<{ envios: EnviosPorPessoa; erro: string | null }> {
  const { data, error } = await supabase.from('mensagens_enviadas').select('participante_id, enviado_em').eq('bolao_id', bolaoId).eq('modelo', modelo)
  if (error) return { envios: {}, erro: 'Não consegui ler o registro de envios. Rode o SQL 017 no Supabase.' }
  const envios: EnviosPorPessoa = {}
  for (const l of (data ?? []) as { participante_id: string; enviado_em: string }[]) envios[l.participante_id] = l.enviado_em
  return { envios, erro: null }
}

export async function registrarEnvio(bolaoId: string, modelo: string, participanteId: string): Promise<string | null> {
  const { error } = await supabase
    .from('mensagens_enviadas')
    .upsert({ bolao_id: bolaoId, modelo, participante_id: participanteId, enviado_em: new Date().toISOString() })
  return error ? 'Não consegui registrar o envio.' : null
}

export async function limparEnvios(bolaoId: string, modelo: string): Promise<string | null> {
  const { error } = await supabase.from('mensagens_enviadas').delete().eq('bolao_id', bolaoId).eq('modelo', modelo)
  return error ? 'Não consegui limpar o registro.' : null
}
