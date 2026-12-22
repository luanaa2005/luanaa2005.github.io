import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PADRAO, criarBancada, criarKalman, criarSorteio, gaussiano, matrizA2, matrizA3, rms,
} from '../js/nucleo/kalman.js';

const media = (v) => v.reduce((s, x) => s + x, 0) / v.length;

/** 10 s em repouso, liga o propulsor e guarda os últimos 20 s de um patamar de 30 s. */
function patamar(semente, A = matrizA3()) {
  const bancada = criarBancada({ sorteio: criarSorteio(semente) });
  const filtro = criarKalman({ A });
  const saida = [];
  for (let k = 0; k < 2000; k++) {
    if (k === 500) bancada.ligado = true;
    const { real, medida } = bancada.passo();
    const { estimativa } = filtro.passo(medida);
    if (k >= 1000) saida.push({ real, medida, estimativa });
  }
  return {
    bruto: rms(saida.map((p) => p.medida - p.real)),
    filtrado: rms(saida.map((p) => p.estimativa - p.real)),
    mediaReal: media(saida.map((p) => p.real)),
    mediaEstimada: media(saida.map((p) => p.estimativa)),
  };
}

const SEMENTES = Array.from({ length: 20 }, (_, i) => i + 1);

test('ruído gaussiano tem média 0 e desvio 1', () => {
  const sorteio = criarSorteio(42);
  const v = Array.from({ length: 50000 }, () => gaussiano(sorteio));
  assert.ok(Math.abs(media(v)) < 0.02);
  assert.ok(Math.abs(rms(v) - 1) < 0.02);
});

test('A segue o modelo de três estados', () => {
  const w2 = (2 * Math.PI * 0.25) ** 2;
  assert.deepEqual(matrizA3(PADRAO), [[1, 0.02, 0], [-w2 * 0.02, 1, w2 * 0.02], [0, 0, 1]]);
});

test('RMS filtrado fica abaixo de 0,025 no patamar', () => {
  for (const s of SEMENTES) {
    const p = patamar(s);
    assert.ok(p.bruto > 0.045 && p.bruto < 0.055, `semente ${s}: bruto ${p.bruto}`);
    assert.ok(p.filtrado < 0.025, `semente ${s}: filtrado ${p.filtrado}`);
  }
});

test('média estimada fica a até 5% do valor real', () => {
  for (const s of SEMENTES) {
    const p = patamar(s);
    assert.ok(Math.abs(p.mediaEstimada / p.mediaReal - 1) < 0.05, `semente ${s}`);
  }
});

test('modelo de dois estados erra o degrau', () => {
  const p = patamar(1, matrizA2());
  assert.ok(Math.abs(p.mediaEstimada / p.mediaReal - 1) > 0.05);
});

test('a estimativa alcança o degrau em até 3 s', () => {
  for (const s of SEMENTES) {
    const bancada = criarBancada({ sorteio: criarSorteio(s) });
    const filtro = criarKalman();
    let fim;
    for (let k = 0; k < 650; k++) {
      if (k === 500) bancada.ligado = true;
      const { real, medida } = bancada.passo();
      fim = Math.abs(filtro.passo(medida).estimativa - real);
    }
    assert.ok(fim < 0.06, `semente ${s}: erro ${fim}`);
  }
});
