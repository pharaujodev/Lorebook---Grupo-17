const assert = require('node:assert/strict');
const test = require('node:test');
require('./helpers.cjs');

const { chapterExportFile, exportSlug, plainManuscript, workExportFile } = require('../src/domain/writing/chapterExport.ts');

test('o texto exportado sai sem as marcações de negrito e itálico do editor', () => {
  assert.equal(plainManuscript('Kael **parou** diante do _portão_.\r\n\r\nLyra não disse nada.  '),
    'Kael parou diante do portão.\n\nLyra não disse nada.');
  assert.equal(plainManuscript('Um **_grito_** ecoou.'), 'Um grito ecoou.');
});

test('o nome do arquivo não tem acentos, espaços nem símbolos', () => {
  assert.equal(exportSlug('A Última Espada: Volume 1!'), 'a-ultima-espada-volume-1');
  assert.equal(exportSlug('   '), '');
  assert.ok(exportSlug('x'.repeat(80)).length <= 50);
});

test('o capítulo exportado traz a obra, o título do capítulo e o texto', () => {
  const file = chapterExportFile('Avaroth', { number: 3, title: 'Cinzas do Porto', content: 'O vento **frio** cortava.' });
  assert.equal(file.fileName, 'avaroth-capitulo-3-cinzas-do-porto.txt');
  assert.equal(file.text, 'Avaroth\n\nCapítulo 3 — Cinzas do Porto\n\nO vento frio cortava.\n');
});

test('capítulo sem título e obra com nome só de símbolos ainda geram arquivo válido', () => {
  const file = chapterExportFile('***', { number: 1, title: '', content: '' });
  assert.equal(file.fileName, 'obra-capitulo-1.txt');
  assert.equal(file.text, '***\n\nCapítulo 1\n\n\n');
});

test('a obra inteira sai com os capítulos em ordem numérica', () => {
  const file = workExportFile('Avaroth', [
    { number: 2, title: 'Cinzas', content: 'Segundo.' },
    { number: 1, title: 'O Chamado', content: 'Primeiro.' },
  ]);
  assert.equal(file.fileName, 'avaroth.txt');
  assert.ok(file.text.indexOf('Capítulo 1 — O Chamado') < file.text.indexOf('Capítulo 2 — Cinzas'));
  assert.ok(file.text.startsWith('Avaroth\n\n\nCapítulo 1 — O Chamado\n\nPrimeiro.'));
});
