const assert = require('node:assert/strict');
const test = require('node:test');
require('./helpers.cjs');

const {
  applyEditorSuggestion, editorActionLabel, EditorActionError, prepareEditorAction,
} = require('../src/domain/ai/editorActions.ts');

const capitulo = 'Kael parou diante do portão. O vento frio cortava o rosto dele. Lyra não disse nada.';
const trecho = 'O vento frio cortava o rosto dele.';
const selecao = { start: capitulo.indexOf(trecho), end: capitulo.indexOf(trecho) + trecho.length };

test('reescrever envia só o trecho e a janela de contexto ao redor', () => {
  const { draft, target } = prepareEditorAction(capitulo, selecao, 'rewrite', '  mais sombrio ', 'Cinzas');
  assert.equal(draft.selection, trecho);
  assert.equal(draft.before, 'Kael parou diante do portão. ');
  assert.equal(draft.after, ' Lyra não disse nada.');
  assert.equal(draft.instruction, 'mais sombrio');
  assert.equal(draft.chapterTitle, 'Cinzas');
  assert.equal('requestId' in draft, false);
  assert.deepEqual([target.start, target.end, target.original], [selecao.start, selecao.end, trecho]);
});

test('ações que dependem de trecho recusam cursor sem seleção', () => {
  assert.throws(() => prepareEditorAction(capitulo, { start: 5, end: 5 }, 'rewrite', '', ''), EditorActionError);
  assert.throws(() => prepareEditorAction(capitulo, { start: 5, end: 5 }, 'improve-dialogue', '', ''), /Selecione um trecho/);
});

test('limites de tamanho são conferidos antes de gastar crédito', () => {
  const longo = 'a'.repeat(3001);
  assert.throws(() => prepareEditorAction(longo, { start: 0, end: 3001 }, 'rewrite', '', ''), /3\.000/);
  assert.throws(() => prepareEditorAction(capitulo, selecao, 'rewrite', 'x'.repeat(301), ''), /300/);
  assert.throws(() => prepareEditorAction('   ', { start: 1, end: 1 }, 'continue', '', ''), EditorActionError);
});

test('aplicar troca o trecho e seleciona o texto novo', () => {
  const { target } = prepareEditorAction(capitulo, selecao, 'rewrite', '', '');
  const nova = 'O vento cortava como lâmina.';
  const resultado = applyEditorSuggestion(capitulo, target, '  ' + nova + '\n', 'rewrite');
  assert.equal(resultado.content, 'Kael parou diante do portão. ' + nova + ' Lyra não disse nada.');
  assert.equal(resultado.content.slice(resultado.selection.start, resultado.selection.end), nova);
});

test('continuar escreve a partir do cursor como parágrafo próprio', () => {
  const texto = 'Kael parou diante do portão.';
  const { draft, target } = prepareEditorAction(texto, { start: texto.length, end: texto.length }, 'continue', '', '');
  assert.equal(draft.selection, '');
  assert.equal(draft.before, texto);
  const resultado = applyEditorSuggestion(texto, target, 'O portão rangeu.', 'continue');
  assert.equal(resultado.content, 'Kael parou diante do portão.\n\nO portão rangeu.');

  const comParagrafo = 'Primeiro.\n\nSegundo.';
  const meio = comParagrafo.indexOf('Segundo');
  const noMeio = prepareEditorAction(comParagrafo, { start: meio, end: meio }, 'continue', '', '');
  assert.equal(applyEditorSuggestion(comParagrafo, noMeio.target, 'Novo.', 'continue').content, 'Primeiro.\n\nNovo.\n\nSegundo.');
});

test('continuar com trecho selecionado escreve depois da seleção, sem apagá-la', () => {
  const { draft, target } = prepareEditorAction(capitulo, selecao, 'continue', '', '');
  assert.equal(draft.selection, '');
  assert.equal(target.start, selecao.end);
  const resultado = applyEditorSuggestion(capitulo, target, 'Algo mudou.', 'continue');
  assert.ok(resultado.content.startsWith('Kael parou diante do portão. ' + trecho + '\n\nAlgo mudou.\n\n'));
});

test('sugestão é recusada se o autor mexeu no trecho enquanto a IA escrevia', () => {
  const { target } = prepareEditorAction(capitulo, selecao, 'rewrite', '', '');
  const editado = capitulo.replace('frio', 'gelado');
  assert.throws(() => applyEditorSuggestion(editado, target, 'Outro texto.', 'rewrite'), /O trecho mudou/);
  const antes = 'Novo começo. ' + capitulo;
  assert.throws(() => applyEditorSuggestion(antes, target, 'Outro texto.', 'rewrite'), /O trecho mudou/);
});

test('extrato traduz a ação do editor', () => {
  assert.equal(editorActionLabel('rewrite'), 'Reescrever trecho');
  assert.equal(editorActionLabel(null), null);
  assert.equal(editorActionLabel('desconhecida'), null);
});
