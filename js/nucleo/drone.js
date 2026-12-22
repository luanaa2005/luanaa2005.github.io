// Quadricóptero no plano vertical com PID de posição, sem acesso ao DOM.
// A atitude tem malha interna própria e os motores têm atraso: é isso que
// faz ganhos ruins oscilarem ou derrubarem o drone, sem nenhum roteiro.
import { criarSorteio, gaussiano } from './kalman.js';

export const GANHOS_PADRAO = Object.freeze({ p: 4, i: 1.5, d: 3.5 });
export const GANHOS_RUINS = Object.freeze({ p: 8, i: 8, d: 0 });
export const MUNDO = Object.freeze({ meiaLargura: 6, teto: 7, chao: 0.22, alvo: Object.freeze({ x: 0, y: 3.4 }) });

const G = 9.81;
const DT = 1 / 100;
const FISICA = {
  arrasto: 0.4, // aceleração por m/s de vento relativo
  atrasoMotor: 0.08,
  empuxoMax: 2 * G,
  inclinacaoMax: (40 * Math.PI) / 180,
  atitudeP: 100,
  atitudeD: 16,
  integralMax: 4,
};
const RAJADA = { duracao: 1.1, x: 8, y: -2.5 };

const limita = (v, min, max) => Math.min(max, Math.max(min, v));

export function criarDrone({ ganhos = GANHOS_PADRAO, semente } = {}) {
  const sorteio = semente === undefined ? Math.random : criarSorteio(semente);
  const { alvo } = MUNDO;
  const s = {};

  const drone = {
    ganhos: { ...ganhos },
    limites: { meiaLargura: MUNDO.meiaLargura, teto: MUNDO.teto },
    estado: s,
    decola() {
      Object.assign(s, {
        t: 0, x: alvo.x, y: alvo.y, vx: 0, vy: 0, angulo: 0, giro: 0, empuxo: G,
        ix: 0, iy: 0, turbulencia: 0, rajadaAte: -1, vento: 0, situacao: 'voando',
      });
    },
    rajada() { s.rajadaAte = s.t + RAJADA.duracao; },
    get erro() { return Math.hypot(alvo.x - s.x, alvo.y - s.y); },
    /** Avança `segundos` em passos fixos de 10 ms. */
    avanca(segundos) {
      for (let k = Math.round(segundos / DT); k > 0; k--) passo();
    },
  };

  function passo() {
    const { p, i, d } = drone.ganhos;
    const F = FISICA;
    s.t += DT;

    // vento médio, turbulência suave e rajada
    s.turbulencia += (-s.turbulencia / 0.8) * DT + 0.9 * Math.sqrt(DT) * gaussiano(sorteio);
    const soprando = s.t < s.rajadaAte;
    s.vento = 1.8 + s.turbulencia + (soprando ? RAJADA.x : 0);
    const ventoY = soprando ? RAJADA.y : 0;

    let empuxo = 0;
    let anguloDesejado = 0;
    if (s.situacao === 'voando') {
      const ex = alvo.x - s.x;
      const ey = alvo.y - s.y;
      s.ix = limita(s.ix + ex * DT, -F.integralMax, F.integralMax);
      s.iy = limita(s.iy + ey * DT, -F.integralMax, F.integralMax);
      const ax = p * ex + i * s.ix - d * s.vx;
      const ay = p * ey + i * s.iy - d * s.vy;
      anguloDesejado = limita(Math.atan2(ax, G), -F.inclinacaoMax, F.inclinacaoMax);
      empuxo = limita((G + ay) / Math.max(Math.cos(s.angulo), 0.5), 0, F.empuxoMax);
    }

    s.empuxo += ((empuxo - s.empuxo) / F.atrasoMotor) * DT;
    if (s.situacao === 'caindo') s.angulo += s.giro * DT;
    if (s.situacao === 'voando') {
      s.giro += (F.atitudeP * (anguloDesejado - s.angulo) - F.atitudeD * s.giro) * DT;
      s.angulo += s.giro * DT;
    }
    if (s.situacao === 'no chao') return;

    s.vx += (s.empuxo * Math.sin(s.angulo) + F.arrasto * (s.vento - s.vx)) * DT;
    s.vy += (s.empuxo * Math.cos(s.angulo) - G + F.arrasto * (ventoY - s.vy)) * DT;
    s.x += s.vx * DT;
    s.y += s.vy * DT;

    if (s.y <= MUNDO.chao) {
      Object.assign(s, { y: MUNDO.chao, vx: 0, vy: 0, giro: 0, empuxo: 0, situacao: 'no chao' });
      return;
    }
    // bater na borda do quadro corta os motores
    const { meiaLargura, teto } = drone.limites;
    if (Math.abs(s.x) > meiaLargura || s.y > teto) {
      if (s.situacao === 'voando') s.giro = s.x > 0 ? -5 : 5;
      s.situacao = 'caindo';
      if (Math.abs(s.x) > meiaLargura) { s.x = Math.sign(s.x) * meiaLargura; s.vx *= -0.25; }
      if (s.y > teto) { s.y = teto; s.vy *= -0.25; }
    }
  }

  drone.decola();
  return drone;
}
