const assert = require('node:assert/strict');
const test = require('node:test');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { database } = require('./helpers.cjs');
const { initializeDatabase } = require('../src/infrastructure/database/database.ts');
const { registerUser } = require('../src/data/repositories/authRepository.ts');
const { createLocalContentStore } = require('../src/data/repositories/localContentStore.ts');
const { createSyncRepository } = require('../src/data/repositories/syncRepository.ts');
const { createPlanningStore } = require('../src/data/repositories/planningRepository.ts');

async function account(db, email) {
  return registerUser(db, { name: 'Autora', email, password: 'teste123', confirmPassword: 'teste123' });
}

test('fichas, notas e Bíblia persistem após reabrir o banco e atualizam a fila da obra', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'lorebook-planning-'));
  const file = join(directory, 'planning.db');
  let db = database(file);
  try {
    await initializeDatabase(db, false);
    const owner = await account(db, 'autora@lorebook.test');
    const project = await createLocalContentStore(db, owner, true).createProject({ title: 'A cidade do porto' });
    const planning = createPlanningStore(db, owner);
    await planning.save(project.id, 'character', { title: 'Nara', text: 'Cartógrafa', goal: 'Descobrir o porto' });
    await planning.save(project.id, 'note', { title: 'Cena inicial', text: 'Uma carta deixada na areia' });
    await planning.save(project.id, 'canon', { title: 'Lei das marés', text: 'O sino anuncia o fechamento', category: 'Regra' });
    await assert.rejects(planning.save(project.id, 'canon', { title: 'Sem categoria', text: '' }), /Escolha uma categoria/);
    db.close();
    db = database(file);
    await initializeDatabase(db, false);
    const reopened = createPlanningStore(db, owner);
    const [character] = await reopened.list(project.id, { kind: 'character' });
    assert.equal(character.goal, 'Descobrir o porto');
    assert.deepEqual(await reopened.list(project.id, { kind: 'character', ids: [] }), []);
    assert.deepEqual(await reopened.list(project.id, { kind: 'character', ids: [character.id] }), [character]);
    assert.equal((await reopened.list(project.id, { kind: 'canon' }))[0].category, 'Regra');
    const [note] = await reopened.list(project.id, { kind: 'note' });
    await reopened.save(project.id, 'note', { title: note.title, text: 'Uma nova abertura' }, note.id);
    await reopened.remove(project.id, 'character', character.id);
    const repository = createSyncRepository(db, owner);
    const [link] = await repository.links();
    const pending = await repository.prepare(link);
    assert.deepEqual(pending.change.manuscript.planning.map(({ kind, text }) => [kind, text]),
      [['note', 'Uma nova abertura'], ['canon', 'O sino anuncia o fechamento']]);
    await createLocalContentStore(db, owner).deleteProject(project.id);
    await assert.rejects(reopened.list(project.id));
  } finally { db.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('planejamento é restrito por obra e proprietário, inclusive para um ADMIN de outra conta', async () => {
  const db = database();
  try {
    await initializeDatabase(db, false);
    const admin = await account(db, 'admin@lorebook.test');
    const owner = await account(db, 'proprietaria@lorebook.test');
    const store = createLocalContentStore(db, owner);
    const one = await store.createProject({ title: 'Obra um' });
    const two = await store.createProject({ title: 'Obra dois' });
    const planning = createPlanningStore(db, owner);
    await planning.save(one.id, 'note', { title: 'Nota privada', text: 'Segredo da obra' });
    assert.deepEqual(await planning.list(two.id), []);
    await assert.rejects(createPlanningStore(db, admin).list(one.id));
    await assert.rejects(createPlanningStore(db, admin).save(one.id, 'note', { title: 'Alteração', text: 'Alheia' }));
    const [note] = await planning.list(one.id);
    await assert.rejects(planning.save(two.id, 'note', { title: 'Alteração', text: 'Outra obra' }, note.id));
    assert.equal((await planning.list(one.id))[0].text, 'Segredo da obra');
  } finally { db.close(); }
});
