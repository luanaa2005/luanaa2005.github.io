// Interface do voo sobre Brasília. A física fica em nucleo/drone.js.
import { criaCiclo, menosMovimento, preparaTela } from './ciclo.js';
import { aoTrocar, numero, t } from './idioma.js';
import { GANHOS_PADRAO, GANHOS_RUINS, MUNDO, criarDrone } from './nucleo/drone.js';

const COR = { vermelho: '#E23636', azul: '#1F4FA3', claro: '#5C8FE8', papel: '#F4F1E8', tinta: '#05070F', grade: '#222A44', texto: '#AEB8D6' };
const JANELA = 12; // segundos no gráfico de erro
const PASSO = 0.01;
const AMOSTRA = 0.05;

const $ = (id) => document.getElementById(id);
const tela = $('drone-tela');
const ctx = tela.getContext('2d');
const grafico = $('drone-grafico');
const gtx = grafico.getContext('2d');
const situacao = $('drone-situacao');
const deslizantes = Object.fromEntries(['p', 'i', 'd'].map((k) => [k, $(`drone-${k}`)]));

const drone = criarDrone();
let erros = [];
let rastro = [];
let riscos = [];
let sobra = 0;
let desdeAmostra = 0;
let helice = 0;
let queda = null; // onde e quando bateu no chão
let estado = 'firme';
let candidato = { nome: 'firme', desde: 0 };

const noChao = () => drone.estado.situacao === 'no chao';
const saoPadrao = () => Object.entries(GANHOS_PADRAO).every(([k, v]) => drone.ganhos[k] === v);

// ---------- simulação ----------

function classifica() {
  const s = drone.estado.situacao;
  if (s === 'no chao') return 'chao';
  if (s === 'caindo') return 'caindo';
  const recente = Math.max(...erros.slice(-1.5 / AMOSTRA), 0);
  if (recente < 0.35) return 'firme';
  return recente < 1.2 ? 'corrigindo' : 'longe';
}

/** Só anuncia um estado que durou meio segundo, para o leitor de tela não tagarelar. */
function anunciaEstado(imediato = false) {
  const nome = classifica();
  if (nome !== candidato.nome) candidato = { nome, desde: drone.estado.t };
  const urgente = nome === 'caindo' || nome === 'chao';
  if (imediato || urgente || drone.estado.t - candidato.desde > 0.5) estado = nome;
  const texto = t(`d.${estado}`);
  if (situacao.textContent !== texto) situacao.textContent = texto;
}

function simula(segundos) {
  sobra += segundos;
  while (sobra >= PASSO) {
    sobra -= PASSO;
    const voava = !noChao();
    if (!voava) return;
    drone.avanca(PASSO);
    if (noChao()) {
      queda = { x: drone.estado.x, t: performance.now() };
      rotulos();
    }
    desdeAmostra += PASSO;
    if (desdeAmostra >= AMOSTRA) {
      desdeAmostra = 0;
      erros.push(drone.erro);
      rastro.push({ x: drone.estado.x, y: drone.estado.y });
      if (erros.length > JANELA / AMOSTRA) erros.shift();
      if (rastro.length > 60) rastro.shift();
    }
  }
}

function decola() {
  drone.decola();
  erros = [];
  rastro = [];
  queda = null;
  sobra = 0;
  estado = 'firme';
  candidato = { nome: 'firme', desde: 0 };
  rotulos();
}

/** Sem movimento contínuo: calcula 12 s de voo, com rajada no segundo 4, e mostra o trajeto inteiro. */
function vooParado() {
  ajustaLimites();
  decola();
  for (let k = 0; k < JANELA / AMOSTRA; k++) {
    if (k === 4 / AMOSTRA) drone.rajada();
    drone.avanca(AMOSTRA);
    erros.push(drone.erro);
    rastro.push({ x: drone.estado.x, y: drone.estado.y });
    if (noChao()) { queda = { x: drone.estado.x, t: performance.now() }; break; }
  }
  anunciaEstado(true);
  rotulos();
  desenha();
}

// ---------- desenho ----------

let escala = 50; // pixels por metro
let centro = 0;
let base = 0;
const X = (x) => centro + x * escala;
const Y = (y) => base - y * escala;

function ajustaLimites() {
  const w = tela.clientWidth;
  const h = tela.clientHeight;
  if (!w) return;
  escala = h / (MUNDO.teto + 0.7);
  centro = w / 2;
  base = h - 8;
  drone.limites.meiaLargura = Math.min(MUNDO.meiaLargura, w / 2 / escala - 0.75);
}

function estouro(c, x, y, texto, raio) {
  c.save();
  c.translate(x, y);
  c.rotate(-0.14);
  const forma = () => {
    c.beginPath();
    for (let i = 0; i < 24; i++) {
      const r = raio * (i % 2 ? 0.72 : 1 + (i % 3) * 0.07);
      const a = (i / 24) * Math.PI * 2;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.62);
    }
    c.closePath();
  };
  c.fillStyle = COR.tinta;
  c.translate(4, 5);
  forma();
  c.fill();
  c.translate(-4, -5);
  forma();
  c.fillStyle = COR.vermelho;
  c.strokeStyle = COR.tinta;
  c.lineWidth = 5;
  c.lineJoin = 'round';
  c.fill();
  c.stroke();
  c.font = `italic 900 ${Math.round(raio * 0.44)}px Lato, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 8;
  c.strokeText(texto, 0, 1);
  c.fillStyle = COR.papel;
  c.fillText(texto, 0, 1);
  c.restore();
}

function desenhaAlvo() {
  const x = X(MUNDO.alvo.x);
  const y = Y(MUNDO.alvo.y);
  ctx.strokeStyle = COR.papel;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.arc(x, y, escala * 0.95, 0, 7);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ctx.moveTo(x + dx * escala * 0.82, y + dy * escala * 0.82);
    ctx.lineTo(x + dx * escala * 1.12, y + dy * escala * 1.12);
  }
  ctx.stroke();
}

function desenhaVento(w, h, dt) {
  const v = drone.estado.vento;
  if (!riscos.length) riscos = Array.from({ length: 16 }, () => ({ x: Math.random(), y: Math.random() * 0.8, f: 0.6 + Math.random() * 0.8 }));
  ctx.strokeStyle = COR.claro;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const r of riscos) {
    r.x += (v * escala * 0.8 * r.f * dt) / w;
    if (r.x > 1.1) { r.x = -0.1; r.y = Math.random() * 0.8; }
    if (r.x < -0.1) r.x = 1.1;
    const tam = 6 + v * 7 * r.f;
    ctx.moveTo(r.x * w, r.y * h);
    ctx.lineTo(r.x * w - tam, r.y * h);
  }
  ctx.stroke();
}

function desenhaDrone(dt) {
  const s = drone.estado;
  const e = Math.max(escala, 42) / 50;
  if (s.situacao === 'voando') helice += dt * 34;
  ctx.save();
  ctx.translate(X(s.x), Y(s.y) - (noChao() ? 8 : 0));
  ctx.rotate(s.angulo);
  ctx.scale(e, e);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const risca = (cor, largura, ...pontos) => {
    ctx.strokeStyle = cor;
    ctx.lineWidth = largura;
    ctx.beginPath();
    pontos.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  for (const lado of [-1, 1]) {
    risca(COR.tinta, 13, [lado * 8, 0], [lado * 42, -7]);
    risca(COR.claro, 6, [lado * 8, 0], [lado * 42, -7]);
    risca(COR.tinta, 9, [lado * 12, 6], [lado * 20, 20], [lado * 27, 20]);
    risca(COR.papel, 3.5, [lado * 12, 6], [lado * 20, 20], [lado * 27, 20]);
    risca(COR.tinta, 12, [lado * 42, -7], [lado * 42, -16]);
    const meia = 24 * Math.max(Math.abs(Math.cos(helice + lado)), 0.3);
    risca(COR.tinta, 9, [lado * 42 - meia, -18], [lado * 42 + meia, -18]);
    risca(COR.papel, 4, [lado * 42 - meia, -18], [lado * 42 + meia, -18]);
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, 23, 15, 0, 0, 7);
  ctx.fillStyle = COR.vermelho;
  ctx.strokeStyle = COR.tinta;
  ctx.lineWidth = 5;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 2, 7.5, 0, 7);
  ctx.fillStyle = COR.papel;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(2.5, 2, 2.6, 0, 7);
  ctx.fillStyle = COR.tinta;
  ctx.fill();
  ctx.restore();
}

function desenha(dt = 0) {
  const { w, h } = preparaTela(tela, ctx);
  if (!w) return;
  ctx.clearRect(0, 0, w, h);
  desenhaVento(w, h, dt);
  desenhaAlvo();
  ctx.fillStyle = COR.vermelho;
  rastro.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(X(p.x), Y(p.y), 1 + (i / rastro.length) * 3, 0, 7);
    ctx.fill();
  });
  desenhaDrone(dt);

  ctx.font = '600 15px Jost, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COR.papel;
  ctx.fillText(t('d.vento', { v: numero(Math.max(drone.estado.vento, 0), 1) }), 16, 28);

  const raio = Math.min(76, w * 0.17);
  if (drone.estado.t < drone.estado.rajadaAte) estouro(ctx, raio + 14, h * 0.3, 'VUSH!', raio);
  if (queda && (menosMovimento.matches || performance.now() - queda.t < 1500)) {
    const meio = Math.min(Math.max(X(queda.x), raio + 8), w - raio - 8);
    estouro(ctx, meio, base - 70, 'PAF!', raio);
  }
  desenhaErro();
}

function desenhaErro() {
  $('drone-erro').textContent = `${numero(drone.erro, 2)} m`;
  const { w, h } = preparaTela(grafico, gtx);
  if (!w) return;
  gtx.clearRect(0, 0, w, h);
  const teto = Math.max(1, Math.ceil(Math.max(...erros, 0)));
  const y = (v) => h - 8 - (v / teto) * (h - 22);
  gtx.font = '600 14px Jost, sans-serif';
  gtx.textAlign = 'right';
  gtx.textBaseline = 'middle';
  gtx.lineWidth = 1;
  for (const v of [0, teto / 2, teto]) {
    gtx.strokeStyle = COR.grade;
    gtx.beginPath();
    gtx.moveTo(42, y(v));
    gtx.lineTo(w, y(v));
    gtx.stroke();
    gtx.fillStyle = COR.texto;
    gtx.fillText(numero(v, 1), 34, y(v));
  }
  if (!erros.length) return;
  const n = JANELA / AMOSTRA;
  gtx.strokeStyle = COR.vermelho;
  gtx.lineWidth = 4;
  gtx.lineJoin = 'round';
  gtx.beginPath();
  erros.forEach((v, i) => gtx.lineTo(42 + ((n - erros.length + i) / (n - 1)) * (w - 45), y(v)));
  gtx.stroke();
}

// ---------- controles ----------

function rotulos() {
  for (const [k, e] of Object.entries(deslizantes)) $(`drone-${k}-valor`).textContent = numero(Number(e.value), 1);
  const parado = menosMovimento.matches;
  $('drone-rajada').textContent = t(parado ? 'd.simular' : noChao() ? 'd.decolar' : 'd.rajada');
  $('drone-ganhos').textContent = t(saoPadrao() ? 'd.estragar' : 'd.padrao');
  $('drone-pausa').textContent = t(ciclo.pausado ? 'continuar' : 'pausar');
  $('drone-pausa').hidden = parado;
}

function retoma() {
  if (menosMovimento.matches) vooParado();
  else if (ciclo.pausado) ciclo.pausado = false;
  rotulos();
}

for (const [k, e] of Object.entries(deslizantes)) {
  e.addEventListener('input', () => {
    drone.ganhos[k] = Number(e.value);
    if (menosMovimento.matches) vooParado();
    else rotulos();
  });
}

$('drone-rajada').addEventListener('click', () => {
  if (noChao()) decola();
  else drone.rajada();
  retoma();
});

$('drone-ganhos').addEventListener('click', () => {
  const novos = saoPadrao() ? GANHOS_RUINS : GANHOS_PADRAO;
  Object.assign(drone.ganhos, novos);
  for (const [k, e] of Object.entries(deslizantes)) e.value = novos[k];
  if (drone.estado.situacao !== 'voando') decola();
  retoma();
});

$('drone-pausa').addEventListener('click', () => {
  ciclo.pausado = !ciclo.pausado;
  rotulos();
});

function anima(dt) {
  simula(dt);
  anunciaEstado();
  desenha(dt);
}

const ciclo = criaCiclo([$('drone-visor'), grafico], anima, { limiar: 0.1 });
const refaz = () => { if (menosMovimento.matches) vooParado(); else { ajustaLimites(); desenha(); } };
new ResizeObserver(refaz).observe(tela);
new ResizeObserver(() => desenha()).observe(grafico);
document.fonts.ready.then(() => desenha());
menosMovimento.addEventListener('change', () => { rotulos(); refaz(); });
aoTrocar(() => { rotulos(); anunciaEstado(); desenha(); });
