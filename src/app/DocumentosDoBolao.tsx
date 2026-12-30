import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { carregarMeusComprovantes, carregarMinhasFotosRecibo, linkTemporario, type ComprovanteMeu, type FotoReciboMinha } from '../data/publico'
import { formatarDataHoraSP } from './formato'

/** Aviso para quem ainda não entrou: jogos, foto do recibo e comprovantes só aparecem com a conta aberta. */
export function PedeLogin({ voltar }: { voltar: string }) {
  return (
    <p className="aviso pequeno" style={{ marginTop: 10 }}>
      Os jogos e documentos só aparecem para quem entrou com a própria conta.{' '}
      <Link to="/apostador" state={{ voltar }}>
        Entrar ou criar conta
      </Link>
    </p>
  )
}

/** Foto do recibo da Caixa e comprovantes de pagamento da própria conta (links temporários). */
export function DocumentosDoBolao({ bolaoId, congelado }: { bolaoId: string; congelado: boolean }) {
  const [fotos, setFotos] = useState<FotoReciboMinha[]>([])
  const [comprovantes, setComprovantes] = useState<ComprovanteMeu[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [pronto, setPronto] = useState(false)

  useEffect(() => {
    let vivo = true
    void Promise.all([carregarMinhasFotosRecibo(bolaoId), carregarMeusComprovantes(bolaoId)]).then(([f, c]) => {
      if (!vivo) return
      setFotos(f.fotos)
      setComprovantes(c.lista)
      setErro(f.erro ?? c.erro)
      setPronto(true)
    })
    return () => {
      vivo = false
    }
  }, [bolaoId])

  async function abrir(bucket: 'recibos' | 'comprovantes', caminho: string) {
    const url = await linkTemporario(bucket, caminho)
    if (!url) return setErro('Não consegui abrir o arquivo agora. Tente de novo.')
    setErro(null)
    window.open(url, '_blank', 'noopener')
  }

  if (!pronto) return <p className="muted pequeno">Carregando documentos…</p>

  return (
    <div style={{ marginTop: 10 }}>
      {erro && <p className="erro">{erro}</p>}
      <strong>Recibo da Caixa</strong>
      {fotos.length === 0 ? (
        <p className="muted pequeno">{congelado ? 'O organizador ainda não anexou a foto do recibo.' : 'A foto do recibo aparece depois que o bolão for congelado.'}</p>
      ) : (
        <ul className="lista-simples">
          {fotos.map((f) => (
            <li key={f.foto_path}>
              Recibo {f.ordem}{' '}
              <button type="button" className="secundario pequeno" onClick={() => void abrir('recibos', f.foto_path)}>
                Ver foto
              </button>
            </li>
          ))}
        </ul>
      )}
      <br />
      <strong>Meus comprovantes de pagamento</strong>
      {comprovantes.length === 0 ? (
        <p className="muted pequeno">Você ainda não enviou nenhum comprovante neste bolão.</p>
      ) : (
        <ul className="lista-simples">
          {comprovantes.map((c) => (
            <li key={c.caminho}>
              {c.nome_arquivo ?? 'Comprovante'} · enviado em {formatarDataHoraSP(c.criado_em)}{' '}
              <button type="button" className="secundario pequeno" onClick={() => void abrir('comprovantes', c.caminho)}>
                Abrir
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
