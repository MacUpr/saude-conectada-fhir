import { describe, it, expect } from 'vitest';
import { validateCpf, validateCns, validateCnes, validateLoincCode, formatCpf } from '../src/fhir/validators.js';
import { ATORES } from './fixtures.js';

describe('validateCpf', () => {
  it.each(['52998224725', '111.444.777-35', '22255588846'])('aceita CPF válido %s', (cpf) => {
    expect(validateCpf(cpf)).toBe(true);
  });

  it.each([
    ['dígito verificador errado', '52998224726'],
    ['todos os dígitos iguais', '11111111111'],
    ['curto demais', '5299822472'],
    ['vazio', ''],
  ])('rejeita %s', (_motivo, cpf) => {
    expect(validateCpf(cpf)).toBe(false);
  });
});

describe('validateCns', () => {
  it.each(['700000000000005', '800000000000001'])('aceita CNS provisório válido %s', (cns) => {
    expect(validateCns(cns)).toBe(true);
  });

  it('aceita o CNS da paciente do cenário', () => {
    expect(validateCns(ATORES.paciente.cns)).toBe(true);
  });

  it.each([
    ['soma ponderada não múltipla de 11', '700000000000001'],
    ['todos os dígitos iguais — antes era aceito', '000000000000000'],
    ['primeiro dígito fora de 1,2,7,8,9', '300000000000005'],
    ['tamanho errado', '70000000000000'],
  ])('rejeita %s', (_motivo, cns) => {
    expect(validateCns(cns)).toBe(false);
  });

  it('rejeita CNS definitivo com separador inválido nas posições 12–14', () => {
    // Mesmo que a soma feche, o separador só pode ser 000 ou 001.
    const candidatos = ['1', '2'].flatMap((p) =>
      Array.from({ length: 1000 }, (_, i) => p + '0'.repeat(10) + '9' + String(i).padStart(3, '0')),
    );
    const comSomaOk = candidatos.filter((c) => {
      let s = 0;
      for (let i = 0; i < 15; i++) s += Number(c[i]) * (15 - i);
      return s % 11 === 0;
    });
    expect(comSomaOk.length).toBeGreaterThan(0);
    for (const c of comSomaOk) expect(validateCns(c)).toBe(false);
  });
});

describe('validateCnes', () => {
  it.each(['1234567', '2345678'])('aceita CNES de 7 dígitos %s', (c) => expect(validateCnes(c)).toBe(true));
  it.each(['123456', '12345678', 'abcdefg'])('rejeita %s', (c) => expect(validateCnes(c)).toBe(false));
});

describe('validateLoincCode', () => {
  it.each(['58410-2', '718-7', '6690-2'])('aceita %s', (c) => expect(validateLoincCode(c)).toBe(true));
  it.each(['58410', '58410-', 'ABC-1'])('rejeita %s', (c) => expect(validateLoincCode(c)).toBe(false));
});

describe('formatCpf', () => {
  it('formata o CPF para exibição', () => {
    expect(formatCpf('52998224725')).toBe('529.982.247-25');
  });
});
