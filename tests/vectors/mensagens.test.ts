// Mensagens do bolão por WhatsApp (Fase 20).
import { describe, expect, it } from 'vitest'
import { linkWhatsappPara, MODELOS, montarMensagem, normalizarTelefoneBR, textoJogos } from '../../src/engine/mensagens'

describe('telefone brasileiro', () => {
  it('aceita 10/11 dígitos (com máscara) e 12/13 com 55', () => {
    expect(normalizarTelefoneBR('(11) 91234-5678')).toBe('5511912345678')
    expect(normalizarTelefoneBR('1131234567')).toBe('551131234567')
    expect(normalizarTelefoneBR('+55 11 91234-5678')).toBe('5511912345678')
    expect(normalizarTelefoneBR('551131234567')).toBe('551131234567')
  })
  it('recusa e-mail, curto, longo e vazio', () => {
    expect(normalizarTelefoneBR('fulano@x.com')).toBeNull()
    expect(normalizarTelefoneBR('12345')).toBeNull()
    expect(normalizarTelefoneBR('123456789012345')).toBeNull()
    expect(normalizarTelefoneBR('')).toBeNull()
    expect(normalizarTelefoneBR(null)).toBeNull()
    expect(normalizarTelefoneBR('441234567890')).toBeNull()
  })
})

describe('montar mensagem', () => {
  it('troca os campos e usa só o primeiro nome', () => {
    const m = montarMensagem('Oi, {nome}! {cotas} cota(s) no {bolao} ({concurso}). {link_pessoal}', {
      nome: 'Patricia Souza', cotas: 2, bolao: 'Lassalvia', concurso: 3100, linkPessoal: 'https://x/#/p/abc',
    })
    expect(m).toBe('Oi, Patricia! 2 cota(s) no Lassalvia (3100). https://x/#/p/abc')
  })
  it('campo sem dado some e não deixa chaves nem linhas em branco demais', () => {
    const m = montarMensagem('Oi {nome}\n\n{jogos}\n\n\n\nfim {link_pessoal}', { nome: 'Ana' })
    expect(m).not.toContain('{')
    expect(m).toBe('Oi Ana\n\nfim')
  })
  it('modelos: cada campo usado existe e a transmissão não usa dados individuais', () => {
    for (const mo of MODELOS) {
      const campos = [...mo.texto.matchAll(/\{(\w+)\}/g)].map((x) => x[1])
      for (const c of campos) expect(['nome', 'cotas', 'valor', 'link_bolao', 'link_pessoal', 'jogos', 'concurso', 'bolao']).toContain(c)
      if (!mo.individual) expect(campos.filter((c) => ['nome', 'cotas', 'valor', 'link_pessoal'].includes(c))).toEqual([])
    }
  })
})

describe('texto dos jogos', () => {
  it('lista por recibo, dezenas em 2 dígitos e crescentes', () => {
    const t = textoJogos([{ jogos: [{ dezenas: [9, 1, 33, 4, 5, 60] }, { dezenas: [10, 11, 12, 13, 14, 15] }] }, { jogos: [{ dezenas: [1, 2, 3, 4, 5, 6, 7] }] }])
    expect(t).toBe('*Recibo 1 · 6 dezenas*\n01 04 05 09 33 60\n10 11 12 13 14 15\n\n*Recibo 2 · 7 dezenas*\n01 02 03 04 05 06 07')
  })
})

describe('link do WhatsApp', () => {
  it('codifica a mensagem e usa o número com 55', () => {
    const l = linkWhatsappPara('(11) 91234-5678', 'olá\n*bolão*')!
    expect(l.startsWith('https://wa.me/5511912345678?text=')).toBe(true)
    expect(decodeURIComponent(l.split('text=')[1])).toBe('olá\n*bolão*')
  })
  it('número inválido ou texto grande demais: null (só copiar)', () => {
    expect(linkWhatsappPara('abc', 'oi')).toBeNull()
    expect(linkWhatsappPara('11912345678', 'x'.repeat(3000))).toBeNull()
  })
})
