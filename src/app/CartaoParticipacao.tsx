import { useState } from 'react'
import { useAuth } from './auth'
import { DocumentosDoBolao, PedeLogin } from './DocumentosDoBolao'
import { carregarDetalheDoBolao, type DetalheDoBolao } from '../data/apostador'
import { carregarMeusJogos, type JogoPublico, type MinhaParticipacaoLinha } from '../data/publico'
import { ChancesBolao } from './ChancesBolao'
import { ConferenciaBolao } from './Conferencia'
import { formatarDataHoraSP, formatarPct, formatarReais } from './formato'
import { PagamentoPix } from './PagamentoPix'

const dezenaTexto = (d: number) => String(d).padStart(2, '0')

/** Lista de quem está no bolão e status — só aparece para quem participa (conta logada, pagamento confirmado). */
function QuemEstaNoBolao({ bolaoId }: { bolaoId: string }) {
  const [aberto, setAberto] = useState(false)
  const [d, setD] = useState<DetalheDoBolao | null>(null)
  const [carregado, setCarregado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function alternar() {
    if (!aberto && !carregado) {
      const r = await carregarDetalheDoBolao(bolaoId)
      setD(r.detalhe)
      setErro(r.erro)
      setCarregado(r.erro === null)
    }
    setAberto(!aberto)
  }

  const base = d ? (d.n_cotas ?? d.cotas_vendidas) : 0

  return (
    <div style={{ margin: '8px 0' }}>
      <button type="button" className="secundario" onClick={() => void alternar()}>
        {aberto ? 'Esconder quem está no bolão' : 'Ver quem está no bolão'}
      </button>
      {aberto && (
        <div style={{ marginTop: 8 }}>
          {erro && <p className="erro">{erro}</p>}
          {carregado && !d && (
            <p className="muted pequeno">
              Esta lista aparece para quem participa do bolão, depois que o pagamento é confirmado e com a sua conta aberta (entre pelo menu “Meus bolões”).
            </p>
          )}
          {d && (
            <>
              <p className="pequeno">
                Situação: <strong>{d.status === 'congelado' ? 'jogos congelados' : 'inscrições abertas'}</strong>
                {d.inscricoes_ate && d.status === 'aberto' && <> até {formatarDataHoraSP(d.inscricoes_ate)}</>} · cotas apostadas até agora:{' '}
                <strong>{d.cotas_vendidas}</strong>
                {d.n_cotas !== null && <> de {d.n_cotas}</>} · cotas pagas: <strong>{d.cotas_pagas}</strong>
              </p>
              <ul className="lista-simples">
                {d.participantes.map((p) => (
                  <li key={p.rotulo} style={p.minha ? { fontWeight: 700 } : undefined}>
                    {p.minha ? 'Você' : p.rotulo}: {p.qtd} cota(s) ({formatarPct(base > 0 ? p.qtd / base : 0, 1)}) ·{' '}
                    {p.qtd_paga >= p.qtd ? 'pago ✓' : `${p.qtd_paga} de ${p.qtd} paga(s)`}
                  </li>
                ))}
              </ul>
              <p className="muted pequeno">Por privacidade, os nomes não aparecem: só as cotas de quem já pagou.</p>
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** Cartão de uma participação (link pessoal e Minha área): cotas, pagamento por PIX, jogos e conferência. */
export function Cartao({ l, token, aoMudar }: { l: MinhaParticipacaoLinha; token: string; aoMudar: () => void }) {
  const [aberto, setAberto] = useState(false)
  const [jogos, setJogos] = useState<JogoPublico[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [verDocs, setVerDocs] = useState(false)
  const { sessao, adm } = useAuth()
  const apostador = !!sessao && !adm
  const congelado = l.status === 'congelado'

  async function alternar() {
    if (!apostador) return
    if (!aberto && jogos === null) {
      const r = await carregarMeusJogos(token, l.bolao_id)
      setJogos(r.jogos)
      setErro(r.erro)
    }
    setAberto(!aberto)
  }

  const recibos = jogos ? [...new Set(jogos.map((j) => j.recibo_ordem))].sort((x, y) => x - y) : []

  return (
    <section className="card" style={{ marginTop: 12 }}>
      <h2 style={{ color: 'inherit', fontSize: '1.15rem' }}>{l.bolao_nome}</h2>
      <p className="muted pequeno">
        Concurso {l.concurso_alvo} ·{' '}
        {congelado && l.congelado_em
          ? `jogos congelados em ${formatarDataHoraSP(l.congelado_em)}`
          : l.status === 'aberto'
            ? `inscrições abertas${l.inscricoes_ate ? ` até ${formatarDataHoraSP(l.inscricoes_ate)}` : ''}; os jogos saem depois que fecharem`
            : 'os jogos ainda estão sendo preparados'}
      </p>
      <ul className="lista-simples">
        <li>
          Suas cotas: <strong>{l.qtd}</strong>{l.n_cotas !== null && <> de {l.n_cotas} ({formatarPct(l.n_cotas > 0 ? l.qtd / l.n_cotas : 0, 1)} do bolão)</>}
          {l.cota_cent !== null && <> (valor por cota: {formatarReais(l.cota_cent)})</>}
        </li>
        <li>
          Valor a pagar: <strong>{formatarReais(l.valor_devido_cent)}</strong> ·{' '}
          <strong className={l.pago ? 'ok' : undefined}>{l.pago ? 'pago ✓' : l.qtd_paga > 0 ? `${l.qtd_paga} de ${l.qtd} cotas pagas` : 'ainda não pago'}</strong>
        </li>
        <li>
          Via do recibo: <strong>{l.via_entregue ? 'entregue ✓' : 'ainda não entregue'}</strong>
        </li>
      </ul>
      {l.status === 'aberto' && (
        <p className="aviso pequeno">
          As suas cotas estão registradas. Os <strong>jogos (as dezenas)</strong> só aparecem aqui depois que o organizador fechar as inscrições{l.inscricoes_ate ? ` (previsto para ${formatarDataHoraSP(l.inscricoes_ate)})` : ''} e congelar o bolão.
        </p>
      )}
      {l.status === 'aberto' && <PagamentoPix l={l} token={token} aoMudar={aoMudar} />}
      <QuemEstaNoBolao bolaoId={l.bolao_id} />
      {congelado && l.hash && (
        <p className="muted pequeno" style={{ wordBreak: 'break-all' }}>
          Impressão digital (SHA-256) dos jogos: <code>{l.hash}</code>
        </p>
      )}
      {congelado && !apostador && <PedeLogin voltar={`/p/${token}`} />}
      {congelado && apostador && (
        <button type="button" className="secundario" onClick={() => void alternar()}>
          {aberto ? 'Esconder os jogos' : 'Ver os jogos, as chances e a conferência'}
        </button>
      )}
      {apostador && (
        <div style={{ margin: '8px 0' }}>
          <button type="button" className="secundario" onClick={() => setVerDocs(!verDocs)}>
            {verDocs ? 'Esconder recibo e comprovantes' : 'Ver o recibo da Caixa e meus comprovantes'}
          </button>
          {verDocs && <DocumentosDoBolao bolaoId={l.bolao_id} congelado={congelado} />}
        </div>
      )}
      {aberto && apostador && (
        <div style={{ marginTop: 10 }}>
          {erro && <p className="erro">{erro}</p>}
          {jogos && jogos.length === 0 && !erro && (
            <p className="muted pequeno">Não encontrei os jogos para a sua conta. Abra o seu link pessoal estando logado, para ligá-lo à conta, e tente de novo.</p>
          )}
          {jogos && jogos.length > 0 && (
            <>
              {recibos.map((ro, i) => {
                const doRecibo = jogos.filter((j) => j.recibo_ordem === ro)
                return (
                  <div key={ro} style={{ marginBottom: 10 }}>
                    <strong>
                      Recibo {i + 1}: {doRecibo.length} jogo(s) de {doRecibo[0]?.k} dezenas
                    </strong>
                    <ul className="lista-simples">
                      {doRecibo.map((j) => (
                        <li key={j.jogo_ordem} style={{ fontVariantNumeric: 'tabular-nums', padding: '3px 0' }}>
                          {[...j.dezenas].sort((x, y) => x - y).map(dezenaTexto).join(' ')}
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })}
              <ChancesBolao jogos={jogos.map((j) => ({ recibo: j.recibo_ordem, dezenas: j.dezenas }))} />
              <ConferenciaBolao jogos={jogos.map((j) => ({ recibo: j.recibo_ordem, dezenas: j.dezenas }))} nCotas={l.n_cotas ?? l.qtd} concursoAlvo={l.concurso_alvo} minhaQtd={l.qtd} />
            </>
          )}
        </div>
      )}
    </section>
  )
}
