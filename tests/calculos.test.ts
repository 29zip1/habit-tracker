import { describe, expect, it } from 'vitest';
import {
  calcularDia,
  estaProgramado,
  limiteAtingido,
  metaBatida,
  metaSuperada,
  percentualDasFracoes,
  resumoDoPeriodo,
  statusDoLimite,
  versaoVigente,
  type DiaComEstado,
  type EntradaDia,
} from '../src/services/calculos';
import { dia, habito, marca, reg } from './ajudas';

const HOJE = '2026-11-10'; // terça-feira
const ONTEM = '2026-11-09';

function entrada(parcial: Partial<EntradaDia> & Pick<EntradaDia, 'habitos'>): EntradaDia {
  return { data: HOJE, hoje: HOJE, registros: [], marcacoes: [], ...parcial };
}

describe('RF-C1 · fração de um hábito', () => {
  it('T-C1: cardio 15 de 30 = 50%', () => {
    const cardio = habito({ tipo: 'quantidade', meta: 30, blocos: [10] });
    const r = calcularDia(entrada({ habitos: [cardio], registros: [reg(cardio, 15, HOJE)] }));
    expect(r.habitos[0].fracao).toBe(0.5);
    expect(r.percentual).toBe(50);
  });

  it('conclusão vale 0 ou 1', () => {
    const med = habito({ tipo: 'conclusao' });
    expect(calcularDia(entrada({ habitos: [med] })).habitos[0].fracao).toBe(0);
    expect(calcularDia(entrada({ habitos: [med], marcacoes: [marca(med, HOJE)] })).habitos[0].fracao).toBe(1);
  });

  it('quantidade nunca passa de 1 (teto)', () => {
    const cardio = habito({ tipo: 'quantidade', meta: 30 });
    const r = calcularDia(entrada({ habitos: [cardio], registros: [reg(cardio, 90, HOJE)] }));
    expect(r.habitos[0].fracao).toBe(1);
  });

  it('soma vários registros do dia e ignora registros de outros dias', () => {
    const agua = habito({ tipo: 'quantidade', meta: 2000, blocos: [250, 500] });
    const r = calcularDia(
      entrada({
        habitos: [agua],
        registros: [reg(agua, 250, HOJE), reg(agua, 500, HOJE), reg(agua, 1500, ONTEM)],
      }),
    );
    expect(r.habitos[0].total).toBe(750);
  });

  it('aceita decimais sem erro de ponto flutuante (0,1 + 0,2 = 0,3)', () => {
    const km = habito({ tipo: 'quantidade', meta: 0.3, unidade: 'km' });
    const r = calcularDia(entrada({ habitos: [km], registros: [reg(km, 0.1, HOJE), reg(km, 0.2, HOJE)] }));
    expect(r.habitos[0].total).toBe(0.3);
    expect(r.habitos[0].metaBatida).toBe(true);
    expect(r.habitos[0].metaSuperada).toBe(false);
  });
});

describe('RF-C2 · percentual do dia', () => {
  it('T-C2: 5 hábitos, 1 completo, 1 com 50%, 3 zerados = 30%', () => {
    const a = habito({ tipo: 'conclusao' });
    const b = habito({ tipo: 'quantidade', meta: 20 });
    const c = habito({ tipo: 'quantidade', meta: 20 });
    const d = habito({ tipo: 'quantidade', meta: 20 });
    const e = habito({ tipo: 'quantidade', meta: 20 });
    const r = calcularDia(
      entrada({
        habitos: [a, b, c, d, e],
        marcacoes: [marca(a, HOJE)],
        registros: [reg(b, 10, HOJE)],
      }),
    );
    expect(r.percentual).toBe(30);
    expect(r.totalNoPercentual).toBe(5);
    expect(r.concluidas).toBe(1);
    expect(r.estado).toBe('parcial');
  });

  it('T-C2b: tudo completo e ainda extras = 100% (nunca passa)', () => {
    const med = habito({ tipo: 'conclusao' });
    const cardio = habito({ tipo: 'quantidade', meta: 30 });
    const r = calcularDia(
      entrada({ habitos: [med, cardio], marcacoes: [marca(med, HOJE)], registros: [reg(cardio, 75, HOJE)] }),
    );
    expect(r.percentual).toBe(100);
    expect(r.estado).toBe('completo');
  });

  it('arredonda para inteiro sem erro (28,5% não vira 28 por ponto flutuante)', () => {
    expect(percentualDasFracoes([0.285])).toBe(29); // 28,5 arredonda para 29
    expect(percentualDasFracoes([1 / 3])).toBe(33);
    expect(percentualDasFracoes([2 / 3])).toBe(67);
    expect(percentualDasFracoes([])).toBeNull();
  });

  it('RF-C11: todos os tipos entram no percentual por padrão', () => {
    const med = habito({ tipo: 'conclusao' });
    const treino = habito({ tipo: 'semanal', meta: 7 }) /* RF-88: sem folga, entra com 0 */;
    const kcal = habito({ tipo: 'limite', meta: 1500, blocos: [300] });
    const r = calcularDia(entrada({ habitos: [med, treino, kcal], marcacoes: [marca(med, HOJE)] }));
    expect(r.totalNoPercentual).toBe(3);
    expect(r.percentual).toBe(33);
    expect(r.foraDoPercentual).toEqual([]);
  });

  it('T-C11c: 5 hábitos, água 1.000 de 2.000 e o resto em 0 = 10%', () => {
    const agua = habito({ tipo: 'quantidade', meta: 2000 });
    const outros = [
      habito({ tipo: 'conclusao' }),
      habito({ tipo: 'semanal', meta: 7 }) /* RF-88: sem folga, entra com 0 */,
      habito({ tipo: 'quantidade', meta: 30 }),
      habito({ tipo: 'limite', meta: 1500 }),
    ];
    const r = calcularDia(entrada({ habitos: [agua, ...outros], registros: [reg(agua, 1000, HOJE)] }));
    expect(r.percentual).toBe(10);
  });

  it('T-C11d: 5 hábitos, calorias 750 de 1.500 e o resto em 0 = 10%', () => {
    const kcal = habito({ tipo: 'limite', meta: 1500 });
    const outros = [
      habito({ tipo: 'conclusao' }),
      habito({ tipo: 'semanal', meta: 7 }) /* RF-88: sem folga, entra com 0 */,
      habito({ tipo: 'quantidade', meta: 30 }),
      habito({ tipo: 'quantidade', meta: 2000 }),
    ];
    const r = calcularDia(entrada({ habitos: [kcal, ...outros], registros: [reg(kcal, 750, HOJE)] }));
    expect(r.percentual).toBe(10);
  });

  it('T-C11e: hábito com a opção "entra no percentual" desligada fica fora da média', () => {
    const kcal = habito({ tipo: 'limite', meta: 1500, entra: false });
    const med = habito({ tipo: 'conclusao' });
    const r = calcularDia(entrada({ habitos: [med, kcal], marcacoes: [marca(med, HOJE)] }));
    expect(r.totalNoPercentual).toBe(1);
    expect(r.percentual).toBe(100);
  });

  it('cada tipo, sozinho, faz o percentual subir quando é feito', () => {
    const casos = [
      { h: habito({ tipo: 'conclusao' }), feito: (h: ReturnType<typeof habito>) => ({ marcacoes: [marca(h, HOJE)] }) },
      { h: habito({ tipo: 'semanal', meta: 5 }), feito: (h: ReturnType<typeof habito>) => ({ marcacoes: [marca(h, HOJE)] }) },
      { h: habito({ tipo: 'quantidade', meta: 30 }), feito: (h: ReturnType<typeof habito>) => ({ registros: [reg(h, 15, HOJE)] }) },
      { h: habito({ tipo: 'limite', meta: 1500 }), feito: (h: ReturnType<typeof habito>) => ({ registros: [reg(h, 300, HOJE)] }) },
    ];
    for (const c of casos) {
      const par = habito({ tipo: 'conclusao' }); // outro hábito, para a média ter 2
      const antes = calcularDia(entrada({ habitos: [c.h, par] })).percentual as number;
      const depois = calcularDia(entrada({ habitos: [c.h, par], ...c.feito(c.h) })).percentual as number;
      expect(depois, c.h.versoes[0].tipo).toBeGreaterThan(antes);
    }
  });
});

describe('RF-C3 · meta batida e superada', () => {
  it('T-C3: cardio 45 de 30 = meta superada, +15 além da meta', () => {
    const cardio = habito({ tipo: 'quantidade', meta: 30 });
    const r = calcularDia(entrada({ habitos: [cardio], registros: [reg(cardio, 45, HOJE)] }));
    expect(r.habitos[0].metaBatida).toBe(true);
    expect(r.habitos[0].metaSuperada).toBe(true);
    expect(r.habitos[0].alemDaMeta).toBe(15);
    expect(r.metasSuperadas).toBe(1);
    expect(r.percentual).toBe(100);
  });

  it('exatamente na meta: batida, mas não superada', () => {
    expect(metaBatida(30, 30)).toBe(true);
    expect(metaSuperada(30, 30)).toBe(false);
    expect(metaBatida(29.9, 30)).toBe(false);
  });
});

describe('RF-C4 e RF-C9 · limite', () => {
  const kcal = () => habito({ tipo: 'limite', meta: 1500, blocos: [300] });

  it('T-C4: calorias 0 kcal no início do dia entram na conta com fração 0', () => {
    const k = kcal();
    const med = habito({ tipo: 'conclusao' });
    const r = calcularDia(entrada({ habitos: [med, k] }));
    expect(r.totalNoPercentual).toBe(2);
    expect(r.habitos[1].fracao).toBe(0);
    expect(r.percentual).toBe(0);
  });

  it('dentro ou acima do limite (igual ao limite ainda é dentro)', () => {
    expect(statusDoLimite(1500, 1500)).toBe('dentro');
    expect(statusDoLimite(1501, 1500)).toBe('acima');
  });

  it('T-C11a: limite 1.500 com total 0 / 750 / 1.500, dia aberto e fechado: fração 0 / 0,5 / 1', () => {
    for (const fechado of [false, true]) {
      const fracoes = [0, 750, 1500].map((total) => {
        const k = habito({ tipo: 'limite', meta: 1500, blocos: [300] });
        const registros = total > 0 ? [reg(k, total, HOJE)] : [];
        return calcularDia(entrada({ habitos: [k], registros, dia: dia(HOJE, { fechado }) })).habitos[0].fracao;
      });
      expect(fracoes).toEqual([0, 0.5, 1]);
    }
  });

  it('T-C11b: limite 1.500 com 1.500,1 e 1.800: fração 0 e aviso de acima do limite', () => {
    for (const total of [1500.1, 1800]) {
      const k = habito({ tipo: 'limite', meta: 1500, blocos: [300] });
      const r = calcularDia(entrada({ habitos: [k], registros: [reg(k, total, HOJE)] }));
      expect(r.habitos[0].fracao).toBe(0);
      expect(r.habitos[0].statusLimite).toBe('acima');
      expect(r.percentual).toBe(0);
    }
  });

  it('calorias exatamente no valor: 100% e dia completo', () => {
    const k = habito({ tipo: 'limite', meta: 1500, blocos: [300] });
    const r = calcularDia(entrada({ habitos: [k], registros: [reg(k, 1500, HOJE)] }));
    expect(r.percentual).toBe(100);
    expect(r.estado).toBe('completo');
  });

  it('T-20b: dia anterior é tratado como fechado sem ter sido finalizado', () => {
    const k = habito({ tipo: 'limite', meta: 1500, blocos: [300], entra: true });
    const r = calcularDia(entrada({ data: ONTEM, habitos: [k], registros: [reg(k, 1800, ONTEM)] }));
    expect(r.fechado).toBe(true);
    expect(r.habitos[0].fracao).toBe(0);
  });
});

describe('RF-14b · check do hábito de limite', () => {
  const kcal = () => habito({ tipo: 'limite', meta: 1500, blocos: [300] });
  const com = (total: number) => {
    const k = kcal();
    return calcularDia(entrada({ habitos: [k], registros: [reg(k, total, HOJE)] })).habitos[0];
  };

  it('T-14c: exatamente 1.500 = check (limite atingido), ainda "dentro do limite"', () => {
    const r = com(1500);
    expect(r.limiteAtingido).toBe(true);
    expect(r.statusLimite).toBe('dentro');
  });

  it('T-14d: abaixo do valor não tem check', () => {
    expect(com(1200).limiteAtingido).toBe(false);
    expect(com(0).limiteAtingido).toBe(false);
  });

  it('T-14e: passou de 1.500 o check some e fica "acima do limite"', () => {
    const r = com(1800);
    expect(r.limiteAtingido).toBe(false);
    expect(r.statusLimite).toBe('acima');
  });

  it('T-14g: comparação sem erro de ponto flutuante', () => {
    expect(limiteAtingido(1500, 1500)).toBe(true);
    expect(limiteAtingido(1499.9, 1500)).toBe(false);
    expect(limiteAtingido(1500.1, 1500)).toBe(false);
    expect(limiteAtingido(0.1 + 0.2, 0.3)).toBe(true);
  });

  it('T-14h (RF-C11): com o check, o hábito vale 100% e o percentual sobe', () => {
    const k = kcal();
    const med = habito({ tipo: 'conclusao' });
    const base = entrada({ habitos: [med, k], marcacoes: [marca(med, HOJE)] });
    const sem = calcularDia(base);
    const com1500 = calcularDia({ ...base, registros: [reg(k, 1500, HOJE)] });
    expect(sem.percentual).toBe(50);
    expect(com1500.percentual).toBe(100);
  });
});

describe('RF-C5 e RF-C9 · semanal', () => {
  it('T-C5: treino 5 de 5 na semana = meta da semana batida', () => {
    const treino = habito({ tipo: 'semanal', meta: 5 });
    const marcas = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'].map((d) => marca(treino, d));
    const r = calcularDia(entrada({ data: '2026-11-13', hoje: '2026-11-13', habitos: [treino], marcacoes: marcas }));
    expect(r.habitos[0].contagemSemana).toBe(5);
    expect(r.habitos[0].metaSemanaBatida).toBe(true);
  });

  it('4 de 5 ainda não bate; a semana começa na segunda (domingo anterior não conta)', () => {
    const treino = habito({ tipo: 'semanal', meta: 5 });
    const marcas = ['2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12'].map((d) => marca(treino, d));
    const r = calcularDia(entrada({ habitos: [treino], marcacoes: marcas }));
    expect(r.habitos[0].contagemSemana).toBe(4); // 08/11 é domingo da semana anterior
    expect(r.habitos[0].metaSemanaBatida).toBe(false);
  });

  it('semana configurada para começar no domingo', () => {
    const treino = habito({ tipo: 'semanal', meta: 5 });
    const r = calcularDia(
      entrada({ habitos: [treino], marcacoes: [marca(treino, '2026-11-08')], inicioSemana: 0 }),
    );
    expect(r.habitos[0].contagemSemana).toBe(1);
  });

  it('T-C9d: semanal ligado no percentual vale 1 se marcado hoje e 0 se não', () => {
    const treino = habito({ tipo: 'semanal', meta: 5, entra: true });
    expect(calcularDia(entrada({ habitos: [treino], marcacoes: [marca(treino, HOJE)] })).percentual).toBe(100);
    // RF-88: meta 5, 1 feito; faltam 4 e restam 5 dias depois (sobra folga): fica fora do percentual
    expect(calcularDia(entrada({ habitos: [treino], marcacoes: [marca(treino, ONTEM)] })).percentual).toBeNull();
  });
});

describe('RF-87 · semanal com meta batida sai do percentual e ganha auréola', () => {
  // Semana de 09/11 (segunda) a 15/11 (domingo). Meta 3.
  const SEG = '2026-11-09', TER = '2026-11-10', QUA = '2026-11-11', QUI = '2026-11-12';
  const SEX = '2026-11-13', SAB = '2026-11-14', DOM = '2026-11-15', SEG2 = '2026-11-16';
  const cardio = habito({ tipo: 'semanal', meta: 3 });
  const outro = habito({ tipo: 'conclusao' });
  const dia87 = (data: string, marcadas: string[], extra: Partial<EntradaDia> = {}) =>
    calcularDia({
      data, hoje: '2026-11-30', habitos: [cardio, outro], registros: [],
      marcacoes: marcadas.map((d) => marca(cardio, d)), ...extra,
    });
  const c = (r: ReturnType<typeof dia87>) => r.habitos[0];

  it('T-87a: meta batida seg/ter/qua; quinta fora do percentual, sem marcar', () => {
    const r = dia87(QUI, [SEG, TER, QUA]);
    expect(c(r).entraNoPercentual).toBe(false);
    expect(r.totalNoPercentual).toBe(1);
    expect(r.foraDoPercentual).toContain(cardio.habito.id);
  });

  it('T-87b: marcar a 4ª vez na quinta não muda o percentual', () => {
    const sem = dia87(QUI, [SEG, TER, QUA], { marcacoes: [SEG, TER, QUA].map((d) => marca(cardio, d)).concat([marca(outro, QUI)]) });
    const com = dia87(QUI, [SEG, TER, QUA, QUI], { marcacoes: [SEG, TER, QUA, QUI].map((d) => marca(cardio, d)).concat([marca(outro, QUI)]) });
    expect(com.percentual).toBe(sem.percentual);
    expect(com.concluidas).toBe(sem.concluidas);
    expect(com.totalNoPercentual).toBe(sem.totalNoPercentual);
  });

  it('T-87c: com 2 marcações antes, quarta feita conta 1; não feita fica fora (RF-88, sobra folga)', () => {
    expect(c(dia87(QUA, [SEG, TER, QUA])).fracao).toBe(1);
    expect(c(dia87(QUA, [SEG, TER])).entraNoPercentual).toBe(false);
  });

  it('T-87d: o dia que bate a meta (3ª marcação) ainda conta, valendo 1', () => {
    const r = dia87(QUA, [SEG, TER, QUA]);
    expect(c(r).entraNoPercentual).toBe(true);
    expect(c(r).fracao).toBe(1);
  });

  it('T-87e: desmarcar terça: a meta deixa de estar batida e quinta marcada volta a entrar', () => {
    expect(c(dia87(QUI, [SEG, QUA])).entraNoPercentual).toBe(false); // RF-88: faltam 1 e sobra folga
    expect(c(dia87(QUI, [SEG, QUA, QUI])).entraNoPercentual).toBe(true);
    expect(c(dia87(QUI, [SEG, QUA, QUI])).fracao).toBe(1);
  });

  it('T-87f: semana seguinte começa do zero: marcar na segunda entra valendo 1', () => {
    const r = dia87(SEG2, [SEG, TER, QUA, QUI, SEG2]);
    expect(c(r).entraNoPercentual).toBe(true);
    expect(c(r).fracao).toBe(1);
  });

  it('T-87g: semana começando no domingo', () => {
    // semana de dom 08/11 a sáb 14/11: marcas dom, seg, ter -> quarta já fora
    const r = dia87(QUA, ['2026-11-08', SEG, TER], { inicioSemana: 0 });
    expect(c(r).entraNoPercentual).toBe(false);
  });

  it('T-87h: único hábito já batido = descanso, sem percentual', () => {
    const r = calcularDia({
      data: QUI, hoje: '2026-11-30', habitos: [cardio], registros: [],
      marcacoes: [SEG, TER, QUA].map((d) => marca(cardio, d)),
    });
    expect(r.estado).toBe('descanso');
    expect(r.percentual).toBeNull();
  });

  it('T-87i: outros feitos e semanal batido não feito = completo, 100%', () => {
    const r = dia87(QUI, [SEG, TER, QUA], { marcacoes: [SEG, TER, QUA].map((d) => marca(cardio, d)).concat([marca(outro, QUI)]) });
    expect(r.estado).toBe('completo');
    expect(r.percentual).toBe(100);
  });

  it('T-87j: com "entra no percentual" desligado, nunca entra', () => {
    const off = habito({ tipo: 'semanal', meta: 3, entra: false });
    const r = calcularDia({ data: TER, hoje: '2026-11-30', habitos: [off, outro], registros: [], marcacoes: [] });
    expect(r.habitos[0].entraNoPercentual).toBe(false);
  });

  it('T-87k: conclusão, quantidade e limite não mudam', () => {
    const q = habito({ tipo: 'quantidade', meta: 30 });
    const l = habito({ tipo: 'limite', meta: 1500 });
    const ms = [SEG, TER, QUA].map((d) => marca(outro, d));
    const r = calcularDia({ data: QUI, hoje: '2026-11-30', habitos: [outro, q, l], registros: [], marcacoes: ms });
    expect(r.habitos.every((x) => x.entraNoPercentual)).toBe(true);
  });

  it('T-87l: dia passado de semana antiga é recalculado, sem mexer nos registros', () => {
    const marcacoes = [SEG, TER, QUA].map((d) => marca(cardio, d));
    const antes = JSON.stringify(marcacoes);
    const r = dia87(SEX, [SEG, TER, QUA], { hoje: SEG2, marcacoes });
    expect(c(r).entraNoPercentual).toBe(false);
    expect(JSON.stringify(marcacoes)).toBe(antes);
  });

  it('T-87p: 4 marcações; auréola de quinta em diante, marcado ou não; antes não', () => {
    const m = [SEG, TER, QUA, QUI];
    expect(c(dia87(QUA, m)).alemDaMeta).toBe(0);
    for (const d of [QUI, SEX, SAB, DOM]) expect(c(dia87(d, m)).alemDaMeta, d).toBe(1);
    expect(c(dia87(SEG2, m)).alemDaMeta).toBe(0);
  });

  it('T-87q: só 3 marcações, sem auréola', () => {
    for (const d of [SEG, TER, QUA, QUI, SEX]) expect(c(dia87(d, [SEG, TER, QUA])).alemDaMeta, d).toBe(0);
  });

  it('T-87r: desmarcar a 4ª tira a auréola', () => {
    expect(c(dia87(SEX, [SEG, TER, QUA])).alemDaMeta).toBe(0);
  });

  it('T-87s: 5 de 3 mostra +2 a partir do dia da 5ª', () => {
    const m = [SEG, TER, QUA, QUI, SEX];
    expect(c(dia87(QUI, m)).alemDaMeta).toBe(1);
    expect(c(dia87(SEX, m)).alemDaMeta).toBe(2);
    expect(c(dia87(SAB, m)).alemDaMeta).toBe(2);
  });

  it('auréola do semanal não entra na contagem de metas superadas', () => {
    expect(dia87(QUI, [SEG, TER, QUA, QUI]).metasSuperadas).toBe(0);
  });
});

describe('RF-88 · semanal só pesa quando feito ou quando a meta está ameaçada', () => {
  const SEG = '2026-11-09', TER = '2026-11-10', QUA = '2026-11-11', QUI = '2026-11-12';
  const SEX = '2026-11-13', SAB = '2026-11-14', DOM = '2026-11-15';
  const cardio = habito({ tipo: 'semanal', meta: 3 });
  const outro = habito({ tipo: 'conclusao' });
  const dia88 = (data: string, marcadas: string[], extra: Partial<EntradaDia> = {}) =>
    calcularDia({
      data, hoje: '2026-11-30', habitos: [cardio, outro], registros: [],
      marcacoes: marcadas.map((d) => marca(cardio, d)), ...extra,
    });
  const c = (r: ReturnType<typeof dia88>) => r.habitos[0];

  it('T-88a: nada feito; segunda a quinta ficam fora do percentual', () => {
    for (const d of [SEG, TER, QUA, QUI]) {
      const r = dia88(d, []);
      expect(c(r).entraNoPercentual, d).toBe(false);
      expect(r.totalNoPercentual, d).toBe(1);
    }
  });

  it('T-88b: nada feito; sexta, sábado e domingo entram valendo 0', () => {
    for (const d of [SEX, SAB, DOM]) {
      expect(c(dia88(d, [])).entraNoPercentual, d).toBe(true);
      expect(c(dia88(d, [])).fracao, d).toBe(0);
    }
  });

  it('T-88c: marcar na sexta vale 1; sábado e domingo seguem entrando (faltam 2, sem folga)', () => {
    expect(c(dia88(SEX, [SEX])).fracao).toBe(1);
    for (const d of [SAB, DOM]) expect(c(dia88(d, [SEX])).entraNoPercentual, d).toBe(true);
  });

  it('T-88d: feito na segunda sempre entra, valendo 1', () => {
    const r = dia88(SEG, [SEG]);
    expect(c(r).entraNoPercentual).toBe(true);
    expect(c(r).fracao).toBe(1);
  });

  it('T-88e: seg e ter feitos; quarta não feita fica fora', () => {
    expect(c(dia88(QUA, [SEG, TER])).entraNoPercentual).toBe(false);
  });

  it('T-88f: só segunda feita; sábado não feito entra com 0 (faltam 2, resta 1 dia)', () => {
    expect(c(dia88(SAB, [SEG])).entraNoPercentual).toBe(true);
    expect(c(dia88(SAB, [SEG])).fracao).toBe(0);
    expect(c(dia88(SEX, [SEG])).entraNoPercentual).toBe(false);
  });

  it('T-88g: outros feitos e semanal neutro = completo, 100%', () => {
    const r = dia88(TER, [], { marcacoes: [marca(outro, TER)] });
    expect(r.estado).toBe('completo');
    expect(r.percentual).toBe(100);
  });

  it('T-88h: único hábito neutro = descanso, sem percentual', () => {
    const r = calcularDia({ data: TER, hoje: '2026-11-30', habitos: [cardio], registros: [], marcacoes: [] });
    expect(r.estado).toBe('descanso');
    expect(r.percentual).toBeNull();
  });

  it('T-88i: com "entra no percentual" desligado, nunca entra', () => {
    const off = habito({ tipo: 'semanal', meta: 3, entra: false });
    const r = calcularDia({ data: SAB, hoje: '2026-11-30', habitos: [off, outro], registros: [], marcacoes: [] });
    expect(r.habitos[0].entraNoPercentual).toBe(false);
  });

  it('T-88j: semana começando no domingo (dom 08/11 a sáb 14/11)', () => {
    // meta 3, nada feito: quinta (restam sex e sáb = 2 < 3) já entra; quarta (restam 3) ainda não
    expect(c(dia88(QUA, [], { inicioSemana: 0 })).entraNoPercentual).toBe(false);
    expect(c(dia88(QUI, [], { inicioSemana: 0 })).entraNoPercentual).toBe(true);
  });

  it('T-88k: data final no meio da semana reduz a folga', () => {
    const ate = habito({ tipo: 'semanal', meta: 3, dataFinal: QUA });
    // sem marcações: terça (resta só a quarta, 1 dia < 3) já entra; segunda (restam 2 < 3) também
    const seg = calcularDia({ data: SEG, hoje: '2026-11-30', habitos: [ate, outro], registros: [], marcacoes: [] });
    expect(seg.habitos[0].entraNoPercentual).toBe(true);
  });

  it('T-88l: semana passada é recalculada sem mexer nos registros', () => {
    const marcacoes = [marca(cardio, SEG)];
    const antes = JSON.stringify(marcacoes);
    const r = dia88(TER, [SEG], { hoje: '2026-11-30', marcacoes });
    expect(c(r).entraNoPercentual).toBe(false);
    expect(JSON.stringify(marcacoes)).toBe(antes);
  });
});

describe('RF-C6 · estado do dia', () => {
  it('T-C6: dia sem nenhum registro = sem dados (não é falha)', () => {
    const cardio = habito({ tipo: 'quantidade', meta: 30 });
    const r = calcularDia(entrada({ data: ONTEM, habitos: [cardio] }));
    expect(r.estado).toBe('semdados');
    expect(r.percentual).toBe(0);
  });

  it('dia futuro não conta em nada', () => {
    const cardio = habito({ tipo: 'quantidade', meta: 30 });
    const r = calcularDia(entrada({ data: '2026-11-11', habitos: [cardio] }));
    expect(r.estado).toBe('futuro');
    expect(r.percentual).toBeNull();
  });

  it('parcial: há registro mas não está completo', () => {
    const cardio = habito({ tipo: 'quantidade', meta: 30 });
    const r = calcularDia(entrada({ habitos: [cardio], registros: [reg(cardio, 5, HOJE)] }));
    expect(r.estado).toBe('parcial');
  });

  it('hábito não programado no dia (descanso) é ignorado nos cálculos', () => {
    // terça = 2; hábito só às segundas, quartas e sextas
    const musculacao = habito({ tipo: 'conclusao', frequencia: { tipo: 'dias', dias: [1, 3, 5] } });
    const cardio = habito({ tipo: 'quantidade', meta: 30 });
    const r = calcularDia(entrada({ habitos: [musculacao, cardio], registros: [reg(cardio, 30, HOJE)] }));
    expect(r.habitos[0].programado).toBe(false);
    expect(r.totalNoPercentual).toBe(1);
    expect(r.percentual).toBe(100);
    expect(r.estado).toBe('completo');
  });

  it('T-C9e: dia sem nenhum hábito no percentual = descanso, percentual nulo', () => {
    const musculacao = habito({ tipo: 'conclusao', frequencia: { tipo: 'dias', dias: [1, 3, 5] } });
    const r = calcularDia(entrada({ habitos: [musculacao] }));
    expect(r.estado).toBe('descanso');
    expect(r.percentual).toBeNull();
  });

  it('sem nenhum hábito cadastrado também é descanso (não divide por zero)', () => {
    const r = calcularDia(entrada({ habitos: [] }));
    expect(r.estado).toBe('descanso');
    expect(r.percentual).toBeNull();
  });

  it('dia de folga: ignorado no percentual, mas os registros continuam lá', () => {
    const cardio = habito({ tipo: 'quantidade', meta: 30 });
    const r = calcularDia(
      entrada({ habitos: [cardio], registros: [reg(cardio, 10, HOJE)], dia: dia(HOJE, { folga: true }) }),
    );
    expect(r.estado).toBe('folga');
    expect(r.percentual).toBeNull();
    expect(r.habitos[0].total).toBe(10);
  });
});

describe('RF-C7 · sem efeito retroativo (versões do hábito)', () => {
  it('T-C7: meta do cardio 30 -> 40 "a partir de hoje"; dias anteriores mantêm 30', () => {
    const cardio = habito({ tipo: 'quantidade', meta: 30, desde: '2026-01-01' });
    cardio.versoes.push({ ...cardio.versoes[0], id: 'v-nova', vigenteDesde: HOJE, meta: 40 });

    expect(versaoVigente(cardio.versoes, ONTEM)?.meta).toBe(30);
    expect(versaoVigente(cardio.versoes, HOJE)?.meta).toBe(40);

    const ontem = calcularDia(entrada({ data: ONTEM, habitos: [cardio], registros: [reg(cardio, 30, ONTEM)] }));
    const hoje = calcularDia(entrada({ habitos: [cardio], registros: [reg(cardio, 30, HOJE)] }));
    expect(ontem.habitos[0].fracao).toBe(1);
    expect(ontem.percentual).toBe(100);
    expect(hoje.habitos[0].fracao).toBe(0.75);
    expect(hoje.percentual).toBe(75);
  });

  it('antes da primeira versão o hábito não existe', () => {
    const h = habito({ tipo: 'conclusao', desde: '2026-11-05' });
    expect(estaProgramado(h, '2026-11-04')).toBe(false);
    expect(estaProgramado(h, '2026-11-05')).toBe(true);
  });

  it('meta semanal alterada no meio da semana: cada dia usa a meta da sua época', () => {
    const treino = habito({ tipo: 'semanal', meta: 5, desde: '2026-01-01' });
    treino.versoes.push({ ...treino.versoes[0], id: 'v2', vigenteDesde: '2026-11-11', meta: 3 });
    const marcas = [marca(treino, '2026-11-09'), marca(treino, '2026-11-10'), marca(treino, '2026-11-11')];
    const seg = calcularDia(entrada({ data: '2026-11-10', hoje: '2026-11-12', habitos: [treino], marcacoes: marcas }));
    const qua = calcularDia(entrada({ data: '2026-11-11', hoje: '2026-11-12', habitos: [treino], marcacoes: marcas }));
    expect(seg.habitos[0].metaSemanaBatida).toBe(false); // meta 5, 3 feitos
    expect(qua.habitos[0].metaSemanaBatida).toBe(true); // meta 3, 3 feitos
  });
});

describe('arquivar e período do hábito', () => {
  it('arquivado: o passado continua contando, a partir da data some', () => {
    const h = habito({ tipo: 'conclusao', arquivadoEm: '2026-11-10' });
    expect(estaProgramado(h, '2026-11-09')).toBe(true);
    expect(estaProgramado(h, '2026-11-10')).toBe(false);
  });

  it('data inicial e final opcionais', () => {
    const h = habito({ tipo: 'conclusao', dataInicial: '2026-11-05', dataFinal: '2026-11-15' });
    expect(estaProgramado(h, '2026-11-04')).toBe(false);
    expect(estaProgramado(h, '2026-11-10')).toBe(true);
    expect(estaProgramado(h, '2026-11-16')).toBe(false);
  });
});

describe('RF-C10 · período, consistência e sequências', () => {
  const dias = (...estados: DiaComEstado['estado'][]): DiaComEstado[] =>
    estados.map((estado, i) => ({ data: `2026-11-${String(i + 1).padStart(2, '0')}`, estado }));

  it('T-C10a: seis completos, uma folga, mais um completo = sequência 7', () => {
    const lista = dias('completo', 'completo', 'completo', 'completo', 'completo', 'completo', 'folga', 'completo');
    const r = resumoDoPeriodo(lista, '2026-11-01', '2026-11-08');
    expect(r.sequenciaAtual).toBe(7);
    expect(r.melhorSequencia).toBe(7);
  });

  it('descanso também é pulado na sequência', () => {
    const lista = dias('completo', 'descanso', 'completo');
    expect(resumoDoPeriodo(lista, '2026-11-01', '2026-11-03').sequenciaAtual).toBe(2);
  });

  it('T-C10b: completo, parcial, completo = atual 1 e melhor 1', () => {
    const lista = dias('completo', 'parcial', 'completo');
    const r = resumoDoPeriodo(lista, '2026-11-01', '2026-11-03');
    expect(r.sequenciaAtual).toBe(1);
    expect(r.melhorSequencia).toBe(1);
  });

  it('sem dados encerra a sequência', () => {
    const lista = dias('completo', 'completo', 'semdados', 'completo');
    const r = resumoDoPeriodo(lista, '2026-11-01', '2026-11-04');
    expect(r.melhorSequencia).toBe(2);
    expect(r.sequenciaAtual).toBe(1);
  });

  it('T-C10c: 10 dias com 6 completos, 2 de folga e 2 sem dados = "6 em 8"', () => {
    const lista = dias('completo', 'completo', 'folga', 'completo', 'completo', 'semdados', 'completo', 'folga', 'completo', 'semdados');
    const r = resumoDoPeriodo(lista, '2026-11-01', '2026-11-11');
    expect(r.diasCompletos).toBe(6);
    expect(r.diasDoPeriodo).toBe(8);
    expect(r.consistenciaPct).toBe(75);
    expect(r.diasFolga).toBe(2);
    expect(r.diasSemDados).toBe(2);
  });

  it('hoje em andamento não quebra a sequência nem conta contra a consistência', () => {
    const lista: DiaComEstado[] = [
      { data: '2026-11-08', estado: 'completo' },
      { data: '2026-11-09', estado: 'completo' },
      { data: HOJE, estado: 'parcial' },
    ];
    const r = resumoDoPeriodo(lista, '2026-11-08', HOJE);
    expect(r.sequenciaAtual).toBe(2);
    expect(r.diasDoPeriodo).toBe(2);
    expect(r.consistenciaPct).toBe(100);
  });

  it('hoje completo entra na sequência', () => {
    const lista: DiaComEstado[] = [
      { data: ONTEM, estado: 'completo' },
      { data: HOJE, estado: 'completo' },
    ];
    expect(resumoDoPeriodo(lista, ONTEM, HOJE).sequenciaAtual).toBe(2);
  });

  it('dias anteriores ao primeiro registro e dias futuros não entram', () => {
    const lista: DiaComEstado[] = [
      { data: '2026-11-01', estado: 'semdados' },
      { data: '2026-11-05', estado: 'completo' },
      { data: '2026-11-11', estado: 'futuro' },
    ];
    const r = resumoDoPeriodo(lista, '2026-11-05', HOJE);
    expect(r.diasDoPeriodo).toBe(1);
    expect(r.diasCompletos).toBe(1);
  });

  it('sem primeiro registro: período vazio, consistência nula (não é 0%)', () => {
    const r = resumoDoPeriodo(dias('semdados', 'semdados'), undefined, '2026-11-02');
    expect(r.diasDoPeriodo).toBe(0);
    expect(r.consistenciaPct).toBeNull();
  });
});
