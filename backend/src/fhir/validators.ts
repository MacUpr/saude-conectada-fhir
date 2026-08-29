export function sanitizeIdentifier(value: string): string {
  if (!value) return '';
  return value.replace(/[^\d]/g, '');
}

export function validateCpf(cpf: string): boolean {
  const cleanCpf = sanitizeIdentifier(cpf);
  if (cleanCpf.length !== 11) return false;
  if (/^(\d)\1+$/.test(cleanCpf)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(cleanCpf.charAt(i)) * (10 - i);
  }
  let rev = 11 - (sum % 11);
  if (rev === 10 || rev === 11) rev = 0;
  if (rev !== parseInt(cleanCpf.charAt(9))) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += parseInt(cleanCpf.charAt(i)) * (11 - i);
  }
  rev = 11 - (sum % 11);
  if (rev === 10 || rev === 11) rev = 0;
  if (rev !== parseInt(cleanCpf.charAt(10))) return false;

  return true;
}

/**
 * Valida o Cartão Nacional de Saúde.
 *
 * Os dois tipos compartilham o mesmo invariante: a soma ponderada dos 15
 * dígitos por pesos 15..1 é múltipla de 11 — para o CNS definitivo isso é uma
 * consequência de como o dígito verificador é construído.
 *
 * A versão anterior tinha dois ramos (`1|2` e `7|8|9`) com corpos IDÊNTICOS,
 * o que sugeria que um deles estava errado. Estavam ambos certos e ambos
 * incompletos: aceitavam `000000000000000` e qualquer repetição, e não
 * conferiam a estrutura do CNS definitivo, cujas posições 12–14 só podem ser
 * `000` ou `001`.
 */
export function validateCns(cns: string): boolean {
  const limpo = sanitizeIdentifier(cns);
  if (limpo.length !== 15) return false;
  if (/^(\d)\1+$/.test(limpo)) return false;

  const primeiro = limpo.charAt(0);
  const definitivo = primeiro === '1' || primeiro === '2';
  const provisorio = primeiro === '7' || primeiro === '8' || primeiro === '9';
  if (!definitivo && !provisorio) return false;

  // CNS definitivo: PIS (11 dígitos) + separador + dígito verificador.
  if (definitivo && !['000', '001'].includes(limpo.substring(11, 14))) return false;

  let soma = 0;
  for (let i = 0; i < 15; i++) {
    soma += parseInt(limpo.charAt(i), 10) * (15 - i);
  }

  return soma % 11 === 0;
}

export function validateCnes(cnes: string): boolean {
  const cleanCnes = sanitizeIdentifier(cnes);
  return cleanCnes.length === 7 && /^\d{7}$/.test(cleanCnes);
}

export function validateFhirDate(date: string): boolean {
  return /^\d{4}(-\d{2}(-\d{2})?)?$/.test(date);
}

export function validateFhirDateTime(dt: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(dt);
}

export function validateLoincCode(code: string): boolean {
  return /^\d{1,7}-[\dX]$/.test(code);
}

export function formatCpf(cpf: string): string {
  const cleanCpf = sanitizeIdentifier(cpf);
  if (cleanCpf.length !== 11) return cpf;
  return cleanCpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}
