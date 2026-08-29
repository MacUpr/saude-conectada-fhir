/**
 * Cliente HTTP do app do cidadão.
 *
 * O token fica em `sessionStorage` — não em `localStorage` — para não
 * sobreviver ao fechamento da aba. Não é proteção contra XSS; é redução de
 * janela. Ver README, "Limites conhecidos".
 */

const CHAVE_TOKEN = 'saude-conectada.token';

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly motivo?: string,
  ) {
    super(message);
    this.name = 'ErroApi';
  }
}

export const sessao = {
  obterToken: () => sessionStorage.getItem(CHAVE_TOKEN),
  gravarToken: (token: string) => sessionStorage.setItem(CHAVE_TOKEN, token),
  encerrar: () => sessionStorage.removeItem(CHAVE_TOKEN),
};

async function requisitar<T>(caminho: string, init: RequestInit = {}): Promise<T> {
  const token = sessao.obterToken();

  const resposta = await fetch(caminho, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });

  if (resposta.status === 401) {
    sessao.encerrar();
    throw new ErroApi(401, 'Sessão expirada. Entre novamente.');
  }

  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => ({}));
    throw new ErroApi(
      resposta.status,
      corpo.error ?? corpo.message ?? `Erro ${resposta.status}`,
      corpo.reason,
    );
  }

  if (resposta.status === 204) return undefined as T;
  return resposta.json() as Promise<T>;
}

type Cabecalhos = Record<string, string>;

export const api = {
  get: <T>(caminho: string, headers?: Cabecalhos) => requisitar<T>(caminho, { headers }),
  post: <T>(caminho: string, corpo?: unknown, headers?: Cabecalhos) =>
    requisitar<T>(caminho, {
      method: 'POST',
      body: corpo ? JSON.stringify(corpo) : undefined,
      headers,
    }),
  put: <T>(caminho: string, corpo: unknown, headers?: Cabecalhos) =>
    requisitar<T>(caminho, { method: 'PUT', body: JSON.stringify(corpo), headers }),
  delete: <T>(caminho: string, headers?: Cabecalhos) =>
    requisitar<T>(caminho, { method: 'DELETE', headers }),
};

/**
 * Cabeçalhos de contexto clínico aceitos pelo backend.
 *
 * O Portal Clínico montava um objeto de headers e nunca o passava adiante —
 * `api.get` sequer aceitava headers —, então o acesso de emergência jamais
 * chegava ao servidor. Isto centraliza a montagem.
 */
export function contextoClinico(opcoes: {
  finalidade?: 'TREAT' | 'EMERGENCY' | 'ETR' | 'PAY' | 'RESEARCH';
  emergencia?: { motivo: string };
}): Cabecalhos {
  const headers: Cabecalhos = {
    'X-Purpose-Of-Use': opcoes.finalidade ?? 'TREAT',
  };

  if (opcoes.emergencia) {
    headers['X-Emergency-Override'] = 'true';
    // O backend recusa com 400 se a justificativa tiver menos de 10 caracteres.
    headers['X-Emergency-Reason'] = opcoes.emergencia.motivo;
  }

  return headers;
}

/**
 * Autenticação de DESENVOLVIMENTO.
 *
 * Em produção este fluxo é substituído pelo Gov.br (OIDC, nível Prata/Ouro,
 * com MFA) — não implementado. Ver README, "Limites conhecidos".
 */
export async function entrarComIdentificador(identifier: string) {
  const r = await api.post<{ access_token: string; role: string }>(
    '/api/v1/auth/dev-token',
    { identifier },
  );
  sessao.gravarToken(r.access_token);
  return r;
}
