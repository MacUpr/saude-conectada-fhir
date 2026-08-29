import { useState } from 'react';
import { entrarComIdentificador } from '../servicos/api';
import { Botao, Cartao, Erro } from '../componentes/Base';

/**
 * Tela de entrada de DESENVOLVIMENTO.
 *
 * Em produção este fluxo é substituído pelo login Gov.br (OIDC, nível
 * Prata/Ouro, com MFA), que não está implementado. Ver README,
 * "Limites conhecidos".
 */
export default function Entrar({ aoEntrar }: { aoEntrar: () => void }) {
  const [identificador, setIdentificador] = useState('12345678900');
  const [erro, setErro] = useState<unknown>(null);
  const [enviando, setEnviando] = useState(false);

  async function submeter(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      await entrarComIdentificador(identificador);
      aoEntrar();
    } catch (err) {
      setErro(err);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center p-6">
      <Cartao
        titulo="Minha Saúde"
        descricao="Plataforma Unificada de Saúde Conectada"
      >
        <div className="mb-4 rounded-md border border-alerta-500/30 bg-alerta-100 p-3 text-sm text-alerta-700">
          <strong className="font-semibold">Ambiente de desenvolvimento.</strong> A autenticação
          real é o Gov.br (Prata/Ouro + MFA) e não está implementada. Este formulário emite um
          token local a partir de um cadastro semeado.
        </div>

        <form onSubmit={submeter} className="space-y-4">
          <div>
            <label htmlFor="identificador" className="block text-sm font-medium text-tinta-600">
              CPF do cidadão/profissional, ou CNES do estabelecimento
            </label>
            <input
              id="identificador"
              value={identificador}
              onChange={(e) => setIdentificador(e.target.value)}
              className="mt-1 w-full rounded-md border border-tinta-200 px-3 py-2 text-tinta-800"
              autoComplete="off"
            />
            <p className="mt-1 text-xs text-tinta-400">
              O papel vem do cadastro, não deste formulário. Do seed:
            </p>
            <ul className="mt-1.5 space-y-0.5 text-xs text-tinta-500">
              <li><code className="font-mono">12345678900</code> — João da Silva (paciente)</li>
              <li><code className="font-mono">11122233344</code> — Dra. Ana Paula (Portal Clínico)</li>
              <li><code className="font-mono">2077523</code> — Lab Fleury (envio de laudos)</li>
              <li><code className="font-mono">9999999</code> — TechCorp (Portal do Empregador)</li>
            </ul>
          </div>

          {erro ? <Erro erro={erro} /> : null}

          <Botao type="submit" disabled={enviando}>
            {enviando ? 'Entrando…' : 'Entrar'}
          </Botao>
        </form>
      </Cartao>
    </main>
  );
}
