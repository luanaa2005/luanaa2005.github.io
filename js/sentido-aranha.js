// Interface da demonstração do Kalman. A matemática fica em nucleo/kalman.js.
import { criaCiclo, menosMovimento, preparaTela } from './ciclo.js';
import { aoTrocar, numero, t } from './idioma.js';
import { PADRAO, criarBancada, criarKalman, rms } from './nucleo/kalman.js';

const JANELA = 10; // segundos no gráfico
const PONTOS = JANELA / PADRAO.dt;
const PONTOS_RMS = 4 / PADRAO.dt;
const COR = { bruto: '#5C8FE8', real: '#F4F1E8', estimativa: '#E23636', grade: '#222A44', texto: '#AEB8D6', fundo: '#0B0D17' };

const $ = (id) => document.getElementById(id);
const tela = $('kalman-tela');
const ctx = tela.getContext('2d');
const propulsor = $('kalman-propulsor');
const chaveFiltro = $('kalman-filtro');
const ruido = $('kalman-ruido');
const pausa = $('kalman-pausa');

let bancada = criarBancada();
let filtro = criarKalman();
let pontos = [];
let escalaY = { min: -0.25, max: 0.75 };
let ligado = false;
let sobra = 0;
let ultimoPlacar = 0;
let alarme = 0;

function avanca() {
  const p = bancada.passo();
  if (chaveFiltro.checked) {
    filtro ??= criarKalman({ inicial: p.medida });
    const r = filtro.passo(p.medida);
    p.estimativa = r.estimativa;
    if (Math.abs(r.inovacao) > 3 * r.desvio) alarme = 0.7;
  }
  alarme = Math.max(0, alarme - PADRAO.dt);
  pontos.push(p);
  if (pontos.length > PONTOS) pontos.shift();
}

function placar() {
  const ultimos = pontos.slice(-PONTOS_RMS);
  const bruto = rms(ultimos.map((p) => p.medida - p.real));
  const filtrados = ultimos.filter((p) => p.estimativa !== undefined);
  const nota = $('rms-nota');
  $('rms-bruto').textContent = numero(bruto, 3);
  if (!chaveFiltro.checked || filtrados.length < 25) {
    $('rms-filtrado').textContent = '–';
    nota.textContent = chaveFiltro.checked ? t('k.juntando') : t('k.semFiltro');
    return;
  }
  const filtrado = rms(filtrados.map((p) => p.estimativa - p.real));
  $('rms-filtrado').textContent = numero(filtrado, 3);
  nota.textContent = filtrado < bruto
    ? t('k.menor', { n: numero(bruto / filtrado, 1) })
    : t('k.ajustando');
}

function desenha() {
  const { w, h } = preparaTela(tela, ctx);
  if (!w) return;
  ctx.fillStyle = COR.fundo;
  ctx.fillRect(0, 0, w, h);

  const esq = 44;
  const dir = w - 34;
  const topo = 14;
  const base = h - 14;
  const X = (i) => esq + ((PONTOS - pontos.length + i) / (PONTOS - 1)) * (dir - esq);
  const Y = (v) => base - ((v - escalaY.min) / (escalaY.max - escalaY.min)) * (base - topo);

  ctx.font = '600 14px Jost, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 1;
  for (let i = Math.ceil(escalaY.min * 4); i / 4 <= escalaY.max; i++) {
    const v = i / 4 || 0; // evita "-0"
    ctx.strokeStyle = COR.grade;
    ctx.beginPath();
    ctx.moveTo(esq, Y(v));
    ctx.lineTo(dir, Y(v));
    ctx.stroke();
    ctx.fillStyle = COR.texto;
    ctx.fillText(numero(v, 2), esq - 7, Y(v));
  }
  if (!pontos.length) return;

  ctx.fillStyle = COR.bruto;
  pontos.forEach((p, i) => ctx.fillRect(X(i) - 1.3, Y(p.medida) - 1.3, 2.6, 2.6));

  const curva = (campo) => {
    ctx.beginPath();
    let solta = true;
    pontos.forEach((p, i) => {
      if (p[campo] === undefined) { solta = true; return; }
      if (solta) ctx.moveTo(X(i), Y(p[campo]));
      else ctx.lineTo(X(i), Y(p[campo]));
      solta = false;
    });
    ctx.stroke();
  };
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COR.fundo;
  ctx.lineWidth = 8;
  curva('estimativa');
  ctx.strokeStyle = COR.estimativa;
  ctx.lineWidth = 4.5;
  curva('estimativa');
  ctx.strokeStyle = COR.real;
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  curva('real');
  ctx.setLineDash([]);

  $('kalman-mascote').classList.toggle('alerta', alarme > 0);
  const fim = pontos.at(-1);
  if (fim.estimativa !== undefined) {
    const x = X(pontos.length - 1);
    const y = Y(fim.estimativa);
    ctx.fillStyle = COR.estimativa;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, 7);
    ctx.fill();
    if (alarme > 0) sentido(x, y);
  }
}

/** Linhas em zigue-zague ao redor da estimativa quando a leitura foge do previsto. */
function sentido(x, y) {
  ctx.strokeStyle = COR.real;
  ctx.lineWidth = 3;
  for (const a of [-2.5, -1.95, -1.4, -0.85]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(18, -4);
    ctx.lineTo(23, 4);
    ctx.lineTo(28, -4);
    ctx.lineTo(33, 0);
    ctx.stroke();
    ctx.restore();
  }
}

function ajustaEscala(suavidade) {
  const folga = 0.08 + 3 * Number(ruido.value);
  escalaY.min += (-folga - escalaY.min) * suavidade;
  escalaY.max += (PADRAO.degrau + folga - escalaY.max) * suavidade;
}

function anima(dt, agora) {
  sobra += dt;
  while (sobra >= PADRAO.dt) {
    avanca();
    sobra -= PADRAO.dt;
  }
  ajustaEscala(0.08);
  desenha();
  if (agora - ultimoPlacar > 250) {
    placar();
    ultimoPlacar = agora;
  }
}

/** Sem movimento contínuo: calcula 10 s de uma vez, com o propulsor ligando no segundo 4. */
function quadroParado() {
  bancada = criarBancada({ ruido: Number(ruido.value) });
  filtro = null;
  pontos = [];
  for (let k = 0; k < PONTOS; k++) {
    bancada.ligado = ligado && k >= 4 / PADRAO.dt;
    avanca();
  }
  alarme = 0;
  ajustaEscala(1);
  desenha();
  placar();
}

const avisa = (texto) => { $('kalman-aviso').textContent = texto; };

propulsor.addEventListener('click', () => {
  ligado = !ligado;
  propulsor.classList.toggle('ligado', ligado);
  rotulos();
  bancada.ligado = ligado;
  avisa(t(ligado ? 'k.ligou' : 'k.desligou'));
  if (menosMovimento.matches) quadroParado();
  else if (ciclo.pausado) alternaPausa();
});

chaveFiltro.addEventListener('change', () => {
  if (!chaveFiltro.checked) filtro = null;
  avisa(t(chaveFiltro.checked ? 'k.filtroLigado' : 'k.filtroDesligado'));
  if (menosMovimento.matches) quadroParado();
  else if (ciclo.pausado) alternaPausa();
});

ruido.addEventListener('input', () => {
  bancada.ruido = Number(ruido.value);
  rotulos();
  if (menosMovimento.matches) quadroParado();
});

function rotulos() {
  propulsor.textContent = t(ligado ? 'k.desligar' : 'k.ligar');
  pausa.textContent = t(ciclo.pausado ? 'continuar' : 'pausar');
  pausa.hidden = menosMovimento.matches;
  $('kalman-ruido-valor').textContent = numero(Number(ruido.value), 2);
}

function alternaPausa() {
  ciclo.pausado = !ciclo.pausado;
  rotulos();
}
pausa.addEventListener('click', alternaPausa);

$('kalman-painel').hidden = false;
$('kalman-placar').hidden = false;
// parte com 10 s já calculados para o gráfico nunca aparecer vazio
bancada.ruido = Number(ruido.value);
for (let k = 0; k < PONTOS; k++) avanca();
ajustaEscala(1);
new ResizeObserver(desenha).observe(tela);
document.fonts.ready.then(desenha);
const ciclo = criaCiclo([$('visor'), $('kalman-placar')], anima, { limiar: 0.1, parado: quadroParado });
menosMovimento.addEventListener('change', rotulos);
aoTrocar(() => { rotulos(); placar(); desenha(); });
