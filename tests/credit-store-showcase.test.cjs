const assert = require('node:assert/strict');
const test = require('node:test');
require('./helpers.cjs');

const { creditUses, packageSavings, pricePerCredit } = require('../src/domain/credits/creditStore.ts');

const pacote = (code, credits, priceCents, active = true) => ({ id: code, code, name: code, credits, priceCents, active, featured: false });
const pacotes = [pacote('p50', 50, 490), pacote('p150', 150, 1290), pacote('p400', 400, 2990)];
const espaco = (texto) => texto.replace(/\s/g, ' ');

test('preço por crédito permite comparar pacotes de tamanhos diferentes', () => {
  assert.equal(espaco(pricePerCredit(pacotes[0])), 'R$ 0,10 por crédito');
  assert.equal(espaco(pricePerCredit(pacotes[2])), 'R$ 0,07 por crédito');
});

test('economia é calculada frente ao crédito mais caro entre os pacotes ativos', () => {
  assert.equal(packageSavings(pacotes[0], pacotes), 0);
  assert.equal(packageSavings(pacotes[1], pacotes), 12);
  assert.equal(packageSavings(pacotes[2], pacotes), 23);
  assert.equal(packageSavings(pacotes[2], [pacotes[2]]), 0);
  assert.equal(packageSavings(pacotes[1], [pacote('caro', 10, 5000, false), ...pacotes]), 12);
});

test('o card explica o que o pacote rende nos preços atuais', () => {
  assert.equal(creditUses(150), 'até 150 mensagens ou reescritas · 75 continuações');
  assert.equal(creditUses(1), 'até 1 mensagens ou reescritas · 0 continuações');
});
