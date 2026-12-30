import { useCallback, useEffect, useMemo, useState } from 'react'
import { carregarLinkDoBolao, enderecoDoLinkDoBolao, type BolaoLinha, type ReciboDet } from '../data/boloes'
import { carregarEnvios, limparEnvios, registrarEnvio, type EnviosPorPessoa } from '../data/mensagens'
import { enderecoDoLink, ligarLink, listarCotas, listarParticipantes, type CotaLinha, type Participante } from '../data/participantes'
import { linkWhatsappPara, MODELOS, montarMensagem, normalizarTelefoneBR, textoJogos, type IdModelo } from '../engine/mensagens'
import { formatarDataHoraSP, formatarReais } from './formato'

interface Pessoa {
  id: string
  nome: string
  contato: string | null
  telefone: string | null
  cotas: number
  pagas: number
  devidoCent: number
}

const CAMPOS_INDIVIDUAIS = /\{(nome|cotas|valor|link_pessoal)\}/

/** Mensagens para os participantes: texto pronto para lista de transmissão ou 1 clique por pessoa no WhatsApp. */
export function MensagensBolao({ bolao, recibos }: { bolao: BolaoLinha; recibos: ReciboDet[] }) {
  const [cotas, setCotas] = useState<CotaLinha[]>([])
  const [pessoasBase, setPessoasBase] = useState<Participante[]>([])
  const [tokenBolao, setTokenBolao] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [modeloId, setModeloId] = useState<IdModelo>('jogos')
  const [texto, setTexto] = useState(MODELOS[0].texto)
  const [desmarcados, setDesmarcados] = useState<string[]>([])
  const [envios, setEnvios] = useState<EnviosPorPessoa>({})

  const recarregar = useCallback(async () => {
    const [c, p, l] = await Promise.all([listarCotas(bolao.id), listarParticipantes(), carregarLinkDoBolao(bolao.id)])
    setCotas(c.lista)
    setPessoasBase(p.lista)
    setTokenBolao(l.link?.ativo ? l.link.token : null)
    setErro(c.erro ?? p.erro ?? l.erro)
  }, [bolao.id])

  useEffect(() => {
    let vivo = true
    void Promise.all([listarCotas(bolao.id), listarParticipantes(), carregarLinkDoBolao(bolao.id)]).then(([c, p, l]) => {
      if (!vivo) return
      setCotas(c.lista)
      setPessoasBase(p.lista)
      setTokenBolao(l.link?.ativo ? l.link.token : null)
      setErro(c.erro ?? p.erro ?? l.erro)
    })
    return () => {
      vivo = false
    }
  }, [bolao.id])

  const modelo = MODELOS.find((m) => m.id === modeloId)!
  const enviados = Object.keys(envios)

  useEffect(() => {
    let vivo = true
    void carregarEnvios(bolao.id, modeloId).then((r) => {
      if (!vivo) return
      setEnvios(r.envios)
      if (r.erro) setErro(r.erro)
    })
    return () => {
      vivo = false
    }
  }, [bolao.id, modeloId])

  const pessoas = useMemo<Pessoa[]>(() => {
    const por = new Map<string, Pessoa>()
    for (const c of cotas) {
      const atual = por.get(c.participante_id)
      if (atual) {
        atual.cotas += c.qtd
        atual.pagas += c.qtd_paga
        atual.devidoCent += c.valor_devido_cent
        continue
      }
      const contato = c.participantes?.contato ?? null
      por.set(c.participante_id, {
        id: c.participante_id,
        nome: c.participantes?.nome ?? '—',
        contato,
        telefone: normalizarTelefoneBR(contato),
        cotas: c.qtd,
        pagas: c.qtd_paga,
        devidoCent: c.valor_devido_cent,
      })
    }
    return [...por.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  }, [cotas])

  const baseParticipante = (id: string) => pessoasBase.find((x) => x.id === id)
  const linkPessoalDe = (id: string) => {
    const b = baseParticipante(id)
    return b?.link_ativo && b.link_token ? enderecoDoLink(b.link_token) : ''
  }
  const linkBolao = tokenBolao ? enderecoDoLinkDoBolao(tokenBolao) : ''
  const jogos = useMemo(() => textoJogos(recibos), [recibos])

  const dadosGerais = { linkBolao, jogos, concurso: bolao.concurso_alvo, bolao: bolao.nome }
  const mensagemPara = (p: Pessoa) => {
    const naoPagas = Math.max(0, p.cotas - p.pagas)
    const valorNaoPago = p.cotas > 0 ? Math.round((p.devidoCent * naoPagas) / p.cotas) : 0
    return montarMensagem(texto, { ...dadosGerais, nome: p.nome, cotas: modelo.soNaoPagos ? naoPagas : p.cotas, valor: formatarReais(valorNaoPago), linkPessoal: linkPessoalDe(p.id) })
  }

  const elegiveis = pessoas.filter((p) => p.telefone && (!modelo.soNaoPagos || p.pagas < p.cotas))
  const semZap = pessoas.filter((p) => !p.telefone)
  const marcados = elegiveis.filter((p) => !desmarcados.includes(p.id))
  const individualNoTexto = CAMPOS_INDIVIDUAIS.test(texto)
  const semJogos = /\{jogos\}/.test(texto) && recibos.length === 0
  const semLink = /\{link_bolao\}/.test(texto) && !linkBolao

  function escolher(id: IdModelo) {
    const m = MODELOS.find((x) => x.id === id)!
    setModeloId(id)
    setTexto(m.texto)
    setAviso(null)
  }

  async function copiar(conteudo: string, ok: string) {
    try {
      await navigator.clipboard.writeText(conteudo)
      setAviso(ok)
    } catch {
      setAviso('Não consegui copiar sozinho. Selecione o texto e copie à mão.')
    }
  }

  function marcarEnviado(id: string) {
    setEnvios((e) => ({ ...e, [id]: new Date().toISOString() }))
    void registrarEnvio(bolao.id, modeloId, id).then((e) => {
      if (e) setErro(e)
    })
  }

  function enviar(p: Pessoa) {
    const msg = mensagemPara(p)
    const url = linkWhatsappPara(p.telefone, msg)
    if (!url) {
      setAviso('A mensagem é grande demais para abrir direto no WhatsApp. Use "Copiar mensagem" e cole na conversa.')
      return
    }
    window.open(url, '_blank', 'noopener')
    marcarEnviado(p.id)
  }

  function proxima() {
    const p = marcados.find((x) => !enviados.includes(x.id))
    if (!p) return setAviso('Todos os marcados já receberam.')
    enviar(p)
  }

  async function gerarLink(id: string) {
    const b = baseParticipante(id)
    if (!b) return
    const r = await ligarLink(b)
    if (r.erro) return setErro(r.erro)
    await recarregar()
  }

  async function limparEnviados() {
    if (!window.confirm('Apagar o registro de envios deste modelo?')) return
    const e = await limparEnvios(bolao.id, modeloId)
    if (e) return setErro(e)
    setEnvios({})
  }

  if (pessoas.length === 0) return null

  const textoTransmissao = montarMensagem(texto, dadosGerais)

  return (
    <section className="card" style={{ marginTop: 12 }}>
      <h2>Mensagens para os participantes</h2>
      <p className="muted pequeno">
        O WhatsApp não permite envio automático por site: é 1 clique por pessoa (a mensagem já vai pronta) ou uma única mensagem para uma lista de transmissão.
      </p>
      {bolao.status !== 'congelado' && <p className="aviso pequeno">Os jogos só ficam definidos depois que você congela o bolão; o modelo “Jogos gerados” precisa disso.</p>}
      {erro && <p className="erro">{erro}</p>}
      {aviso && <p className="ok">{aviso}</p>}

      <label className="campo">
        <span>Modelo</span>
        <select value={modeloId} onChange={(e) => escolher(e.target.value as IdModelo)}>
          {MODELOS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.titulo}
            </option>
          ))}
        </select>
      </label>
      <label className="campo">
        <span>Texto (pode editar; campos: {'{nome} {cotas} {valor} {link_bolao} {link_pessoal} {jogos} {concurso} {bolao}'})</span>
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={8} />
      </label>
      {semJogos && <p className="erro pequeno">Este bolão ainda não tem jogos; o campo {'{jogos}'} ficará vazio.</p>}
      {semLink && <p className="erro pequeno">O link do bolão está desligado; ligue-o em “Link do bolão” para o campo {'{link_bolao}'} funcionar.</p>}

      <h3>Lista de transmissão (mesma mensagem para todos)</h3>
      <p className="muted pequeno">
        Crie uma vez a lista no WhatsApp (Conversas → ⋮ → Nova transmissão), adicione os contatos com <strong>Copiar números</strong> como guia e cole a mensagem. Só chega a quem tem o seu número salvo; o limite é de 256 contatos por lista.
      </p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="primario" disabled={individualNoTexto} onClick={() => void copiar(textoTransmissao, 'Mensagem copiada. Cole na lista de transmissão ou no grupo.')}>
          Copiar mensagem
        </button>
        <button
          type="button"
          className="secundario"
          onClick={() => void copiar(pessoas.map((p) => `${p.nome} — ${p.contato ?? 'sem contato'}`).join('\n'), 'Nomes e números copiados.')}
        >
          Copiar números
        </button>
      </div>
      {individualNoTexto && <p className="muted pequeno">Este texto usa dados de cada pessoa ({'{nome}'}, {'{cotas}'}, {'{valor}'}, {'{link_pessoal}'}); para transmissão use um modelo sem eles, ou envie 1 clique por pessoa abaixo.</p>}

      <h3>Envio 1 clique por pessoa</h3>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <button type="button" className="primario" disabled={marcados.length === 0} onClick={proxima}>
          Próxima pessoa
        </button>
        <button type="button" className="secundario" onClick={() => void limparEnviados()}>
          Limpar registro de envios
        </button>
      </div>
      <p className="muted pequeno">
        {marcados.length} marcada(s), {marcados.filter((p) => enviados.includes(p.id)).length} já enviada(s). O registro de envios fica salvo no sistema e vale em qualquer aparelho.
      </p>
      <div className="tabela-rolavel">
        <table>
          <thead>
            <tr>
              <th />
              <th>Pessoa</th>
              <th>Cotas</th>
              <th>Pagamento</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {elegiveis.map((p) => (
              <tr key={p.id}>
                <td>
                  <input
                    type="checkbox"
                    checked={!desmarcados.includes(p.id)}
                    onChange={(e) => setDesmarcados(e.target.checked ? desmarcados.filter((x) => x !== p.id) : [...desmarcados, p.id])}
                    style={{ width: 20, minHeight: 20 }}
                    aria-label={`Enviar para ${p.nome}`}
                  />
                </td>
                <td>{p.nome}</td>
                <td>{p.cotas}</td>
                <td>{p.pagas >= p.cotas ? 'pago ✓' : `${p.pagas} de ${p.cotas}`}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {/\{link_pessoal\}/.test(texto) && !linkPessoalDe(p.id) && (
                    <>
                      <button type="button" className="secundario pequeno" onClick={() => void gerarLink(p.id)}>
                        Gerar link
                      </button>{' '}
                    </>
                  )}
                  <button type="button" className="secundario pequeno" onClick={() => enviar(p)}>
                    {enviados.includes(p.id) ? 'Enviar de novo' : 'Enviar'}
                  </button>
                  {envios[p.id] && <span className="ok pequeno"> enviado ✓ {formatarDataHoraSP(envios[p.id])}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {elegiveis.length === 0 && <p className="muted pequeno">{modelo.soNaoPagos ? 'Ninguém com cota não paga e WhatsApp válido.' : 'Ninguém com WhatsApp válido neste bolão.'}</p>}
      {semZap.length > 0 && (
        <p className="muted pequeno">
          Sem WhatsApp válido ({semZap.length}): {semZap.map((p) => p.nome).join(', ')}. Corrija o contato em Participantes.
        </p>
      )}
    </section>
  )
}
