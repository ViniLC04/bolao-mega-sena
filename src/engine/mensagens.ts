// Mensagens do bolão para o WhatsApp (Fase 20). Funções puras.
// O WhatsApp não deixa um site disparar mensagens sozinho: o app monta o texto e abre o WhatsApp (1 clique por pessoa)
// ou o organizador cola o mesmo texto numa lista de transmissão.

/** Telefone brasileiro só com dígitos e DDI 55, ou null se não for um número válido. */
export function normalizarTelefoneBR(texto: string | null | undefined): string | null {
  const d = (texto ?? '').replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) return `55${d}`
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return d
  return null
}

export type IdModelo = 'jogos' | 'acompanhe' | 'lembrete' | 'resultado' | 'livre'

export interface Modelo {
  id: IdModelo
  titulo: string
  /** texto base com campos {nome} {cotas} {valor} {link_bolao} {link_pessoal} {jogos} {concurso} {bolao} */
  texto: string
  /** o modelo usa dados individuais (não serve para lista de transmissão) */
  individual: boolean
  /** só para quem ainda tem cota não paga */
  soNaoPagos: boolean
}

export const MODELOS: Modelo[] = [
  {
    id: 'jogos',
    titulo: 'Jogos gerados',
    individual: false,
    soNaoPagos: false,
    texto:
      '🍀 *{bolao}*\n\nOs jogos do bolão para o concurso {concurso} já estão definidos e congelados:\n\n{jogos}\n\nAcompanhe pelo link: {link_bolao}',
  },
  {
    id: 'acompanhe',
    titulo: 'Acompanhe seu bolão',
    individual: true,
    soNaoPagos: false,
    texto: 'Oi, {nome}! 🍀 Você tem {cotas} cota(s) no *{bolao}* (concurso {concurso}).\n\nSua página, com seus dados e os jogos: {link_pessoal}\nAcompanhe o bolão: {link_bolao}',
  },
  {
    id: 'lembrete',
    titulo: 'Lembrete de pagamento',
    individual: true,
    soNaoPagos: true,
    texto: 'Oi, {nome}! Passando para lembrar do pagamento das suas {cotas} cota(s) no *{bolao}* ({valor}). Para pagar pelo PIX e enviar o comprovante: {link_pessoal}',
  },
  {
    id: 'resultado',
    titulo: 'Resultado do sorteio',
    individual: false,
    soNaoPagos: false,
    texto: '🍀 *{bolao}*\n\nO concurso {concurso} foi sorteado! Veja a conferência dos jogos do bolão: {link_bolao}',
  },
  { id: 'livre', titulo: 'Mensagem escrita por mim', individual: false, soNaoPagos: false, texto: '' },
]

export interface DadosMensagem {
  nome?: string
  cotas?: number
  valor?: string
  linkBolao?: string
  linkPessoal?: string
  jogos?: string
  concurso?: number
  bolao?: string
}

/** Troca os campos {…} pelo valor; campo sem dado some (nunca fica "{campo}" na mensagem). */
export function montarMensagem(texto: string, d: DadosMensagem): string {
  const v: Record<string, string> = {
    nome: (d.nome ?? '').trim().split(/\s+/)[0] ?? '',
    cotas: d.cotas === undefined ? '' : String(d.cotas),
    valor: d.valor ?? '',
    link_bolao: d.linkBolao ?? '',
    link_pessoal: d.linkPessoal ?? '',
    jogos: d.jogos ?? '',
    concurso: d.concurso === undefined ? '' : String(d.concurso),
    bolao: d.bolao ?? '',
  }
  return texto
    .replace(/\{(\w+)\}/g, (_, c: string) => v[c] ?? '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** "Recibo 1 · 9 dezenas" e, em cada linha, um jogo (dezenas em 2 dígitos, crescentes). */
export function textoJogos(recibos: readonly { jogos: readonly { dezenas: readonly number[] }[] }[]): string {
  const dd = (d: number) => String(d).padStart(2, '0')
  const blocos: string[] = []
  recibos.forEach((r, i) => {
    const k = r.jogos[0]?.dezenas.length ?? 0
    const linhas = r.jogos.map((j) => [...j.dezenas].sort((a, b) => a - b).map(dd).join(' '))
    blocos.push(`*Recibo ${i + 1} · ${k} dezenas*\n${linhas.join('\n')}`)
  })
  return blocos.join('\n\n')
}

/** Limite prático do tamanho do endereço para abrir o WhatsApp. */
export const LIMITE_URL_WHATSAPP = 2000

/** wa.me para uma pessoa; null se o número é inválido ou o texto não cabe no endereço (aí só dá para copiar). */
export function linkWhatsappPara(telefone: string | null | undefined, mensagem: string): string | null {
  const n = normalizarTelefoneBR(telefone)
  if (!n) return null
  const url = `https://wa.me/${n}?text=${encodeURIComponent(mensagem)}`
  return url.length > LIMITE_URL_WHATSAPP ? null : url
}
