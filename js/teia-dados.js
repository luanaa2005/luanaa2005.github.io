// Interface da teia de dados. As etapas ficam em nucleo/pipeline.js.
import { menosMovimento } from './ciclo.js';
import { aoTrocar, numero, t } from './idioma.js';
import { NOME_LOTE, criarArquivo, processar } from './nucleo/pipeline.js';

const quadro = document.getElementById('teia-quadro');
const fios = document.getElementById('teia-fios');
const pacote = document.getElementById('pacote');
const titulo = document.getElementById('publicado-titulo');
const tabela = document.getElementById('publicado-tabela');
const botoes = [...document.querySelectorAll('[data-defeito]')];
const nos = Object.fromEntries([...document.querySelectorAll('.no')].map((n) => [n.dataset.etapa, n]));

let rodada = 0;
let mostrados = []; // passos já revelados, para refazer o texto ao trocar de idioma
let resultado = null;

pacote.firstElementChild.textContent = NOME_LOTE;

const hex = (n) => `0x${n.toString(16).toUpperCase().padStart(8, '0')}`;
const espera = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

function descreve(p) {
  const vars = { ...p };
  if (p.codigo === 'zip') Object.assign(vars, { esperado: hex(p.esperado), obtido: hex(p.obtido) });
  if (p.codigo === 'schema') Object.assign(vars, { faltam: p.faltam.join(', '), sobram: p.sobram.join(', ') });
  return t(`r.${p.codigo}`, vars);
}

function mostraFim() {
  if (!resultado) {
    titulo.textContent = t(rodada ? 't.andando' : 't.vazio');
    tabela.hidden = true;
    return;
  }
  const { publicado, passos } = resultado;
  const fim = passos.at(-1);
  tabela.hidden = !publicado;
  if (!publicado) {
    titulo.textContent = t('t.barrado', { etapa: nos[fim.etapa].querySelector('h4').textContent.toLowerCase() });
    return;
  }
  titulo.textContent = t('t.publicado', { linhas: fim.linhas, total: numero(fim.total, 2) });
  tabela.tBodies[0].replaceChildren(...publicado.map((r) => {
    const linha = document.createElement('tr');
    for (const v of [r.acao, r.uf, numero(r.valor, 2)]) linha.insertCell().textContent = v;
    return linha;
  }));
}

function escreve() {
  for (const p of mostrados) nos[p.etapa].querySelector('.no-resultado').textContent = descreve(p);
  mostraFim();
}

const centro = (etapa) => {
  const a = nos[etapa].querySelector('.no-teia').getBoundingClientRect();
  const b = quadro.getBoundingClientRect();
  return { x: a.left - b.left - quadro.clientLeft + a.width / 2, y: a.top - b.top - quadro.clientTop + a.height / 2 };
};

function teceFios() {
  const pontos = Object.keys(nos).map(centro);
  fios.setAttribute('viewBox', `0 0 ${quadro.clientWidth} ${quadro.clientHeight}`);
  let d = '';
  for (let i = 0; i < pontos.length - 1; i++) {
    const [a, b] = [pontos[i], pontos[i + 1]];
    const comprimento = Math.hypot(b.x - a.x, b.y - a.y);
    const n = { x: -(b.y - a.y) / comprimento, y: (b.x - a.x) / comprimento };
    const barriga = Math.min(comprimento * 0.09, 26);
    const ponto = (lado, f) => {
      const c = 4 * f * (1 - f) * barriga + 7;
      return `${(a.x + (b.x - a.x) * f + n.x * lado * c).toFixed(1)} ${(a.y + (b.y - a.y) * f + n.y * lado * c).toFixed(1)}`;
    };
    for (const lado of [-1, 0, 1]) {
      d += `M${ponto(lado, 0)}`;
      for (let k = 1; k <= 12; k++) d += `L${lado ? ponto(lado, k / 12) : `${(a.x + ((b.x - a.x) * k) / 12).toFixed(1)} ${(a.y + ((b.y - a.y) * k) / 12).toFixed(1)}`}`;
    }
    const travas = Math.round(comprimento / 34);
    for (let k = 1; k < travas; k++) d += `M${ponto(-1, k / travas)}L${ponto(1, k / travas)}`;
  }
  fios.innerHTML = `<path d="${d}"/>`;
}

function poePacote({ x, y }) {
  pacote.style.transform = `translate(${x}px, ${y}px)`;
}

async function envia(defeito) {
  const minha = ++rodada;
  resultado = null;
  mostrados = [];
  for (const n of Object.values(nos)) {
    n.classList.remove('ok', 'corrigido', 'quarentena');
    n.querySelector('.no-resultado').textContent = '';
  }
  for (const b of botoes) b.setAttribute('aria-pressed', String(b.dataset.defeito === defeito));
  mostraFim();

  const final = processar(criarArquivo(defeito));
  const parado = menosMovimento.matches;
  pacote.hidden = false;
  pacote.classList.remove('preso');
  let de = { x: -90, y: centro('ingestao').y };
  for (const p of final.passos) {
    const para = centro(p.etapa);
    if (!parado) {
      pacote.getAnimations().forEach((a) => a.cancel());
      const anda = pacote.animate(
        [{ transform: `translate(${de.x}px, ${de.y}px)` }, { transform: `translate(${para.x}px, ${para.y}px)` }],
        { duration: 520, easing: 'cubic-bezier(.5, 0, .3, 1)' },
      );
      poePacote(para);
      await anda.finished.catch(() => {});
      await espera(260);
      if (minha !== rodada) return;
    }
    poePacote(para);
    de = para;
    mostrados.push(p);
    nos[p.etapa].classList.add(p.situacao);
    nos[p.etapa].querySelector('.no-resultado').textContent = descreve(p);
    if (p.situacao === 'quarentena') pacote.classList.add('preso');
    if (!parado) await espera(p.situacao === 'ok' ? 240 : 700);
    if (minha !== rodada) return;
  }
  resultado = final;
  mostraFim();
  if (final.publicado) pacote.hidden = true;
}

for (const b of botoes) {
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => envia(b.dataset.defeito));
}

new ResizeObserver(() => {
  if (!quadro.clientWidth) return; // oculto no modo recrutador
  teceFios();
  const fim = mostrados.at(-1);
  if (fim) poePacote(centro(fim.etapa));
}).observe(quadro);
aoTrocar(escreve);
