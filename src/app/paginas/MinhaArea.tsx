import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { carregarBoloesListados, carregarMinhasParticipacoes, perfilDaConta, salvarPerfil, vincularLinksDoAparelho, type BolaoListado, type ParticipacaoDaConta } from '../../data/apostador'
import { useAuth } from '../auth'
import { Cartao } from '../CartaoParticipacao'
import { formatarDataHoraSP, formatarReais } from '../formato'

function MeusDados({ user }: { user: { user_metadata?: Record<string, unknown> } }) {
  const perfil = perfilDaConta(user)
  const [editando, setEditando] = useState(false)
  const [nome, setNome] = useState('')
  const [zap, setZap] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setOcupado(true)
    setErro(null)
    const r = await salvarPerfil(nome, zap)
    setOcupado(false)
    if (r) return setErro(r)
    setEditando(false)
    setMsg('Dados salvos.')
  }

  return (
    <section className="card" style={{ marginBottom: 12 }}>
      <h2>Meus dados</h2>
      {msg && <p className="ok">{msg}</p>}
      {!editando ? (
        <p>
          {perfil ? (
            <>
              {perfil.nome} · {perfil.whatsapp}
            </>
          ) : (
            <span className="muted">Ainda não há nome e WhatsApp na conta. Preencha uma vez e você não precisa digitar nas próximas inscrições.</span>
          )}{' '}
          <button
            type="button"
            className="secundario pequeno"
            onClick={() => {
              setNome(perfil?.nome ?? '')
              setZap(perfil?.whatsapp ?? '')
              setMsg(null)
              setEditando(true)
            }}
          >
            {perfil ? 'Editar dados' : 'Preencher'}
          </button>
        </p>
      ) : (
        <form onSubmit={(e) => void salvar(e)}>
          <div className="campos">
            <label className="campo">
              <span>Nome completo</span>
              <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" maxLength={80} required />
            </label>
            <label className="campo">
              <span>WhatsApp (com DDD)</span>
              <input value={zap} onChange={(e) => setZap(e.target.value)} inputMode="tel" autoComplete="tel" maxLength={20} required />
            </label>
          </div>
          {erro && <p className="erro">{erro}</p>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="primario" disabled={ocupado}>
              Salvar
            </button>
            <button type="button" className="secundario" onClick={() => setEditando(false)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

function BoloesParaParticipar({ listados }: { listados: BolaoListado[] }) {
  return (
    <section id="disponiveis" className="card" style={{ marginTop: 16, borderColor: 'var(--acento)', borderWidth: 2 }}>
      <h2>Bolões disponíveis para apostar</h2>
      {listados.length === 0 ? (
        <p className="muted">
          O organizador ainda não liberou nenhum bolão novo para você. Se recebeu um link de bolão, abra-o com a conta aberta. Volte aqui depois: os bolões liberados aparecem nesta lista.
        </p>
      ) : (
        <p className="muted pequeno">Bolões que o organizador abriu para quem tem conta. Escolha um e clique em “Ver e participar”.</p>
      )}
      {listados.map((b) => (
        <div key={b.bolao_id} style={{ padding: '8px 0', borderTop: '1px solid var(--borda)' }}>
          <strong>{b.nome}</strong>
          {b.descricao && <div className="pequeno" style={{ whiteSpace: 'pre-line' }}>{b.descricao}</div>}
          <div className="muted pequeno">
            Concurso {b.concurso_alvo} · cota {formatarReais(b.cota_cent)} · {b.cotas_vendidas} de {b.n_cotas} cotas
            {b.inscricoes_ate ? ` · inscrições até ${formatarDataHoraSP(b.inscricoes_ate)}` : ''}
            {!b.inscricao_aberta ? ' · inscrições encerradas' : ''}
          </div>
          <Link
            to={`/b/${b.token}`}
            style={{ display: 'inline-block', marginTop: 6, padding: '8px 16px', borderRadius: 999, background: 'var(--acento)', color: 'var(--acento-texto)', fontWeight: 700, textDecoration: 'none' }}
          >{b.inscricao_aberta ? 'Ver e participar' : 'Ver o bolão'}</Link>
        </div>
      ))}
    </section>
  )
}

/** Área do apostador: todas as participações ligadas à conta (cotas, pagamento, PIX, jogos). */
export function MinhaArea() {
  const { carregando, sessao, adm, sair } = useAuth()
  const [linhas, setLinhas] = useState<ParticipacaoDaConta[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [listados, setListados] = useState<BolaoListado[]>([])
  const [versao, setVersao] = useState(0)
  const logado = !carregando && !!sessao && !adm

  useEffect(() => {
    if (!logado) return
    let vivo = true
    // primeiro liga as inscrições feitas neste aparelho antes de existir a conta; depois carrega tudo
    void vincularLinksDoAparelho().then(() => Promise.all([carregarMinhasParticipacoes(), carregarBoloesListados()])).then(([r, l]) => {
      if (!vivo) return
      setLinhas(r.linhas)
      setErro(r.erro ?? l.erro)
      setListados(l.boloes)
    })
    return () => {
      vivo = false
    }
  }, [logado, versao])

  if (carregando) return <p className="carregando">Carregando…</p>
  if (!sessao || adm) return <Navigate to="/apostador" replace />

  return (
    <div>
      <h1>Meus bolões</h1>
      <p className="muted pequeno">
        Conta: <strong>{sessao.user.email}</strong>{' '}
        <button type="button" className="secundario pequeno" onClick={() => void sair()}>
          Sair
        </button>
      </p>
      {erro && <p className="erro">{erro}</p>}
      {linhas === null ? (
        <p className="muted">Carregando…</p>
      ) : (
        <>
          {linhas.length === 0 && <BoloesParaParticipar listados={listados.filter((b) => !linhas.some((l) => l.bolao_id === b.bolao_id))} />}
          <h2 style={{ marginTop: 20 }}>Minhas participações</h2>
          {linhas.length === 0 ? (
            <section className="card">
              <p>
                Você ainda não participa de nenhum bolão. Escolha um em “Bolões disponíveis” acima, ou abra o <strong>link do bolão</strong> e clique em “Quero participar”.
              </p>
              <p className="muted pequeno">
                Já se inscreveu antes de criar a conta? Abra o seu <strong>link pessoal</strong> (o que começa com <code>#/p/</code>) com a conta aberta: ele é ligado automaticamente. Perdeu o link? Peça ao organizador.
              </p>
            </section>
          ) : (
            linhas.map((l) => <Cartao key={l.bolao_id + l.link_token} l={l} token={l.link_token} aoMudar={() => setVersao((v) => v + 1)} />)
          )}
          {linhas.length > 0 && <BoloesParaParticipar listados={listados.filter((b) => !linhas.some((l) => l.bolao_id === b.bolao_id))} />}
        </>
      )}
      <div style={{ marginTop: 20 }}>
        <MeusDados user={sessao.user} />
      </div>
      <p className="muted pequeno" style={{ marginTop: 24 }}>
        <Link to="/publico">Página geral dos bolões</Link>
      </p>
    </div>
  )
}
