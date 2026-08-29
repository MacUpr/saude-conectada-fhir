import { FHIRAuditEvent } from './types.js';

export class AuditEventBuilder {
  private audit: FHIRAuditEvent;

  constructor() {
    this.audit = {
      resourceType: 'AuditEvent',
      type: { system: 'http://dicom.nema.org/resources/ontology/DCM', code: '110100', display: 'Application Activity' },
      recorded: new Date().toISOString(),
      agent: []
    };
  }

  setType(code: string, display?: string): this {
    this.audit.type = { system: 'http://dicom.nema.org/resources/ontology/DCM', code, display };
    return this;
  }

  setSubtype(code: string, display?: string): this {
    this.audit.subtype = [{ system: 'http://dicom.nema.org/resources/ontology/DCM', code, display }];
    return this;
  }

  setAction(action: 'C' | 'R' | 'U' | 'D' | 'E'): this {
    this.audit.action = action;
    return this;
  }

  setRecorded(date: string): this {
    this.audit.recorded = date;
    return this;
  }

  setOutcome(code: '0' | '4' | '8' | '12', desc?: string): this {
    this.audit.outcome = code;
    if (desc) this.audit.outcomeDesc = desc;
    return this;
  }

  addAgent(params: { who?: string, role?: string, requestor: boolean, organizationRef?: string }): this {
    const agent: any = { requestor: params.requestor };
    if (params.who) agent.who = { reference: params.who };
    if (params.role) agent.role = [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-RoleClass', code: params.role }] }];
    if (params.organizationRef) (agent as any).location = { reference: params.organizationRef }; // Simple mapping
    this.audit.agent.push(agent);
    return this;
  }

  addEntity(params: { what?: string, type?: string, name?: string }): this {
    if (!this.audit.entity) this.audit.entity = [];
    const entity: any = {};
    if (params.what) entity.what = { reference: params.what };
    if (params.type) entity.type = { system: 'http://terminology.hl7.org/CodeSystem/audit-entity-type', code: params.type };
    if (params.name) entity.name = params.name;
    this.audit.entity.push(entity);
    return this;
  }

  setSource(ip?: string, userAgent?: string): this {
    if (this.audit.agent.length === 0) return this;

    if (ip) {
      this.audit.agent[0].network = { address: ip, type: '2' }; // 2 = endereço IP
    }

    // O user agent era descartado com um comentário de "manter simples". Ele é
    // parte de "de onde veio o acesso", que é o ponto da trilha — vai como
    // extensão no agente.
    if (userAgent) {
      this.audit.agent[0].extension = [{
        url: 'http://saude-conectada.gov.br/fhir/StructureDefinition/user-agent',
        valueString: userAgent.slice(0, 255),
      }];
    }
    return this;
  }

  build(): FHIRAuditEvent {
    return this.audit;
  }
}

/** AuditOutcomeCode do Prisma → código de outcome do FHIR R4. */
const OUTCOME_FHIR: Record<string, '0' | '4' | '8' | '12'> = {
  SUCCESS: '0',
  MINOR_FAILURE: '4',
  SERIOUS_FAILURE: '8',
  MAJOR_FAILURE: '12',
};

/** AuditAction do Prisma → código de ação do FHIR R4. */
const ACAO_FHIR: Record<string, 'C' | 'R' | 'U' | 'D' | 'E'> = {
  CREATE: 'C',
  READ: 'R',
  UPDATE: 'U',
  DELETE: 'D',
  SEARCH: 'E',
};

export function auditEventToFhir(dbAudit: any): FHIRAuditEvent {
  const b = new AuditEventBuilder();
  // Campos do modelo: `outcomeCode`, `agentId`, `entityId`. A versão anterior
  // lia `outcome`, `userId` e `targetId`, e o recurso saía sem agente,
  // sem entidade e sem desfecho.
  if (dbAudit.type) b.setType(dbAudit.type);
  if (dbAudit.subtype) b.setSubtype(dbAudit.subtype);
  if (dbAudit.action) b.setAction(ACAO_FHIR[dbAudit.action] ?? 'R');
  if (dbAudit.recorded) b.setRecorded(new Date(dbAudit.recorded).toISOString());
  if (dbAudit.outcomeCode) b.setOutcome(OUTCOME_FHIR[dbAudit.outcomeCode] ?? '0', dbAudit.outcomeDesc);
  if (dbAudit.agentId) {
    b.addAgent({
      who: dbAudit.agentId,
      requestor: true,
      organizationRef: dbAudit.agentOrganizationId ? `Organization/${dbAudit.agentOrganizationId}` : undefined,
    });
  }
  if (dbAudit.entityId || dbAudit.entityType) {
    b.addEntity({ what: dbAudit.entityId, type: dbAudit.entityType, name: dbAudit.entityDisplay });
  }
  if (dbAudit.sourceIp || dbAudit.userAgent) b.setSource(dbAudit.sourceIp, dbAudit.userAgent);
  const recurso = b.build();
  recurso.id = dbAudit.id;
  return recurso;
}
