import { useState } from 'react';
import { Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api, sessao } from './servicos/api';
import type { Notificacao } from './servicos/tipos';
import { Etiqueta } from './componentes/Base';
import Entrar from './paginas/Entrar';
import MinhaSaude from './paginas/MinhaSaude';
import Consentimentos from './paginas/Consentimentos';
import Agendamentos from './paginas/Agendamentos';
import QuemViuMeusDados from './paginas/QuemViuMeusDados';
import VisualizadorExame from './paginas/VisualizadorExame';
import PortalClinico from './paginas/PortalClinico';
import PortalEmpregador from './paginas/PortalEmpregador';
import PortalLaboratorio from './paginas/PortalLaboratorio';

/**
 * Cada seção declara quais papéis podem usá-la.
 *
 * Antes, os três portais apareciam na barra do app do cidadão para qualquer
 * pessoa logada — inclusive o paciente, cujo token não tem permissão de ler
 * dado de terceiro. O link existia e a tela só sabia disso ao tomar 403.
 */
const NAVEGACAO: Array<{ para: string; rotulo: string; exato?: boolean; papeis: string[] }> = [
  { para: '/', rotulo: 'Minha Saúde', exato: true, papeis: ['PATIENT'] },
  { para: '/consentimentos', rotulo: 'Meus consentimentos', papeis: ['PATIENT'] },
  { para: '/agendamentos', rotulo: 'Agendamentos', papeis: ['PATIENT'] },
  { para: '/auditoria', rotulo: 'Quem viu meus dados?', papeis: ['PATIENT'] },
  { para: '/clinico', rotulo: '💻 Portal Clínico', papeis: ['PRACTITIONER', 'ORGANIZATION_ADMIN'] },
  { para: '/empregador', rotulo: '🏢 Portal do Empregador', papeis: ['EMPLOYER'] },
  { para: '/laboratorio', rotulo: '🧪 Envio de Laudos', papeis: ['LAB_TECHNICIAN'] },
];

interface UsuarioAtual {
  sub: string;
  role: string;
  patientId?: string;
  organizationId?: string;
}

function SinoDeNotificacoes() {
  const { data } = useQuery({
    queryKey: ['notificacoes'],
    queryFn: () => api.get<Notificacao[]>('/api/v1/portal/notifications'),
    refetchInterval: 60_000,
  });
  const naoLidas = data?.filter((n) => !n.read).length ?? 0;
  if (naoLidas === 0) return null;
  return <Etiqueta tom="eletrico">{naoLidas} nova(s)</Etiqueta>;
}

export default function App() {
  const [autenticado, setAutenticado] = useState(() => !!sessao.obterToken());

  const { data: usuario } = useQuery({
    queryKey: ['usuario-atual'],
    queryFn: () => api.get<UsuarioAtual>('/api/v1/auth/me'),
    enabled: autenticado,
    staleTime: Infinity,
  });

  if (!autenticado) return <Entrar aoEntrar={() => setAutenticado(true)} />;

  const secoes = NAVEGACAO.filter((s) => !usuario || s.papeis.includes(usuario.role));
  const ehPaciente = usuario?.role === 'PATIENT';

  return (
    <div className="min-h-dvh">
      <header className="border-b border-tinta-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
          <span className="font-semibold text-tinta-800">Minha Saúde</span>
          <nav className="flex flex-1 flex-wrap gap-x-5 gap-y-1 text-sm">
            {secoes.map((item) => (
              <NavLink
                key={item.para}
                to={item.para}
                end={item.exato}
                className={({ isActive }) =>
                  isActive
                    ? 'font-medium text-eletrico-500'
                    : 'text-tinta-600 hover:text-tinta-800'
                }
              >
                {item.rotulo}
              </NavLink>
            ))}
          </nav>
          {ehPaciente && <SinoDeNotificacoes />}
          <button
            onClick={() => { sessao.encerrar(); setAutenticado(false); }}
            className="text-sm text-tinta-400 hover:text-tinta-600"
          >
            Sair
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">
        <Routes>
          <Route
            path="/"
            element={
              ehPaciente || !usuario ? (
                <MinhaSaude />
              ) : (
                <Navigate to={secoes[0]?.para ?? '/clinico'} replace />
              )
            }
          />
          <Route path="/consentimentos" element={<Consentimentos />} />
          <Route path="/agendamentos" element={<Agendamentos />} />
          <Route path="/auditoria" element={<QuemViuMeusDados />} />
          <Route path="/exames/:id" element={<VisualizadorExame />} />
          <Route path="/clinico" element={<PortalClinico />} />
          <Route path="/empregador" element={<PortalEmpregador />} />
          <Route path="/laboratorio" element={<PortalLaboratorio />} />
        </Routes>
      </main>
    </div>
  );
}
