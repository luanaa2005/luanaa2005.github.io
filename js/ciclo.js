// Laço de animação compartilhado: só roda com algum dos alvos na tela, a aba visível,
// sem pausa manual e sem a preferência por menos movimento.
export const menosMovimento = matchMedia('(prefers-reduced-motion: reduce)');

export function criaCiclo(alvos, quadro, { limiar = 0, parado } = {}) {
  let id = 0;
  let antes = 0;
  const naTela = new Set();
  let pausado = false;

  const gira = (agora) => {
    id = requestAnimationFrame(gira);
    const dt = Math.min((agora - antes) / 1000, 0.1);
    antes = agora;
    quadro(dt, agora);
  };
  const atualiza = () => {
    const deve = naTela.size > 0 && !pausado && !document.hidden && !menosMovimento.matches;
    if (deve && !id) {
      antes = performance.now();
      id = requestAnimationFrame(gira);
    } else if (!deve && id) {
      cancelAnimationFrame(id);
      id = 0;
    }
  };
  const mudaPreferencia = () => { if (menosMovimento.matches) parado?.(); atualiza(); };

  const observa = new IntersectionObserver((entradas) => {
    for (const e of entradas) naTela[e.isIntersecting ? 'add' : 'delete'](e.target);
    atualiza();
  }, { threshold: limiar });
  for (const alvo of alvos) observa.observe(alvo);
  document.addEventListener('visibilitychange', atualiza);
  menosMovimento.addEventListener('change', mudaPreferencia);
  if (menosMovimento.matches) parado?.();

  return {
    get pausado() { return pausado; },
    set pausado(v) { pausado = v; atualiza(); },
    get rodando() { return id !== 0; },
  };
}

/** Ajusta o canvas à densidade da tela e devolve o tamanho em pixels de CSS. */
export function preparaTela(tela, ctx) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = tela.clientWidth;
  const h = tela.clientHeight;
  const largura = Math.round(w * dpr);
  const altura = Math.round(h * dpr);
  if (tela.width !== largura || tela.height !== altura) {
    tela.width = largura;
    tela.height = altura;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w, h };
}
