import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PortalClinico from './PortalClinico';
import PortalEmpregador from './PortalEmpregador';
import PortalLaboratorio from './PortalLaboratorio';

/**
 * Estes testes existem por um motivo específico: os três portais chamavam
 * endpoints que o backend não expõe, e nada apontou isso — TypeScript não
 * confere string de URL e não havia teste nenhum sobre eles. Aqui o contrato
 * de endpoint fica fixado.
 */

interface Chamada { url: string; init?: RequestInit }
let chamadas: Chamada[] = [];
let respostas: Record<string, unknown> = {};

beforeEach(() => {
  chamadas = [];
  sessionStorage.setItem('saude-conectada.token', 'token-de-teste');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    chamadas.push({ url: String(url), init });
    const caminho = String(url).split('?')[0];
    const corpo = respostas[caminho];
    if (corpo === undefined) {
      return new Response(JSON.stringify({ error: 'sem stub' }), { status: 404 });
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

function montar(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

const cabecalho = (c: Chamada, nome: string) =>
  (c.init?.headers as Record<string, string> | undefined)?.[nome];

const PACIENTE = { id: 'pac-1', fullName: 'João da Silva Santos', cns: '700000000000005', birthDate: '1990-05-15T00:00:00.000Z' };

describe('Portal Clínico', () => {
  it('busca o paciente pela rota clínica de lookup, não por uma rota inexistente', async () => {
    respostas = {
      '/api/v1/clinical/patients/lookup': PACIENTE,
      '/api/v1/clinical/patients/pac-1/reports': { laudos: [], total: 0, ocultos: 0 },
    };

    montar(<PortalClinico />);
    await userEvent.click(screen.getByRole('button', { name: /Buscar Prontuário/i }));

    await waitFor(() =>
      expect(chamadas.some((c) => c.url.startsWith('/api/v1/clinical/patients/lookup?documento='))).toBe(true),
    );
    // A rota antiga não pode voltar.
    expect(chamadas.some((c) => c.url.includes('/patients/by-cpf/'))).toBe(false);
  });

  it('lê os laudos pela rota clínica, nunca por labs/reports?patientId=', async () => {
    respostas = {
      '/api/v1/clinical/patients/lookup': PACIENTE,
      '/api/v1/clinical/patients/pac-1/reports': { laudos: [], total: 3, ocultos: 3, aviso: '3 de 3 laudo(s) omitidos.' },
    };

    montar(<PortalClinico />);
    await userEvent.click(screen.getByRole('button', { name: /Buscar Prontuário/i }));

    await waitFor(() =>
      expect(chamadas.some((c) => c.url === '/api/v1/clinical/patients/pac-1/reports')).toBe(true),
    );
    // `?patientId=` era o vazamento que foi fechado; nada pode depender dele.
    expect(chamadas.some((c) => c.url.includes('patientId='))).toBe(false);
  });

  it('mostra quantos laudos ficaram fora do consentimento', async () => {
    respostas = {
      '/api/v1/clinical/patients/lookup': PACIENTE,
      '/api/v1/clinical/patients/pac-1/reports': { laudos: [], total: 3, ocultos: 2, aviso: '2 de 3 laudo(s) não são cobertos pelo consentimento vigente e foram omitidos.' },
    };

    montar(<PortalClinico />);
    await userEvent.click(screen.getByRole('button', { name: /Buscar Prontuário/i }));

    expect(await screen.findByText(/2 de 3 laudo\(s\) não são cobertos/)).toBeInTheDocument();
  });

  it('envia a finalidade TREAT por padrão', async () => {
    respostas = {
      '/api/v1/clinical/patients/lookup': PACIENTE,
      '/api/v1/clinical/patients/pac-1/reports': { laudos: [], total: 0, ocultos: 0 },
    };

    montar(<PortalClinico />);
    await userEvent.click(screen.getByRole('button', { name: /Buscar Prontuário/i }));

    await waitFor(() => {
      const leitura = chamadas.find((c) => c.url === '/api/v1/clinical/patients/pac-1/reports');
      expect(cabecalho(leitura!, 'X-Purpose-Of-Use')).toBe('TREAT');
    });
  });

  it('break-the-glass envia a justificativa no cabeçalho — antes ela nunca saía do browser', async () => {
    respostas = {
      '/api/v1/clinical/patients/lookup': PACIENTE,
      '/api/v1/clinical/patients/pac-1/reports': { laudos: [], total: 0, ocultos: 0 },
    };

    montar(<PortalClinico />);
    await userEvent.click(screen.getByRole('button', { name: /Buscar Prontuário/i }));
    await screen.findByText(PACIENTE.fullName);

    await userEvent.click(screen.getByRole('button', { name: /Acesso de Emergência/i }));
    const justificativa = 'Paciente inconsciente no pronto-socorro';
    await userEvent.type(screen.getByRole('textbox', { name: /Justificativa/i }), justificativa);
    await userEvent.click(screen.getByRole('button', { name: /Confirmar Acesso Emergencial/i }));

    await waitFor(() => {
      const emergencia = chamadas.find((c) => cabecalho(c, 'X-Emergency-Override') === 'true');
      expect(emergencia, 'nenhuma chamada saiu com override de emergência').toBeDefined();
      expect(cabecalho(emergencia!, 'X-Emergency-Reason')).toBe(justificativa);
      expect(cabecalho(emergencia!, 'X-Purpose-Of-Use')).toBe('EMERGENCY');
    });
  });

  it('não deixa confirmar emergência com justificativa curta — o backend recusaria com 400', async () => {
    respostas = { '/api/v1/clinical/patients/lookup': PACIENTE, '/api/v1/clinical/patients/pac-1/reports': { laudos: [], total: 0, ocultos: 0 } };

    montar(<PortalClinico />);
    await userEvent.click(screen.getByRole('button', { name: /Buscar Prontuário/i }));
    await screen.findByText(PACIENTE.fullName);
    await userEvent.click(screen.getByRole('button', { name: /Acesso de Emergência/i }));
    await userEvent.type(screen.getByRole('textbox', { name: /Justificativa/i }), 'urgente');

    expect(screen.getByRole('button', { name: /Confirmar Acesso Emergencial/i })).toBeDisabled();
  });
});

describe('Portal do Empregador', () => {
  it('lê o ASO pelo caminho correto e desembrulha o Bundle FHIR', async () => {
    respostas = {
      '/api/v1/clinical/patients/lookup': PACIENTE,
      '/api/v1/employer/patients/pac-1/aso': {
        resourceType: 'Bundle',
        total: 1,
        entry: [{ resource: { id: 'rep-aso', createdAt: '2026-08-01T00:00:00.000Z', digitalSignature: null } }],
      },
    };

    montar(<PortalEmpregador />);
    await userEvent.click(screen.getByRole('button', { name: /Buscar ASO/i }));

    await waitFor(() =>
      expect(chamadas.some((c) => c.url === '/api/v1/employer/patients/pac-1/aso')).toBe(true),
    );
    // O caminho antigo (/employer/aso/:id) não existe no backend.
    expect(chamadas.some((c) => c.url.includes('/employer/aso/'))).toBe(false);
    expect(await screen.findByText(/ASO Periódico \/ Admissional - APTO/)).toBeInTheDocument();
  });

  it('a demonstração de filtragem pede TODOS os laudos pela API FHIR', async () => {
    respostas = {
      '/api/v1/clinical/patients/lookup': PACIENTE,
      '/api/v1/employer/patients/pac-1/aso': { resourceType: 'Bundle', total: 0, entry: [] },
      '/fhir/DiagnosticReport': {
        resourceType: 'Bundle',
        total: 1,
        entry: [{ resource: { category: [{ coding: [{ code: 'ocupacional' }] }] } }],
      },
    };

    montar(<PortalEmpregador />);
    await userEvent.click(screen.getByRole('button', { name: /Buscar ASO/i }));
    await screen.findByText(PACIENTE.fullName);

    await userEvent.click(screen.getByRole('button', { name: /Pedir TODOS os laudos/i }));

    expect(await screen.findByText(/Filtragem por consentimento aplicada/i)).toBeInTheDocument();
    const fhir = chamadas.find((c) => c.url.startsWith('/fhir/DiagnosticReport'));
    expect(fhir).toBeDefined();
    expect(cabecalho(fhir!, 'X-Purpose-Of-Use')).toBe('ETR');
  });
});

describe('Portal do Laboratório', () => {
  it('envia data_category — o campo que decide quem verá o laudo', async () => {
    respostas = {
      '/api/v1/labs/results': { reportId: 'rep-1', patientId: 'pac-1', observationCount: 3 },
    };

    montar(<PortalLaboratorio />);
    await userEvent.click(screen.getByRole('button', { name: /Enviar|Transmitir|Publicar/i }));

    await waitFor(() => {
      const envio = chamadas.find((c) => c.url === '/api/v1/labs/results');
      expect(envio).toBeDefined();
      const corpo = JSON.parse(String(envio!.init!.body));
      expect(corpo.data_category).toBe('LAB_RESULTS_STANDARD');
    });
  });

  it('o PDF enviado é um PDF válido, não um base64 truncado', async () => {
    respostas = { '/api/v1/labs/results': { reportId: 'r', patientId: 'p', observationCount: 0 } };

    montar(<PortalLaboratorio />);
    await userEvent.click(screen.getByRole('button', { name: /Enviar|Transmitir|Publicar/i }));

    await waitFor(() => {
      const envio = chamadas.find((c) => c.url === '/api/v1/labs/results');
      const corpo = JSON.parse(String(envio!.init!.body));
      expect(corpo.pdf_file).not.toContain('...');
      expect(atob(corpo.pdf_file).startsWith('%PDF-')).toBe(true);
    });
  });

  it('permite classificar o laudo como sensível', async () => {
    respostas = { '/api/v1/labs/results': { reportId: 'r', patientId: 'p', observationCount: 0 } };

    montar(<PortalLaboratorio />);
    await userEvent.selectOptions(
      screen.getByLabelText(/Categoria LGPD/i),
      'RESTRICTED_SENSITIVE',
    );
    await userEvent.click(screen.getByRole('button', { name: /Enviar|Transmitir|Publicar/i }));

    await waitFor(() => {
      const envio = chamadas.find((c) => c.url === '/api/v1/labs/results');
      expect(JSON.parse(String(envio!.init!.body)).data_category).toBe('RESTRICTED_SENSITIVE');
    });
  });
});
