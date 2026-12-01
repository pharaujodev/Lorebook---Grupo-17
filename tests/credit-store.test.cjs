const assert = require('node:assert/strict');
const test = require('node:test');
require('./helpers.cjs');

const { creditQuantity, formatCreditPrice, suggestedCreditPackage } = require('../src/domain/credits/creditStore.ts');
const packs = [
  { code: 'credits-400', credits: 400, priceCents: 2990, active: true, featured: false },
  { code: 'credits-150', credits: 150, priceCents: 1290, active: true, featured: true },
  { code: 'credits-50', credits: 50, priceCents: 490, active: true, featured: false },
];

test('preços dos pacotes são formatados em reais com duas casas decimais', () => {
  assert.deepEqual(packs.map((pack) => formatCreditPrice(pack.priceCents).replace(/\s/g, ' ')), [
    'R$ 29,90', 'R$ 12,90', 'R$ 4,90',
  ]);
});

test('recomenda o menor pacote que cobre a diferença entre o custo e o saldo', () => {
  assert.equal(suggestedCreditPackage(packs, 2, 1).code, 'credits-50');
  assert.equal(suggestedCreditPackage(packs, 151, 1).code, 'credits-150');
  assert.equal(suggestedCreditPackage(packs, 151, 0).code, 'credits-400');
  assert.deepEqual(packs.map((pack) => pack.credits), [400, 150, 50]);
});

test('ignora pacotes inativos e dispensa a sugestão quando o saldo cobre a ação', () => {
  const inactive = packs.map((pack) => ({ ...pack, active: pack.credits !== 50 }));
  assert.equal(suggestedCreditPackage(inactive, 2, null).code, 'credits-150');
  assert.equal(suggestedCreditPackage(packs, 3, 3), undefined);
  assert.equal(suggestedCreditPackage(packs, 401, 0), undefined);
  assert.equal(creditQuantity(1), '1 crédito');
  assert.equal(creditQuantity(2), '2 créditos');
});
