import test from 'node:test';
import assert from 'node:assert/strict';
import { abrirZip, crc32, criarArquivo, criarZip, processar } from '../js/nucleo/pipeline.js';

const etapaDe = (r, situacao) => r.passos.find((p) => p.situacao === situacao)?.etapa;

test('CRC-32 confere com o vetor padrão', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('ZIP íntegro devolve os mesmos bytes', () => {
  const dados = new TextEncoder().encode('olá');
  assert.deepEqual([...abrirZip(criarZip('a.txt', dados)).dados], [...dados]);
});

test('arquivo limpo passa pelas quatro etapas e é publicado', () => {
  const r = processar(criarArquivo());
  assert.deepEqual(r.passos.map((p) => p.situacao), ['ok', 'ok', 'ok', 'ok']);
  assert.equal(r.passos[2].repetidas, 1);
  assert.equal(r.publicado.length, 3);
  assert.equal(r.passos[3].total, 4330.75);
});

test('BOM é detectado e corrigido na ingestão, e o arquivo segue', () => {
  const r = processar(criarArquivo('bom'));
  assert.equal(etapaDe(r, 'corrigido'), 'ingestao');
  assert.equal(r.passos[0].codigo, 'bom');
  assert.deepEqual(r.publicado, processar(criarArquivo()).publicado);
});

test('ZIP corrompido para na ingestão pelo CRC', () => {
  const r = processar(criarArquivo('zip'));
  assert.equal(etapaDe(r, 'quarentena'), 'ingestao');
  assert.equal(r.passos[0].codigo, 'zip');
  assert.notEqual(r.passos[0].esperado, r.passos[0].obtido);
  assert.equal(r.passos.length, 1);
  assert.equal(r.publicado, null);
});

test('schema divergente para na validação e aponta as colunas', () => {
  const r = processar(criarArquivo('schema'));
  assert.equal(etapaDe(r, 'quarentena'), 'validacao');
  assert.deepEqual([r.passos[1].faltam, r.passos[1].sobram], [['uf'], ['estado']]);
  assert.equal(r.publicado, null);
});

test('defeito desconhecido é recusado', () => {
  assert.throws(() => criarArquivo('duende'), RangeError);
});
