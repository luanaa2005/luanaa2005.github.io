import test from 'node:test';
import assert from 'node:assert/strict';
import { GANHOS_PADRAO, GANHOS_RUINS, criarDrone } from '../js/nucleo/drone.js';

const SEMENTES = Array.from({ length: 20 }, (_, i) => i + 1);

/** 8 s de voo, uma rajada e mais 14 s. Mede os últimos 6 s. */
function voa(ganhos, semente) {
  const drone = criarDrone({ ganhos, semente });
  drone.avanca(8);
  const antes = drone.erro;
  drone.rajada();
  let pico = 0;
  let quadrados = 0;
  let soma = 0;
  for (let k = 0; k < 1400; k++) {
    drone.avanca(0.01);
    pico = Math.max(pico, drone.erro);
    if (k >= 800) { quadrados += drone.erro ** 2; soma += drone.estado.x; }
  }
  return { drone, antes, pico, rms: Math.sqrt(quadrados / 600), desvioX: soma / 600 };
}

test('ganhos padrão voltam ao alvo depois da rajada', () => {
  for (const s of SEMENTES) {
    const v = voa(GANHOS_PADRAO, s);
    assert.equal(v.drone.estado.situacao, 'voando', `semente ${s}`);
    assert.ok(v.pico > 0.4, `semente ${s}: a rajada precisa empurrar (${v.pico})`);
    assert.ok(v.rms < 0.15, `semente ${s}: rms ${v.rms}`);
  }
});

test('ganhos ruins derrubam o drone em menos de 12 s, mesmo sem rajada', () => {
  for (const s of SEMENTES) {
    const drone = criarDrone({ ganhos: GANHOS_RUINS, semente: s });
    drone.avanca(12);
    assert.equal(drone.estado.situacao, 'no chao', `semente ${s}`);
  }
});

test('sem D o drone oscila cada vez mais até cair', () => {
  for (const s of SEMENTES) {
    const drone = criarDrone({ ganhos: { ...GANHOS_PADRAO, d: 0 }, semente: s });
    let trocas = 0;
    let lado = 0;
    for (let k = 0; k < 6000 && drone.estado.situacao === 'voando'; k++) {
      drone.avanca(0.01);
      const agora = Math.sign(drone.estado.x);
      if (lado && agora !== lado) trocas++;
      lado = agora;
    }
    assert.notEqual(drone.estado.situacao, 'voando', `semente ${s}`);
    assert.ok(trocas >= 2, `semente ${s}: ${trocas} trocas de lado`);
  }
});

test('sem I sobra erro constante contra o vento', () => {
  for (const s of SEMENTES) {
    assert.ok(voa({ ...GANHOS_PADRAO, i: 0 }, s).desvioX > 0.1, `semente ${s}`);
    assert.ok(Math.abs(voa(GANHOS_PADRAO, s).desvioX) < 0.08, `semente ${s}`);
  }
});

test('decolar de novo zera o voo', () => {
  const { drone } = voa(GANHOS_RUINS, 1);
  drone.decola();
  assert.equal(drone.estado.situacao, 'voando');
  assert.equal(drone.erro, 0);
});
