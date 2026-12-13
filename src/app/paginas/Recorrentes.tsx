import { useCallback, useEffect, useState } from 'react'
import { carregarRecorrentes, ligarRecorrente, removerRecorrente, salvarRecorrente, type JogoRecorrente } from '../../data/recorrentes'
import { lerDezenas, senasDoJogo, validarJogoRecorrente } from '../../engine/recorrentes'
import { formatarInteiro } from '../formato'

const dezenaTexto = (d: number) => String(d).padStart(2, '0')

/** "Meus jogos recorrentes": os jogos que o organizador joga todo concurso. Nenhuma sena deles sai em bolão. */
export function Recorrentes() {
  const [jogos, setJogos] = useState<JogoRecorrente[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const [apelido, setApelido] = useState('')
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const recarregar = useCallback(async () => {
    const r = await carregarRecorrentes()
    setJogos(r.jogos)
    setErro(r.erro)
  }, [])

  useEffect(() => {
    void recarregar()
  }, [recarregar])

  const prev = validarJogoRecorrente(lerDezenas(texto))

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!prev.ok) return setErro(prev.erro)
    setOcupado(true)
    const r = await salvarRecorrente(editando, apelido, prev.dezenas)
    setOcupado(false)
    if (r.erro) return setErro(r.erro)
    setErro(null)
    setEditando(null)
    setApelido('')
    setTexto('')
    await recarregar()
  }

  async function acao(f: () => Promise<{ erro: string | null }>) {
    setOcupado(true)
    const r = await f()
    setOcupado(false)
    setErro(r.erro)
    await recarregar()
  }

  const ativos = (jogos ?? []).filter((j) => j.ativo)
  const senasAtivas = ativos.reduce((s, j) => s + senasDoJogo(j.dezenas.length), 0)

  return (
    <>
      <h1>Meus jogos recorrentes</h1>
      <p className="muted">
        Cadastre os jogos que você joga todo concurso por fora do bolão. O gerador <strong>nunca</strong> cria um jogo de bolão com a mesma sena (combinação de 6 dezenas) de um jogo desta lista, e o sistema recusa congelar um bolão que repita alguma. Só você vê esta lista.
      </p>
      {erro && <p className="erro">{erro}</p>}

      <section className="card">
        <h2>{editando ? 'Alterar jogo' : 'Novo jogo recorrente'}</h2>
        <form onSubmit={(e) => void salvar(e)}>
          <label className="campo">
            <span>Apelido (opcional)</span>
            <input value={apelido} maxLength={60} onChange={(e) => setApelido(e.target.value)} placeholder="Ex.: Meu jogo da sorte" />
          </label>
          <label className="campo">
            <span>Dezenas (6 a 20, separadas por espaço)</span>
            <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="05 12 23 34 45 56" inputMode="numeric" />
          </label>
          {texto.trim() !== '' && (
            <p className={prev.ok ? 'muted pequeno' : 'erro'}>
              {prev.ok ? `${prev.dezenas.map(dezenaTexto).join(' ')} · cobre ${formatarInteiro(senasDoJogo(prev.dezenas.length))} sena(s)` : prev.erro}
            </p>
          )}
          <button type="submit" disabled={ocupado || !prev.ok}>
            {editando ? 'Salvar alterações' : 'Adicionar jogo'}
          </button>{' '}
          {editando && (
            <button
              type="button"
              className="secundario"
              onClick={() => {
                setEditando(null)
                setApelido('')
                setTexto('')
              }}
            >
              Cancelar
            </button>
          )}
        </form>
      </section>

      <h2>Sua lista</h2>
      {jogos === null ? (
        <p className="muted">Carregando…</p>
      ) : jogos.length === 0 ? (
        <p className="muted">Nenhum jogo cadastrado ainda.</p>
      ) : (
        <>
          <p className="muted pequeno">
            {ativos.length} jogo(s) ligado(s), cobrindo {formatarInteiro(senasAtivas)} sena(s) que o gerador evita.
          </p>
          {jogos.map((j) => (
            <section className="card" key={j.id} style={{ marginTop: 10, opacity: j.ativo ? 1 : 0.6 }}>
              <p style={{ margin: 0 }}>
                <strong>{j.apelido || 'Jogo recorrente'}</strong> · {j.dezenas.length} dezenas · {formatarInteiro(senasDoJogo(j.dezenas.length))} sena(s) · {j.ativo ? 'ligado' : 'desligado'}
              </p>
              <p style={{ fontVariantNumeric: 'tabular-nums' }}>{j.dezenas.map(dezenaTexto).join(' ')}</p>
              <button type="button" className="secundario" disabled={ocupado} onClick={() => void acao(() => ligarRecorrente(j.id, !j.ativo))}>
                {j.ativo ? 'Desligar' : 'Ligar'}
              </button>{' '}
              <button
                type="button"
                className="secundario"
                disabled={ocupado}
                onClick={() => {
                  setEditando(j.id)
                  setApelido(j.apelido)
                  setTexto(j.dezenas.map(dezenaTexto).join(' '))
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              >
                Alterar
              </button>{' '}
              <button
                type="button"
                className="secundario"
                disabled={ocupado}
                onClick={() => {
                  if (window.confirm('Remover este jogo da lista? Os bolões já congelados não mudam.')) void acao(() => removerRecorrente(j.id))
                }}
              >
                Remover
              </button>
            </section>
          ))}
        </>
      )}
      <p className="muted pequeno">
        Dica: a lista vale para todo concurso e todo bolão. Desligue um jogo se você parar de jogá-lo.
      </p>
    </>
  )
}
