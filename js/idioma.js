// Idioma da página. O português mora no HTML; o inglês, em textos.js.
import { EN, DINAMICOS } from './textos.js';

const CHAVE = 'idioma';
const raiz = document.documentElement;
const ouvintes = new Set();
let atual = 'pt';

const meta = (s) => document.querySelector(s);
const nos = [...document.querySelectorAll('[data-t]')].map((e) => ({ e, chave: e.dataset.t, pt: e.innerHTML }));
const atributos = [...document.querySelectorAll('[data-t-attr]')].map((e) => {
  const [nome, chave] = e.dataset.tAttr.split(':');
  return { e, nome, chave, pt: e.getAttribute(nome) };
});
const cabeca = { titulo: document.title, descricao: meta('meta[name=description]').content };

export const idioma = () => atual;

/** Texto gerado pelo JavaScript, com {variáveis}. */
export const t = (chave, vars = {}) =>
  DINAMICOS[atual][chave].replace(/\{(\w+)\}/g, (_, v) => vars[v]);

export const numero = (v, casas) =>
  v.toLocaleString(atual === 'pt' ? 'pt-BR' : 'en-US', { minimumFractionDigits: casas, maximumFractionDigits: casas });

export const aoTrocar = (f) => ouvintes.add(f);

function aplica(novo) {
  atual = novo;
  const en = novo === 'en';
  raiz.lang = en ? 'en' : 'pt-BR';
  document.title = en ? EN['meta.titulo'] : cabeca.titulo;
  meta('meta[name=description]').content = en ? EN['meta.descricao'] : cabeca.descricao;
  for (const { e, chave, pt } of nos) {
    e.innerHTML = en ? EN[chave] : pt;
    if (e.dataset.texto) e.dataset.texto = e.textContent;
  }
  for (const { e, nome, chave, pt } of atributos) e.setAttribute(nome, en ? EN[chave] : pt);
  for (const b of document.querySelectorAll('.botao-idioma')) {
    b.textContent = en ? 'PT' : 'EN';
    b.lang = en ? 'pt-BR' : 'en';
    b.setAttribute('aria-label', en ? 'PT, mudar para português' : 'EN, switch to English');
  }
  for (const f of ouvintes) f();
}

export function iniciaIdioma() {
  for (const b of document.querySelectorAll('.botao-idioma')) {
    b.addEventListener('click', () => {
      aplica(atual === 'pt' ? 'en' : 'pt');
      try { localStorage.setItem(CHAVE, atual); } catch { /* navegação privada: só não lembra */ }
    });
  }
  let salvo = null;
  try { salvo = localStorage.getItem(CHAVE); } catch { /* idem */ }
  aplica(salvo === 'en' ? 'en' : 'pt');
}
