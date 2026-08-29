import { describe, it, expect } from 'vitest';
import { gerarVagas } from '../src/modules/scheduling/scheduling.service.js';

/**
 * `workingHoursStart` e `workingHoursEnd` eram aceitos no schema de entrada e
 * ignorados na geração — a agenda saía em sequência contínua pelo horizonte
 * inteiro. Estes testes fixam a regra.
 */
describe('gerarVagas — horário de funcionamento', () => {
  const base = {
    planningHorizonStart: '2026-09-07T00:00:00.000Z', // segunda-feira
    planningHorizonEnd: '2026-09-08T00:00:00.000Z',
    workingHoursStart: '08:00',
    workingHoursEnd: '12:00',
    slotDurationMinutes: 30,
  };

  it('gera vagas apenas dentro do horário de funcionamento', () => {
    const vagas = gerarVagas(base);
    expect(vagas.length).toBeGreaterThan(0);

    for (const v of vagas) {
      const h = v.start.getHours();
      const hFim = v.end.getHours() * 60 + v.end.getMinutes();
      expect(h).toBeGreaterThanOrEqual(8);
      expect(hFim).toBeLessThanOrEqual(12 * 60);
    }
  });

  it('respeita a duração da vaga', () => {
    const vagas = gerarVagas(base);
    // 08:00–12:00 em passos de 30 min = 8 vagas.
    expect(vagas).toHaveLength(8);
    for (const v of vagas) {
      expect(v.end.getTime() - v.start.getTime()).toBe(30 * 60_000);
    }
  });

  it('nunca gera vaga de madrugada — a regressão que motivou o teste', () => {
    const vagas = gerarVagas({
      ...base,
      planningHorizonStart: '2026-09-07T00:00:00.000Z',
      planningHorizonEnd: '2026-09-30T00:00:00.000Z',
    });
    const madrugada = vagas.filter((v) => v.start.getHours() < 7);
    expect(madrugada).toHaveLength(0);
  });

  it('pula sábado e domingo por padrão', () => {
    const vagas = gerarVagas({
      ...base,
      planningHorizonStart: '2026-09-07T00:00:00.000Z',
      planningHorizonEnd: '2026-09-21T00:00:00.000Z',
    });
    const fimDeSemana = vagas.filter((v) => [0, 6].includes(v.start.getDay()));
    expect(fimDeSemana).toHaveLength(0);
  });

  it('aceita dias de atendimento customizados', () => {
    const vagas = gerarVagas({
      ...base,
      planningHorizonStart: '2026-09-07T00:00:00.000Z',
      planningHorizonEnd: '2026-09-14T00:00:00.000Z',
      diasAtendidos: [6], // só sábado
    });
    expect(vagas.length).toBeGreaterThan(0);
    for (const v of vagas) expect(v.start.getDay()).toBe(6);
  });

  it('nenhuma vaga ultrapassa o fim do horizonte', () => {
    const vagas = gerarVagas(base);
    const fim = new Date(base.planningHorizonEnd);
    for (const v of vagas) expect(v.end.getTime()).toBeLessThanOrEqual(fim.getTime());
  });
});

describe('gerarVagas — entradas inválidas', () => {
  const base = {
    planningHorizonStart: '2026-09-07T00:00:00.000Z',
    planningHorizonEnd: '2026-09-08T00:00:00.000Z',
    workingHoursStart: '08:00',
    workingHoursEnd: '12:00',
    slotDurationMinutes: 30,
  };

  it.each([
    ['horizonte invertido', { planningHorizonEnd: '2026-09-06T00:00:00.000Z' }],
    ['hora fora do formato HH:MM', { workingHoursStart: '8h' }],
    ['fechamento antes da abertura', { workingHoursStart: '18:00', workingHoursEnd: '09:00' }],
    ['duração zero', { slotDurationMinutes: 0 }],
    ['duração negativa', { slotDurationMinutes: -30 }],
  ])('rejeita %s', (_motivo, sobrescrita) => {
    expect(() => gerarVagas({ ...base, ...sobrescrita })).toThrow();
  });

  it('devolve lista vazia quando nada cabe, em vez de estourar', () => {
    // Janela de 4h com vaga de 5h: não cabe nenhuma.
    const vagas = gerarVagas({ ...base, slotDurationMinutes: 300 });
    expect(vagas).toEqual([]);
  });
});
