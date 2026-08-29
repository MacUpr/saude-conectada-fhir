import { JWTPayload, AuthenticatedUser, RolePermissions } from './roles.js';

/**
 * Serviços de identidade que NÃO envolvem criptografia.
 *
 * A verificação de token vive em `src/middlewares/authenticate.ts`, sobre
 * `@fastify/jwt`. A implementação anterior desta classe decodificava o base64
 * do payload e validava apenas o formato com Zod, sem conferir a assinatura —
 * um token forjado com `{"role":"SYSTEM_ADMIN"}` era aceito. Foi removida.
 */
export class AuthService {
  /**
   * Constrói o usuário autenticado injetando as permissões do papel.
   */
  public buildAuthenticatedUser(payload: JWTPayload): AuthenticatedUser {
    return {
      ...payload,
      permissions: RolePermissions[payload.role] ?? [],
    };
  }

  /**
   * Valida se os escopos SMART on FHIR permitem a ação sobre o recurso.
   * Exemplo: escopo `patient/DiagnosticReport.read` cobre
   * (recurso `DiagnosticReport`, ação `read`).
   */
  public validateSmartOnFhirScopes(scopes: string[], requestedResource: string, action: string): boolean {
    const actionSuffix = action === 'read' ? 'read' : action === 'write' ? 'write' : '*';

    for (const scope of scopes) {
      const [, resourceAction] = scope.split('/');
      if (!resourceAction) continue;

      const [resource, scopeAction] = resourceAction.split('.');

      const resourceMatch = resource === '*' || resource === requestedResource;
      const actionMatch = scopeAction === '*' || scopeAction === actionSuffix;

      if (resourceMatch && actionMatch) return true;
    }

    return false;
  }
}
