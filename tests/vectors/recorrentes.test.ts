// Jogos recorrentes do organizador (Fase 19): nenhuma sena deles, nem de bolões anteriores, sai no bolão.
import { describe, expect, it } from 'vitest'
import { gerarJogos } from '../../src/engine/gerador'
import { combinacoesDistintas, paraCadaRank } from '../../src/engine/probabilidades'
import { lerDezenas, ranksDoJogo, senasDoJogo, validarJogoRecorrente } from '../../src/engine/recorrentes'

const REC_6 = [5, 12, 23, 34, 45, 56]
const REC_8 = [1, 2, 3, 4, 5, 6, 7, 8]

function ranksDe(jogos: readonly (readonly number[])[]): Set<number> {
  const s = new Set<number>()
  for (const j of jogos) paraCadaRank(j, (r) => void s.add(r))
  return s
}

describe('validação do jogo recorrente', () => {
  it('lê dezenas separadas por espaço, vírgula ou ponto e vírgula', () => {
    expect(lerDezenas('05 12, 23;34  45 56')).toEqual([5, 12, 23, 34, 45, 56])
    expect(lerDezenas('')).toEqual([])
  })
  it('aceita de 6 a 20 dezenas e ordena', () => {
    const v = validarJogoRecorrente([56, 5, 12, 23, 34, 45])
    expect(v.ok).toBe(true)
    expect(v.dezenas).toEqual(REC_6)
    expect(validarJogoRecorrente(Array.from({ length: 20 }, (_, i) => i + 1)).ok).toBe(true)
  })
  it('recusa poucas, muitas, repetidas e fora de 1 a 60', () => {
    expect(validarJogoRecorrente([1, 2, 3, 4, 5]).ok).toBe(false)
    expect(validarJogoRecorrente(Array.from({ length: 21 }, (_, i) => i + 1)).ok).toBe(false)
    expect(validarJogoRecorrente([1, 1, 2, 3, 4, 5]).ok).toBe(false)
    expect(validarJogoRecorrente([0, 1, 2, 3, 4, 5]).ok).toBe(false)
    expect(validarJogoRecorrente([1, 2, 3, 4, 5, 61]).ok).toBe(false)
    expect(validarJogoRecorrente([1, 2, 3, 4, 5, 6.5]).ok).toBe(false)
  })
  it('conta as senas e calcula todos os ranks distintos', () => {
    expect(senasDoJogo(6)).toBe(1)
    expect(senasDoJogo(8)).toBe(28)
    const r = ranksDoJogo(REC_8)
    expect(r.length).toBe(28)
    expect(new Set(r).size).toBe(28)
  })
})

describe('gerador com jogos recorrentes', () => {
  const recibos = [{ k: 6, g: 30 }, { k: 7, g: 5 }]

  it('nenhuma sena dos recorrentes (de 6 e de 8 dezenas) aparece nos jogos gerados', () => {
    // jogos que forçariam o cruzamento: dezenas obrigatórias do recorrente de 8
    const r = gerarJogos(recibos, { obrigatorios: { dezenas: [1, 2, 3, 4], minJogos: 10 } }, { jogosRecorrentes: [REC_6, REC_8] }, { semente: 7 })
    expect(r.ok).toBe(true)
    const proibidas = ranksDe([REC_6, REC_8])
    const usadas = ranksDe(r.jogos.map((j) => j.dezenas))
    for (const x of usadas) expect(proibidas.has(x)).toBe(false)
    expect(r.relatorio?.repetidasComRecorrentes).toBe(0)
  })

  it('o relatório conta as senas repetidas com a lista quando um jogo fixo as repete', () => {
    const r = gerarJogos([{ k: 6, g: 1 }], {}, { jogosRecorrentes: [REC_6] }, { semente: 1, fixos: [{ recibo: 0, dezenas: REC_6, travado: true }] })
    expect(r.ok).toBe(true)
    expect(r.relatorio?.repetidasComRecorrentes).toBe(1)
  })

  it('sem premissas e com maxIguais 5 no concurso, também evita (vale com e sem o mapa de combinações)', () => {
    const r = gerarJogos(recibos, { maxIguais: { nMax: 5, escopo: 'concurso' } }, { jogosRecorrentes: [REC_8] }, { semente: 3 })
    expect(r.ok).toBe(true)
    expect(r.relatorio?.repetidasComRecorrentes).toBe(0)
  })

  it('bolão 2 não repete a lista nem o bolão 1', () => {
    const b1 = gerarJogos(recibos, {}, { jogosRecorrentes: [REC_6] }, { semente: 11 })
    expect(b1.ok).toBe(true)
    const jogosB1 = b1.jogos.map((j) => j.dezenas)
    const b2 = gerarJogos(recibos, {}, { jogosOutrosBoloes: jogosB1, jogosRecorrentes: [REC_6] }, { semente: 12 })
    expect(b2.ok).toBe(true)
    const jogosB2 = b2.jogos.map((j) => j.dezenas)
    const todos = [...jogosB1, ...jogosB2, REC_6]
    const esperado = todos.reduce((s, j) => s + senasDoJogo(j.length), 0)
    expect(combinacoesDistintas(todos)).toBe(esperado) // nenhuma sena aparece duas vezes em todo o conjunto
    expect(b2.relatorio?.repetidasComOutrosBoloes).toBe(0)
    expect(b2.relatorio?.repetidasComRecorrentes).toBe(0)
  })

  it('sem recorrentes o comportamento anterior continua igual', () => {
    const a = gerarJogos(recibos, {}, {}, { semente: 5 })
    const b = gerarJogos(recibos, {}, { jogosRecorrentes: [] }, { semente: 5 })
    expect(b.jogos).toEqual(a.jogos)
    expect(a.relatorio?.repetidasComRecorrentes).toBe(0)
  })
})
