const assert = require('node:assert/strict');
const test = require('node:test');
require('./helpers.cjs');

const { usageDayLabel, usageDayTotal, usageScale, usageSentence } = require('../src/domain/credits/creditUsage.ts');

const day = (date, chat, editor) => ({ date, chat, editor });

test('o dia da semana sai da data da API, sem depender do fuso do aparelho', () => {
  assert.equal(usageDayLabel('2026-12-02'), 'qua');
  assert.equal(usageDayLabel('2026-11-29'), 'dom');
  assert.equal(usageDayLabel('2026-12-05'), 'sáb');
  assert.equal(usageDayLabel('data-ruim'), 'data-ruim');
});

test('a escala das barras usa o dia de maior consumo e nunca fica zerada', () => {
  assert.equal(usageDayTotal(day('2026-12-02', 3, 2)), 5);
  assert.equal(usageScale([day('2026-12-01', 1, 0), day('2026-12-02', 3, 2)]), 5);
  assert.equal(usageScale([day('2026-12-01', 0, 0)]), 1);
});

test('o resumo separa chat e editor e trata a semana sem uso', () => {
  const summary = (chat, editor) => ({ days: [], chatCredits: chat, editorCredits: editor, purchasedCredits: 0 });
  assert.equal(usageSentence(summary(0, 0)), 'Nenhum crédito usado nos últimos 7 dias.');
  assert.equal(usageSentence(summary(1, 0)), '1 crédito usado nos últimos 7 dias: 1 no chat e 0 no editor.');
  assert.equal(usageSentence(summary(4, 3)), '7 créditos usados nos últimos 7 dias: 4 no chat e 3 no editor.');
});
