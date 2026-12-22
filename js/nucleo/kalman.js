// Filtro de Kalman linear com medida escalar, sem acesso ao DOM.
// Estados: posição, velocidade e ponto de equilíbrio.
// Com só dois estados o modelo supõe equilíbrio em zero e erra o degrau.

export const PADRAO = Object.freeze({
  dt: 1 / 50,
  frequencia: 0.25,
  amplitude: 0.02,
  degrau: 0.5,
  ruido: 0.05,
  q: 1e-4,
  r: 1e-2,
});

/** Gerador pseudoaleatório com semente (mulberry32), uniforme em [0, 1). */
export function criarSorteio(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Amostra de uma normal padrão (Box-Muller). */
export function gaussiano(sorteio = Math.random) {
  const u = 1 - sorteio();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * sorteio());
}

export function matrizA3({ dt, frequencia } = PADRAO) {
  const w2 = (2 * Math.PI * frequencia) ** 2;
  return [
    [1, dt, 0],
    [-w2 * dt, 1, w2 * dt],
    [0, 0, 1],
  ];
}

/** Modelo sem o ponto de equilíbrio, mantido para comparação nos testes. */
export function matrizA2({ dt, frequencia } = PADRAO) {
  const w2 = (2 * Math.PI * frequencia) ** 2;
  return [
    [1, dt],
    [-w2 * dt, 1],
  ];
}

const multiplica = (A, B) =>
  A.map((linha) => B[0].map((_, j) => linha.reduce((s, v, k) => s + v * B[k][j], 0)));
const transposta = (A) => A[0].map((_, j) => A.map((linha) => linha[j]));

/** Filtro com H = [1, 0, ...], Q = q·I e R = r. */
export function criarKalman({ A = matrizA3(), q = PADRAO.q, r = PADRAO.r, inicial = 0 } = {}) {
  const n = A.length;
  const At = transposta(A);
  let x = Array.from({ length: n }, (_, i) => (i === 1 ? 0 : inicial));
  let P = A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0)));

  return {
    get estado() { return [...x]; },
    /** Prediz, corrige com a medida z e devolve estimativa, inovação e seu desvio previsto. */
    passo(z) {
      x = A.map((linha) => linha.reduce((s, v, k) => s + v * x[k], 0));
      P = multiplica(multiplica(A, P), At);
      for (let i = 0; i < n; i++) P[i][i] += q;

      const S = P[0][0] + r;
      const K = P.map((linha) => linha[0] / S);
      const inovacao = z - x[0];
      x = x.map((v, i) => v + K[i] * inovacao);
      const topo = [...P[0]];
      P = P.map((linha, i) => linha.map((v, j) => v - K[i] * topo[j]));
      return { estimativa: x[0], inovacao, desvio: Math.sqrt(S) };
    },
  };
}

/** Bancada fictícia: oscilação própria somada ao degrau do propulsor e ao ruído do sensor. */
export function criarBancada({ sorteio = Math.random, ...opcoes } = {}) {
  const cfg = { ...PADRAO, ...opcoes };
  let k = 0;
  return {
    ligado: false,
    ruido: cfg.ruido,
    passo() {
      const t = k * cfg.dt;
      k += 1;
      const oscilacao = cfg.amplitude * Math.sin(2 * Math.PI * cfg.frequencia * t);
      const real = (this.ligado ? cfg.degrau : 0) + oscilacao;
      return { t, real, medida: real + this.ruido * gaussiano(sorteio) };
    },
  };
}

export function rms(erros) {
  return erros.length ? Math.sqrt(erros.reduce((s, e) => s + e * e, 0) / erros.length) : 0;
}
