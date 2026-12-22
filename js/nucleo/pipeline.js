// Pipeline didático sobre bytes de verdade, sem acesso ao DOM.
// Etapas: ingestão → validação → transformação → publicação.

export const ETAPAS = Object.freeze(['ingestao', 'validacao', 'transformacao', 'publicacao']);
export const DEFEITOS = Object.freeze(['nenhum', 'bom', 'zip', 'schema']);
export const CONTRATO = Object.freeze(['acao', 'uf', 'valor']);

// dados fictícios; o lote 42 é proposital
export const NOME_LOTE = 'lote_42.zip';
const NOME_CSV = 'lote_42.csv';
const LINHAS = [
  ['Ação A', 'DF', '1.250,50'],
  ['Ação B', 'BA', '980,00'],
  ['Ação A', 'DF', '1.250,50'], // repetida, sai na transformação
  ['Ação A', 'MA', '2.100,25'],
];
const BOM = [0xef, 0xbb, 0xbf];

export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** ZIP de um arquivo só, sem compressão (método 0), com cabeçalhos completos. */
export function criarZip(nome, dados) {
  const nomeBytes = new TextEncoder().encode(nome);
  const crc = crc32(dados);
  const comum = (v) => {
    v.push(20, 0, 0, 8, 0, 0, 0, 0, 0, 0); // versão, UTF-8, sem compressão, data zerada
    for (const n of [crc, dados.length, dados.length]) for (let i = 0; i < 4; i++) v.push((n >>> (8 * i)) & 255);
    v.push(nomeBytes.length, 0, 0, 0);
    return v;
  };
  const le32 = (n) => [0, 8, 16, 24].map((s) => (n >>> s) & 255);
  const local = [...comum([0x50, 0x4b, 3, 4]), ...nomeBytes];
  const central = [...comum([0x50, 0x4b, 1, 2, 20, 0]), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...le32(0), ...nomeBytes];
  const inicioCentral = local.length + dados.length;
  const fim = [0x50, 0x4b, 5, 6, 0, 0, 0, 0, 1, 0, 1, 0, ...le32(central.length), ...le32(inicioCentral), 0, 0];
  return Uint8Array.from([...local, ...dados, ...central, ...fim]);
}

export function abrirZip(zip) {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  if (zip.length < 30 || v.getUint32(0, true) !== 0x04034b50) return { ok: false, motivo: 'assinatura' };
  const esperado = v.getUint32(14, true);
  const inicio = 30 + v.getUint16(26, true) + v.getUint16(28, true);
  const dados = zip.slice(inicio, inicio + v.getUint32(18, true));
  const obtido = crc32(dados);
  return { ok: obtido === esperado, motivo: obtido === esperado ? null : 'crc', dados, esperado, obtido };
}

/** Monta o arquivo de entrada e aplica o defeito pedido nos bytes. */
export function criarArquivo(defeito = 'nenhum') {
  if (!DEFEITOS.includes(defeito)) throw new RangeError(`defeito desconhecido: ${defeito}`);
  const cabecalho = defeito === 'schema' ? ['acao', 'estado', 'valor'] : CONTRATO;
  const texto = [cabecalho, ...LINHAS].map((l) => l.join(';')).join('\r\n');
  const csv = [...new TextEncoder().encode(texto)];
  const zip = criarZip(NOME_CSV, Uint8Array.from(defeito === 'bom' ? [...BOM, ...csv] : csv));
  if (defeito === 'zip') zip[30 + NOME_CSV.length + 20] ^= 0xff; // um byte estragado basta
  return zip;
}

function ingestao(zip) {
  const pacote = abrirZip(zip);
  if (!pacote.ok) {
    return { situacao: 'quarentena', codigo: 'zip', esperado: pacote.esperado, obtido: pacote.obtido };
  }
  const temBom = BOM.every((b, i) => pacote.dados[i] === b);
  // ignoreBOM mantém a marca no texto: aqui a remoção é explícita
  const texto = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(pacote.dados.slice(temBom ? 3 : 0));
  return { situacao: temBom ? 'corrigido' : 'ok', codigo: temBom ? 'bom' : 'ingerido', bytes: pacote.dados.length, saida: texto };
}

function validacao(texto) {
  const [cabecalho, ...linhas] = texto.split(/\r?\n/).filter(Boolean).map((l) => l.split(';'));
  const faltam = CONTRATO.filter((c) => !cabecalho.includes(c));
  const sobram = cabecalho.filter((c) => !CONTRATO.includes(c));
  if (faltam.length || sobram.length) return { situacao: 'quarentena', codigo: 'schema', faltam, sobram };
  const registros = linhas.map((l) => Object.fromEntries(cabecalho.map((c, i) => [c, l[i]])));
  return { situacao: 'ok', codigo: 'validado', linhas: registros.length, saida: registros };
}

function transformacao(registros) {
  const vistos = new Set();
  const limpos = [];
  for (const r of registros) {
    const chave = JSON.stringify(r);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    limpos.push({ ...r, valor: Number(r.valor.replaceAll('.', '').replace(',', '.')) });
  }
  return { situacao: 'ok', codigo: 'transformado', repetidas: registros.length - limpos.length, saida: limpos };
}

function publicacao(registros) {
  const total = registros.reduce((s, r) => s + Math.round(r.valor * 100), 0) / 100;
  return { situacao: 'ok', codigo: 'publicado', linhas: registros.length, total, saida: registros };
}

const FUNCOES = { ingestao, validacao, transformacao, publicacao };

/** Roda até o fim ou até a primeira quarentena. Devolve um relatório por etapa executada. */
export function processar(zip) {
  const passos = [];
  let dado = zip;
  for (const etapa of ETAPAS) {
    const { saida, ...resumo } = FUNCOES[etapa](dado);
    passos.push({ etapa, ...resumo });
    if (resumo.situacao === 'quarentena') return { publicado: null, passos };
    dado = saida;
  }
  return { publicado: dado, passos };
}
