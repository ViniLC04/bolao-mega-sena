// Jogos recorrentes do organizador: só o ADM lê e escreve (RLS + funções do banco).
import { ranksDoJogo, validarJogoRecorrente } from '../engine/recorrentes'
import { supabase } from './supabase'

export interface JogoRecorrente {
  id: string
  apelido: string
  dezenas: number[]
  ativo: boolean
}

export async function carregarRecorrentes(): Promise<{ jogos: JogoRecorrente[]; erro: string | null }> {
  const { data, error } = await supabase.from('jogos_recorrentes').select('id, apelido, dezenas, ativo').order('criado_em')
  if (error) return { jogos: [], erro: 'Não consegui ler seus jogos recorrentes.' }
  return { jogos: ((data ?? []) as JogoRecorrente[]).map((j) => ({ ...j, dezenas: [...j.dezenas].sort((a, b) => a - b) })), erro: null }
}

/** Dezenas dos jogos recorrentes LIGADOS (para o gerador evitar as senas deles). */
export const dezenasAtivas = (jogos: readonly JogoRecorrente[]): number[][] => jogos.filter((j) => j.ativo).map((j) => [...j.dezenas])

export async function salvarRecorrente(id: string | null, apelido: string, dezenasBrutas: number[]): Promise<{ erro: string | null }> {
  const v = validarJogoRecorrente(dezenasBrutas)
  if (!v.ok) return { erro: v.erro }
  const { error } = await supabase.rpc('salvar_jogo_recorrente', { p_id: id, p_apelido: apelido.trim().slice(0, 60), p_dezenas: v.dezenas, p_ranks: ranksDoJogo(v.dezenas) })
  if (error) return { erro: 'Não consegui salvar agora. Tente de novo.' }
  return { erro: null }
}

export async function ligarRecorrente(id: string, ativo: boolean): Promise<{ erro: string | null }> {
  const { error } = await supabase.rpc('ligar_jogo_recorrente', { p_id: id, p_ativo: ativo })
  return { erro: error ? 'Não consegui mudar agora.' : null }
}

export async function removerRecorrente(id: string): Promise<{ erro: string | null }> {
  const { error } = await supabase.rpc('remover_jogo_recorrente', { p_id: id })
  return { erro: error ? 'Não consegui remover agora.' : null }
}
