const assert = require('node:assert/strict');
const test = require('node:test');
require('./helpers.cjs');

const { formatManuscript, readManuscript } = require('../src/domain/writing/manuscriptFormat.ts');

test('negrito e itálico preservam a seleção e permitem combinar ou remover estilos', () => {
  const bold = formatManuscript('Uma palavra.', { start: 4, end: 11 }, 'bold');
  assert.deepEqual(bold, { content: 'Uma **palavra**.', selection: { start: 6, end: 13 } });

  const both = formatManuscript(bold.content, bold.selection, 'italic');
  assert.deepEqual(readManuscript(both.content), [
    { text: 'Uma ' }, { text: 'palavra', bold: true, italic: true }, { text: '.' },
  ]);

  const italic = formatManuscript(both.content, both.selection, 'bold');
  assert.deepEqual(italic, { content: 'Uma _palavra_.', selection: { start: 5, end: 12 } });
});

test('formatação mantém os parágrafos, espaços e palavras do manuscrito', () => {
  const source = '  Primeira linha.\n\nSegunda linha. ';
  const formatted = formatManuscript(source, { start: 0, end: source.length }, 'bold');
  assert.equal(formatted.content, '  **Primeira linha.**\n\n**Segunda linha.** ');
  assert.equal(formatManuscript(formatted.content, formatted.selection, 'bold').content, source);
  assert.equal(readManuscript(formatted.content).map((span) => span.text).join(''), source);
});

test('comando de parágrafo separa trechos e reaproveita a quebra existente', () => {
  const source = 'Uma frase.\r\nOutra frase.';
  const result = formatManuscript(source, { start: 0, end: 10 }, 'paragraph');
  assert.equal(result.content, 'Uma frase.\r\n\r\nOutra frase.');
  assert.equal(result.content.slice(result.selection.start), 'Outra frase.');
  assert.equal(formatManuscript(result.content, result.selection, 'paragraph').content, result.content);
});

test('par de marcadores vazio posiciona o cursor e a prévia preserva texto não formatado', () => {
  assert.deepEqual(formatManuscript('', { start: 0, end: 0 }, 'italic'), {
    content: '__', selection: { start: 1, end: 1 },
  });
  const source = '***\n\n&lt;livro&gt;\nID_mundo_teste\n**marcador aberto';
  assert.deepEqual(readManuscript(source), [{ text: source }]);
});
