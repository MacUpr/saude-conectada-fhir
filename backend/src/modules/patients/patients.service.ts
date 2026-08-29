import { z } from 'zod';
import prisma from '../../config/database.js';
import { AppError } from '../../middlewares/error-handler.js';
import type { Prisma } from '@prisma/client';
import { validateCpf, validateCns, validateCnes, sanitizeIdentifier } from '../../fhir/validators.js';

/**
 * Cadastro dos atores do ecossistema.
 *
 * Os validadores de `fhir/validators.ts` (CPF, CNS, CNES) existiam desde o
 * início e não eram chamados de lugar nenhum — dava para gravar um paciente
 * com CPF inválido.
 */

const cpf = z.string().transform(sanitizeIdentifier).refine(validateCpf, 'CPF inválido');
const cns = z.string().transform(sanitizeIdentifier).refine(validateCns, 'CNS inválido');
const cnes = z.string().transform(sanitizeIdentifier).refine(validateCnes, 'CNES inválido');

export const CriarPacienteSchema = z.object({
  cpf,
  cns,
  fullName: z.string().min(3),
  birthDate: z.coerce.date(),
  gender: z.enum(['male', 'female', 'other', 'unknown']),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  address: z.record(z.unknown()).optional(),
});

export const CriarOrganizacaoSchema = z.object({
  name: z.string().min(3),
  cnes,
  cnpj: z.string().transform(sanitizeIdentifier).refine((v) => v.length === 14, 'CNPJ deve ter 14 dígitos'),
  type: z.enum(['HOSPITAL', 'UBS', 'LABORATORY', 'EMPLOYER', 'CLINIC']),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  address: z.record(z.unknown()).optional(),
});

export const CriarProfissionalSchema = z.object({
  cpf,
  cns: cns.optional(),
  fullName: z.string().min(3),
  registryType: z.enum(['CRM', 'CRF', 'COREN', 'CRO']),
  registryNumber: z.string().min(1),
  registryState: z.string().length(2),
  specialty: z.string().optional(),
  organizationId: z.string(),
});

export type CriarPacienteInput = z.infer<typeof CriarPacienteSchema>;
export type CriarOrganizacaoInput = z.infer<typeof CriarOrganizacaoSchema>;
export type CriarProfissionalInput = z.infer<typeof CriarProfissionalSchema>;

export class PatientsService {
  async criarPaciente(data: CriarPacienteInput) {
    return prisma.patient.create({
      data: { ...data, address: (data.address ?? undefined) as Prisma.InputJsonValue | undefined },
    });
  }

  async buscarPacientePorId(id: string) {
    const paciente = await prisma.patient.findUnique({ where: { id } });
    if (!paciente) throw new AppError(404, 'Paciente não encontrado');
    return paciente;
  }

  async buscarPacientePorCpf(valor: string) {
    const paciente = await prisma.patient.findUnique({ where: { cpf: sanitizeIdentifier(valor) } });
    if (!paciente) throw new AppError(404, 'Paciente não encontrado');
    return paciente;
  }

  async criarOrganizacao(data: CriarOrganizacaoInput) {
    return prisma.organization.create({
      data: { ...data, address: (data.address ?? undefined) as Prisma.InputJsonValue | undefined },
    });
  }

  async listarOrganizacoes(tipo?: string) {
    return prisma.organization.findMany({
      where: { active: true, ...(tipo ? { type: tipo as never } : {}) },
      orderBy: { name: 'asc' },
    });
  }

  async criarProfissional(data: CriarProfissionalInput) {
    const org = await prisma.organization.findUnique({ where: { id: data.organizationId } });
    if (!org) throw new AppError(404, 'Organização não encontrada');
    return prisma.practitioner.create({ data });
  }
}

export default PatientsService;
