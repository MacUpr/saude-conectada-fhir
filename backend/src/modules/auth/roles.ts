export enum Role {
  PATIENT = 'PATIENT',
  PRACTITIONER = 'PRACTITIONER',
  ORGANIZATION_ADMIN = 'ORGANIZATION_ADMIN',
  LAB_TECHNICIAN = 'LAB_TECHNICIAN',
  EMPLOYER = 'EMPLOYER',
  SYSTEM_ADMIN = 'SYSTEM_ADMIN'
}

export enum Permission {
  READ_OWN_DATA = 'READ_OWN_DATA',
  READ_PATIENT_DATA = 'READ_PATIENT_DATA',
  WRITE_CLINICAL_DATA = 'WRITE_CLINICAL_DATA',
  UPLOAD_LAB_RESULTS = 'UPLOAD_LAB_RESULTS',
  READ_ASO_ONLY = 'READ_ASO_ONLY',
  MANAGE_CONSENTS = 'MANAGE_CONSENTS',
  MANAGE_APPOINTMENTS = 'MANAGE_APPOINTMENTS',
  VIEW_AUDIT_LOG = 'VIEW_AUDIT_LOG',
  MANAGE_SCHEDULES = 'MANAGE_SCHEDULES',
  ADMIN_ALL = 'ADMIN_ALL'
}

export const RolePermissions: Record<Role, Permission[]> = {
  [Role.PATIENT]: [
    Permission.READ_OWN_DATA,
    Permission.MANAGE_CONSENTS,
    Permission.MANAGE_APPOINTMENTS,
    Permission.VIEW_AUDIT_LOG
  ],
  [Role.PRACTITIONER]: [
    Permission.READ_PATIENT_DATA, // consent-gated
    Permission.WRITE_CLINICAL_DATA,
    Permission.MANAGE_APPOINTMENTS,
    Permission.MANAGE_SCHEDULES
  ],
  [Role.ORGANIZATION_ADMIN]: [
    Permission.READ_PATIENT_DATA, // consent-gated
    Permission.WRITE_CLINICAL_DATA,
    Permission.MANAGE_SCHEDULES
  ],
  [Role.LAB_TECHNICIAN]: [
    Permission.UPLOAD_LAB_RESULTS // write-only, no read of other data
  ],
  [Role.EMPLOYER]: [
    Permission.READ_ASO_ONLY // strictly limited
  ],
  [Role.SYSTEM_ADMIN]: [
    Permission.ADMIN_ALL // no clinical data access
  ]
};

/**
 * Verifica se um papel possui uma permissão específica.
 * @param role Papel do usuário
 * @param permission Permissão a ser verificada
 */
export function hasPermission(role: Role, permission: Permission): boolean {
  if (role === Role.SYSTEM_ADMIN) {
    return true; // Administrador do sistema tem todas as permissões
  }
  const permissions = RolePermissions[role];
  return permissions ? permissions.includes(permission) : false;
}

export interface JWTPayload {
  sub: string;
  role: Role;
  organizationId?: string;
  practitionerId?: string;
  patientId?: string;
  cns?: string;
  cpf?: string;
  /**
   * Claims registradas. Opcionais no tipo porque quem assina não as informa —
   * `@fastify/jwt` as preenche a partir das `sign options`. Na verificação
   * elas sempre chegam preenchidas.
   */
  iss?: string;
  aud?: string;
  exp?: number;
  iat?: number;
}

export interface AuthenticatedUser extends JWTPayload {
  permissions: Permission[];
}
