// Copiar e-mail, salvar em PDF, entrada dos quadros e easter eggs.
import { menosMovimento } from './ciclo.js';
import { t } from './idioma.js';

const $ = (id) => document.getElementById(id);
const EMAIL = 'luana.comfort@gmail.com';

// ---------- contato e currículo ----------
$('copiar').addEventListener('click', async () => {
  const aviso = $('copiar-aviso');
  try {
    await navigator.clipboard.writeText(EMAIL);
    aviso.textContent = t('copiado');
  } catch {
    getSelection().selectAllChildren($('copiar').previousElementSibling);
    aviso.textContent = t('naoCopiado');
  }
});
$('imprimir').addEventListener('click', () => print());

// ---------- entrada dos quadros: só deslocamento, o texto nunca some ----------
if (!menosMovimento.matches) {
  const chega = new IntersectionObserver((entradas) => {
    for (const e of entradas) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('chegou');
      chega.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const q of document.querySelectorAll('.folha, .titulo, .demo > *, .cena-exp, .ficha-quadros > *')) {
    if (q.getBoundingClientRect().top > innerHeight) chega.observe(q);
  }
}

// ---------- traje simbionte ----------
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
const recado = $('recado');
let acertos = 0;
let some = 0;

function trocaTraje() {
  const vestiu = document.documentElement.classList.toggle('simbionte');
  recado.hidden = false;
  recado.textContent = t(vestiu ? 'simbionte' : 'semSimbionte');
  clearTimeout(some);
  some = setTimeout(() => { recado.hidden = true; }, 5000);
}

addEventListener('keydown', (e) => {
  const tecla = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (tecla === KONAMI[acertos]) acertos += 1;
  else if (!(tecla === 'ArrowUp' && acertos === 2)) acertos = tecla === KONAMI[0] ? 1 : 0;
  if (acertos === KONAMI.length) {
    acertos = 0;
    trocaTraje();
  }
});

// no celular: cinco toques seguidos no mascote do sentido aranha
let toques = [];
$('kalman-mascote').addEventListener('click', (e) => {
  toques = [...toques.filter((q) => e.timeStamp - q < 2500), e.timeStamp];
  if (toques.length < 5) return;
  toques = [];
  trocaTraje();
});

setTimeout(() => console.log(`%c${t('console')}`, 'font: 700 14px/1.5 sans-serif'));
