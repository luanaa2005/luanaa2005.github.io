// Aranha da capa: pende da teia, segue o cursor e lança teia onde a pessoa clica ou toca.
import { criaCiclo, menosMovimento } from './ciclo.js';
import { aoTrocar } from './idioma.js';

const ceu = document.getElementById('ceu');
const cena = document.getElementById('cena');
const aranha = document.getElementById('aranha');
const fio = document.getElementById('fio');
const pupilas = document.getElementById('pupilas');
const satelite = document.getElementById('satelite');
const disparos = document.getElementById('disparos');
const selo = document.querySelector('.selo');
const nome = document.querySelector('.nome-1');
const areas = document.querySelector('.areas');
const cidade = document.querySelector('.ceu-cidade');
const botao = document.getElementById('aranha-botao');

const SVG = 'http://www.w3.org/2000/svg';
const MAX_DISPAROS = 4;
const GRAVIDADE = 26;

const corpo = { angulo: 0, giro: 0, fio: 0, sobe: 0 };
const alvoSat = { x: 0, y: 0 };
let ancora = 0;
let fioRepouso = 0;
let escala = 1;
let cursor = null;
let presos = []; // fios lançados que ainda saem da aranha

const limita = (v, min, max) => Math.min(max, Math.max(min, v));
const posicao = () => ({
  x: ancora + Math.sin(corpo.angulo) * corpo.fio,
  y: Math.cos(corpo.angulo) * corpo.fio,
});

function mede() {
  const { clientWidth: w, clientHeight: h } = ceu;
  if (!w) return; // oculta no modo recrutador
  const estreita = w < 680;
  escala = estreita ? 0.74 : limita(w / 1250, 0.85, 1.25);
  ancora = w * (estreita ? 0.83 : 0.845);

  // céu livre entre o texto e a cidade
  const topo = ceu.getBoundingClientRect().top + ceu.clientTop;
  const fimTexto = areas.getBoundingClientRect().bottom - topo;
  const livre = cidade.getBoundingClientRect().top - topo - fimTexto;
  let escalaSat = escala;
  if (w >= 1000) {
    const fimNome = nome.getBoundingClientRect().right - ceu.getBoundingClientRect().left;
    alvoSat.x = Math.max(w * 0.665, fimNome + 124 * escala);
    alvoSat.y = h * 0.17;
    fioRepouso = h * 0.44;
  } else {
    const cabe = livre > 300;
    escalaSat = cabe ? escala : 0.42;
    alvoSat.x = w * (cabe ? 0.42 : 0.84);
    alvoSat.y = cabe ? fimTexto + livre * 0.24 : 46;
    fioRepouso = fimTexto + Math.max(livre * 0.52, 78);
  }
  // o selo nunca cobre a aranha parada
  const caixa = selo.getBoundingClientRect();
  const x = ancora + ceu.getBoundingClientRect().left;
  if (caixa.left < x + 50 * escala && caixa.right > x - 50 * escala) {
    fioRepouso = Math.min(fioRepouso, caixa.top - topo - 44 * escala);
  }
  satelite.setAttribute('transform', `translate(${alvoSat.x} ${alvoSat.y}) scale(${escalaSat})`);
  corpo.fio = fioRepouso;
  desenha();
}

function desenha() {
  const { x, y } = posicao();
  const topo = 46 * escala;
  fio.setAttribute('d', `M${ancora} 0L${x} ${y - topo + 8}`);
  aranha.setAttribute('transform', `translate(${x} ${y}) rotate(${-corpo.angulo * 57.3}) scale(${escala})`);
  botao.style.transform = `translate(${x}px, ${y}px)`;
  for (const p of presos) p.linha.setAttribute('d', `M${x} ${y}L${p.x} ${p.y}`);
  const olha = cursor ?? alvoSat;
  const d = Math.hypot(olha.x - x, olha.y - y) || 1;
  pupilas.setAttribute('transform', `translate(${((olha.x - x) / d) * 2.6} ${((olha.y - y) / d) * 2.6})`);
}

function anima(passou, agora) {
  const dt = Math.min(passou, 1 / 30);

  let puxao = Math.sin(agora / 1900) * 0.35;
  let alvoFio = fioRepouso;
  if (cursor) {
    puxao = limita((cursor.x - ancora) / ceu.clientWidth, -1, 0.5) * 9;
    alvoFio = limita(cursor.y, fioRepouso * 0.62, Math.min(fioRepouso * 1.25, ceu.clientHeight - 90));
  }
  corpo.giro += (-GRAVIDADE * Math.sin(corpo.angulo) + puxao - 2.4 * corpo.giro) * dt;
  corpo.angulo += corpo.giro * dt;
  corpo.sobe += (18 * (alvoFio - corpo.fio) - 7 * corpo.sobe) * dt;
  corpo.fio += corpo.sobe * dt;

  desenha();
}

function elemento(nome, atributos, pai) {
  const e = document.createElementNS(SVG, nome);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  pai.append(e);
  return e;
}

function desenhoTeia(raio) {
  const n = 8;
  const giro = Math.random() * 0.7;
  const p = (r, i) => {
    const a = (i / n) * Math.PI * 2 + giro;
    return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  };
  let d = '';
  for (let i = 0; i < n; i++) d += `M0 0L${p(raio * (i % 2 ? 1 : 1.18), i)}`;
  for (const f of [0.36, 0.64, 0.92]) {
    d += `M${p(raio * f, 0)}`;
    for (let i = 0; i < n; i++) d += `Q${p(raio * f * 0.8, i + 0.5)} ${p(raio * f, i + 1)}`;
  }
  return d;
}

function estrela(n, fora, dentro) {
  return Array.from({ length: n * 2 }, (_, i) => {
    const r = (i % 2 ? dentro : fora) * (0.92 + Math.random() * 0.16);
    const a = (i / (n * 2)) * Math.PI * 2;
    return `${(Math.cos(a) * r).toFixed(0)},${(Math.sin(a) * r * 0.62).toFixed(0)}`;
  }).join(' ');
}

function lanca(x, y) {
  while (disparos.childElementCount >= MAX_DISPAROS) disparos.firstElementChild.remove();
  const de = posicao();
  const grupo = elemento('g', {}, disparos);
  const linha = elemento('path', { d: `M${de.x} ${de.y}L${x} ${y}`, stroke: '#F4F1E8', 'stroke-width': 3.5, fill: 'none', pathLength: 1, 'stroke-dasharray': 1 }, grupo);
  presos = [...presos.slice(1 - MAX_DISPAROS), { linha, x, y }];
  const teia = elemento('g', { transform: `translate(${x} ${y})` }, grupo);
  const raio = 34 * escala + 6;
  const fios = elemento('g', { fill: 'none', 'stroke-linejoin': 'round' }, teia);
  const d = desenhoTeia(raio);
  elemento('path', { d, stroke: '#05070F', 'stroke-width': 6 }, fios);
  elemento('path', { d, stroke: '#F4F1E8', 'stroke-width': 2.2 }, fios);

  // o som fica entre a aranha e o alvo, sem sair do quadro
  const meio = {
    x: limita(de.x + (x - de.x) * 0.62, 84 * escala, ceu.clientWidth - 84 * escala),
    y: limita(de.y + (y - de.y) * 0.62 + 46 * escala, 56, ceu.clientHeight - 60),
  };
  const som = elemento('g', { transform: `translate(${meio.x} ${meio.y}) rotate(-9) scale(${escala})` }, grupo);
  const balao = elemento('g', {}, som);
  const pontos = estrela(13, 92, 66);
  elemento('polygon', { points: pontos, fill: '#05070F', transform: 'translate(5 6)' }, balao);
  elemento('polygon', { points: pontos, fill: '#E23636', stroke: '#05070F', 'stroke-width': 5, 'stroke-linejoin': 'round' }, balao);
  const texto = elemento('text', { 'text-anchor': 'middle', y: 13, fill: '#F4F1E8', stroke: '#05070F', 'stroke-width': 9, 'stroke-linejoin': 'round', 'paint-order': 'stroke', 'font-family': 'Lato, sans-serif', 'font-weight': 900, 'font-style': 'italic', 'font-size': 38 }, balao);
  texto.textContent = 'THWIP!';

  if (menosMovimento.matches) {
    setTimeout(() => grupo.remove(), 1600);
    return;
  }
  linha.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 110, easing: 'ease-out' });
  fios.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.15)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: 190, delay: 90, fill: 'backwards' });
  balao.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.6 }, { transform: 'scale(1)', opacity: 1 }], { duration: 230, delay: 40, fill: 'backwards' });
  som.animate([{ opacity: 1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], { duration: 1000, fill: 'forwards' });
  linha.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 900, fill: 'forwards' });
  grupo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, delay: 2600, fill: 'forwards' }).finished
    .then(() => { grupo.remove(); presos = presos.filter((p) => p.linha !== linha); }, () => {});
  corpo.giro += limita((x - de.x) / 260, -2.2, 2.2);
}

const local = (e) => {
  const r = cena.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
};

ceu.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') cursor = local(e); }, { passive: true });
ceu.addEventListener('pointerleave', () => { cursor = null; });
// "click" não dispara durante a rolagem por toque, então a página rola normalmente
ceu.addEventListener('click', (e) => {
  if (e.target.closest('a')) return;
  if (e.target.closest('button')) lanca(alvoSat.x, alvoSat.y);
  else {
    const p = local(e);
    lanca(p.x, p.y);
  }
});

new ResizeObserver(mede).observe(ceu);
document.fonts.ready.then(mede);
for (const svg of document.querySelectorAll('.ceu-cena')) svg.removeAttribute('hidden');
botao.hidden = false;
aoTrocar(mede); // o texto muda de tamanho
mede();
criaCiclo([ceu], anima);
