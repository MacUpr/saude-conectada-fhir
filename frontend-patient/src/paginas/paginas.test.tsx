import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MinhaSaude from './MinhaSaude';
import Consentimentos from './Consentimentos';
import Agendamentos from './Agendamentos';
import QuemViuMeusDados from './QuemViuMeusDados';
import VisualizadorExame from './VisualizadorExame';

/** Respostas por rota. Cada teste declara só o que a tela consome. */
let respostas: Record<string, unknown> = {};

beforeEach(() => {
  sessionStorage.setItem('saude-conectada.token', 'token-de-teste');
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const caminho = String(url).split('?')[0];
    const corpo = respostas[caminho];
    if (corpo === undefined) {
      return new Response(JSON.stringify({ error: `sem stub para ${caminho}` }), { status: 404 });
    }
    return new Response(JSON.stringify(corpo), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }));
});

afterEach(() => {
  respostas = {};
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function montar(ui: React.ReactNode, rota = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[rota]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Minha Saúde', () => {
  it('mostra o resumo e a linha do tempo', async () => {
    respostas = {
      '/api/v1/portal/summary': {
        patient: { id: 'pac-ana', fullName: 'Ana Souza', cpf: '52998224725', cns: '700000000000005' },
        totalReports: 4, upcomingAppointments: 1, activeConsents: 3,
      },
      '/api/v1/portal/timeline': [
        { id: 'rep-hemograma', type: 'DIAGNOSTIC_REPORT', date: '2026-08-15T10:00:00.000Z',
          title: 'Exame: hemograma', description: '58410-2', status: 'FINAL' },
      ],
    };

    montar(<MinhaSaude />);

    expect(await screen.findByText(/Olá, Ana/)).toBeInTheDocument();
    expect(await screen.findByText('Exame: hemograma')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
  });
});

describe('Meus consentimentos', () => {
  const consentimentos = [
    {
      id: 'cons-hosp', status: 'ACTIVE', actorType: 'ORGANIZATION', actorId: 'org-hosp',
      actorDisplay: 'Hospital Santa Casa',
      dataCategories: ['GENERAL_HEALTH', 'LAB_RESULTS_STANDARD'],
      purposes: ['TREAT'], provisionType: 'PERMIT',
      periodStart: '2025-01-01T00:00:00.000Z', periodEnd: null, revokedAt: null,
      createdAt: '2025-01-01T00:00:00.000Z',
    },
    {
      id: 'cons-lab-revogado', status: 'REVOKED', actorType: 'ORGANIZATION', actorId: 'org-lab',
      actorDisplay: 'Laboratório Vida', dataCategories: ['LAB_RESULTS_STANDARD'],
      purposes: ['TREAT'], provisionType: 'PERMIT',
      periodStart: '2025-01-01T00:00:00.000Z', periodEnd: null,
      revokedAt: '2026-07-15T00:00:00.000Z', createdAt: '2025-01-01T00:00:00.000Z',
    },
  ];

  it('separa autorizações ativas das encerradas', async () => {
    respostas = { '/api/v1/consents': consentimentos };
    montar(<Consentimentos />);

    expect(await screen.findByText('Hospital Santa Casa')).toBeInTheDocument();
    expect(screen.getByText('Autorizações encerradas')).toBeInTheDocument();
    expect(screen.getByText('Revogado')).toBeInTheDocument();
  });

  it('marca as categorias autorizadas e deixa as demais desmarcadas', async () => {
    respostas = { '/api/v1/consents': consentimentos };
    montar(<Consentimentos />);

    await screen.findByText('Hospital Santa Casa');

    const exames = screen.getByLabelText(/Exames laboratoriais/) as HTMLInputElement;
    const sensiveis = screen.getByLabelText(/Dados sensíveis/) as HTMLInputElement;

    expect(exames.checked).toBe(true);
    // Dado sensível exige consentimento explícito separado — não vem marcado.
    expect(sensiveis.checked).toBe(false);
  });
});

describe('Quem viu meus dados?', () => {
  it('mostra o acesso NEGADO do empregador, não só os permitidos', async () => {
    respostas = {
      '/api/v1/portal/access-history': [
        {
          id: 'ae-1', type: 'consent-enforcement', subtype: 'access-denied', action: 'READ',
          recorded: '2026-08-28T14:32:15.000Z', outcomeCode: 'MINOR_FAILURE',
          outcomeDesc: 'Empregadores têm acesso restrito estritamente a ASO/aptidão ocupacional.',
          agentType: 'ORGANIZATION', agentId: 'organization:org-emp', agentDisplay: 'TechCorp Ltda',
          agentOrganizationId: 'org-emp', entityType: 'DiagnosticReport', consentId: null,
        },
        {
          id: 'ae-2', type: 'rest', subtype: 'access-granted', action: 'READ',
          recorded: '2026-08-28T09:10:00.000Z', outcomeCode: 'SUCCESS',
          outcomeDesc: 'Acesso permitido pelas políticas de consentimento ativas.', agentType: 'PRACTITIONER',
          agentId: 'practitioner:prac-maria', agentDisplay: 'Dra. Maria Silva',
          agentOrganizationId: 'org-hosp', entityType: 'DiagnosticReport', consentId: 'cons-hosp',
        },
      ],
    };

    montar(<QuemViuMeusDados />);

    expect(await screen.findByText('Acesso NEGADO')).toBeInTheDocument();
    expect(screen.getByText(/Empregadores têm acesso restrito/)).toBeInTheDocument();
    expect(screen.getByText('Acesso autorizado')).toBeInTheDocument();
    // O contador fica quebrado entre <strong> e texto solto, então a busca é
    // pelo conteúdo do parágrafo inteiro.
    expect(
      screen.getByText((_, el) => el?.tagName === 'P' && /1\s*tentativa\(s\) de acesso foram\s*bloqueadas/.test(el.textContent ?? '')),
    ).toBeInTheDocument();
  });
});

describe('Agendamentos', () => {
  it('lista as consultas e as vagas livres', async () => {
    respostas = {
      '/api/v1/patients/organizations': [
        { id: 'org-ubs', name: 'UBS Vila Maria', cnes: '3456789', type: 'UBS' },
      ],
      '/api/v1/scheduling/appointments': [
        { id: 'apt-1', status: 'BOOKED', serviceType: 'CONSULTATION', serviceCategory: 'SUS',
          specialty: null, description: null, qrCode: 'qr-abc',
          scheduledStart: '2026-09-01T11:00:00.000Z', scheduledEnd: '2026-09-01T11:30:00.000Z' },
      ],
      '/api/v1/scheduling/slots': [
        { id: 'slot-1', start: '2026-09-02T11:00:00.000Z', end: '2026-09-02T11:30:00.000Z',
          status: 'FREE', serviceType: 'CONSULTATION', organizationId: 'org-ubs' },
      ],
    };

    montar(<Agendamentos />);

    expect(await screen.findByText('BOOKED')).toBeInTheDocument();
    expect(await screen.findByText(/Código de check-in: qr-abc/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/UBS Vila Maria · CONSULTATION/)).toBeInTheDocument());
  });
});

describe('Visualizador de exame', () => {
  it('destaca o resultado fora da faixa de referência', async () => {
    respostas = {
      '/api/v1/labs/reports/rep-hemograma': {
        id: 'rep-hemograma', status: 'FINAL', title: 'Hemograma Completo', category: 'hemograma',
        dataCategory: 'LAB_RESULTS_STANDARD', loincCode: '58410-2', conclusion: null,
        performedAt: '2026-08-15T10:00:00.000Z', issuedAt: '2026-08-16T10:00:00.000Z',
        observations: [
          { id: 'o1', component: 'Hemoglobina', loincCode: '718-7', valueQuantity: 14.2,
            valueString: null, unit: 'g/dL', referenceRangeLow: 12, referenceRangeHigh: 17.5, interpretation: null },
          { id: 'o2', component: 'Leucócitos', loincCode: '6690-2', valueQuantity: 15000,
            valueString: null, unit: '/uL', referenceRangeLow: 4000, referenceRangeHigh: 11000, interpretation: null },
        ],
      },
    };

    montar(
      <Routes>
        <Route path="/exames/:id" element={<VisualizadorExame />} />
      </Routes>,
      '/exames/rep-hemograma',
    );

    expect(await screen.findByText('Hemograma Completo')).toBeInTheDocument();
    expect(screen.getByText('Hemoglobina')).toBeInTheDocument();

    // 15000 está acima de 11000 → marcado; 14.2 está dentro da faixa → não.
    const foraDaFaixa = screen.getAllByText('fora da faixa');
    expect(foraDaFaixa).toHaveLength(1);
  });
});
