// Jogos recorrentes do organizador (os que ele joga todo concurso): nenhuma sena deles pode sair em bolão.
// Funções puras: validação e cálculo das senas (combo_rank) que o servidor guarda.
import { combinacoes } from './combinatoria'
import { paraCadaRank } from './probabilidades'

export const MIN_DEZENAS_RECORRENTE = 6
export const MAX_DEZENAS_RECORRENTE = 20

export interface ResultadoValidacao {
  ok: boolean
  /** dezenas em ordem crescente (só quando ok) */
  dezenas: number[]
  erro: string | null
}

/** Aceita "01 05 12 ..." (separado por espaço, vírgula ou ponto e vírgula). */
export function lerDezenas(texto: string): number[] {
  return texto
    .split(/[\s,;.-]+/)
    .map((t) => t.trim())
    .filter((t) => t !== '')
    .map(Number)
}

export function validarJogoRecorrente(dezenasBrutas: readonly number[]): ResultadoValidacao {
  const falha = (erro: string): ResultadoValidacao => ({ ok: false, dezenas: [], erro })
  if (dezenasBrutas.some((n) => !Number.isInteger(n) || n < 1 || n > 60)) return falha('Use só números inteiros de 1 a 60.')
  const dezenas = [...dezenasBrutas].sort((a, b) => a - b)
  if (new Set(dezenas).size !== dezenas.length) return falha('Há dezenas repetidas no jogo.')
  if (dezenas.length < MIN_DEZENAS_RECORRENTE || dezenas.length > MAX_DEZENAS_RECORRENTE) {
    return falha(`O jogo precisa ter de ${MIN_DEZENAS_RECORRENTE} a ${MAX_DEZENAS_RECORRENTE} dezenas.`)
  }
  return { ok: true, dezenas, erro: null }
}

/** Quantas senas (combinações de 6) o jogo cobre. */
export const senasDoJogo = (k: number): number => combinacoes(k, 6)

/** combo_rank de todas as senas do jogo (é o que o servidor guarda para recusar repetição). */
export function ranksDoJogo(dezenas: readonly number[]): number[] {
  const ranks: number[] = []
  paraCadaRank(dezenas, (r) => void ranks.push(r))
  return ranks
}
