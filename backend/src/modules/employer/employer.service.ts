import prisma from '../../config/database.js';
import { DataCategory } from '../consent/consent.policies.js';
import { diagnosticReportToFhir } from '../../fhir/diagnostic-report.js';

/**
 * Fluxo 4 — acesso do empregador (medicina do trabalho).
 *
 * A consulta ao banco já é restrita por `dataCategory = OCCUPATIONAL_ASO`.
 * Isso é intencionalmente redundante com o PEP: o middleware decide *se* o
 * empregador pode acessar, e a consulta garante que, mesmo que aquela decisão
 * falhe algum dia, nenhum outro tipo de laudo chega até aqui. Regra de Ouro
 * nº 2 defendida em duas camadas.
 */
export class EmployerService {
  async listarAso(patientId: string) {
    const laudos = await prisma.diagnosticReport.findMany({
      where: { patientId, dataCategory: DataCategory.OCCUPATIONAL_ASO },
      orderBy: { performedAt: 'desc' },
      select: {
        id: true,
        status: true,
        title: true,
        category: true,
        dataCategory: true,
        loincCode: true,
        conclusion: true,
        performedAt: true,
        issuedAt: true,
        patientId: true,
        organizationId: true,
        // `observations` NÃO é selecionado de propósito: o empregador vê o
        // veredito de aptidão, nunca as medições que o sustentam.
      },
    });

    return laudos.map((l) => ({
      ...diagnosticReportToFhir(l),
      // Campo de conveniência para o portal: Apto / Inapto.
      aptidao: l.conclusion ?? 'Não informado',
    }));
  }
}

export default EmployerService;
