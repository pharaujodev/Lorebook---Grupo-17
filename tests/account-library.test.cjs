const assert = require('node:assert/strict');
const test = require('node:test');
const { randomUUID } = require('node:crypto');
const { database } = require('./helpers.cjs');
const { initializeDatabase } = require('../src/infrastructure/database/database.ts');
const { saveDeviceAccount } = require('../src/data/repositories/deviceAccount.ts');
const { createSyncRepository } = require('../src/data/repositories/syncRepository.ts');
const { createLocalContentStore } = require('../src/data/repositories/localContentStore.ts');
const { registerUser } = require('../src/data/repositories/authRepository.ts');
const { migrateLegacyProject, openLegacyLibrary } = require('../src/application/sync/migrateLegacyLibrary.ts');

const makeAccount = () => ({ id: randomUUID(), role: 'USER', status: 'ACTIVE', email: 'autora@example.test', name: 'Autora' });

test('uma obra nova da conta única entra na fila na mesma transação e fica isolada por UID', async () => {
  const db = database();
  try {
    await initializeDatabase(db, false);
    const account = makeAccount();
    const another = makeAccount();
    await saveDeviceAccount(db, account);
    await saveDeviceAccount(db, another);
    const store = createLocalContentStore(db, account, true);
    assert.deepEqual(await store.listProjects(), []);
    await db.execAsync("CREATE TRIGGER fail_link BEFORE INSERT ON sync_links BEGIN SELECT RAISE(ABORT, 'falha simulada'); END");
    await assert.rejects(store.createProject({ title: 'Não persistir parcialmente' }), /falha simulada/);
    assert.deepEqual(await store.listProjects(), []);
    await db.execAsync('DROP TRIGGER fail_link');
    const project = await store.createProject({ title: 'Obra feita sem internet' });
    const chapter = await store.createChapter(project.id, 'Primeiro capítulo');
    await store.saveChapter(project.id, chapter.id, { status: 'Rascunho', content: 'Versão local' });
    const repository = createSyncRepository(db, account);
    const [link] = await repository.links();
    assert.equal(link.remoteId, project.id);
    assert.equal(link.accountId, account.id);
    assert.equal((await repository.prepare(link)).change.manuscript.chapters[0].content, 'Versão local');
    assert.deepEqual(await createLocalContentStore(db, another, true).listProjects(), []);
    assert.deepEqual(await createSyncRepository(db, another).links(), []);
  } finally { db.close(); }
});

test('importação exige acesso ao acervo antigo, evita repetir e mantém um original local', async () => {
  const legacy = database();
  const target = database();
  try {
    await initializeDatabase(legacy, false);
    await initializeDatabase(target, false);
    const credentials = { email: 'antiga@example.test', password: 'senha-forte' };
    const old = await registerUser(legacy, { ...credentials, name: 'Autora', confirmPassword: credentials.password });
    const store = createLocalContentStore(legacy, old);
    const project = await store.createProject({ title: 'Manuscrito antigo' });
    const chapter = await store.createChapter(project.id, 'Início');
    await store.saveChapter(project.id, chapter.id, { content: 'Rascunho original', status: 'Revisão' });
    const account = makeAccount();
    await saveDeviceAccount(target, account);
    await assert.rejects(openLegacyLibrary(legacy, { ...credentials, password: 'incorreta' }), /inválidos/);
    const unlocked = await openLegacyLibrary(legacy, credentials);
    assert.deepEqual(unlocked.projects.map(({ id }) => id), [project.id]);

    const remoteIds = new Set();
    assert.equal((await migrateLegacyProject(legacy, target, unlocked.user, account, project.id, remoteIds)).copied, true);
    assert.equal((await migrateLegacyProject(legacy, target, unlocked.user, account, project.id, remoteIds)).copied, false);
    const current = createLocalContentStore(target, account, true);
    const [copied] = await current.listProjects();
    assert.equal((await current.listChapters(copied.id))[0].content, 'Rascunho original');
    assert.equal((await store.listChapters(project.id))[0].content, 'Rascunho original');
  } finally { legacy.close(); target.close(); }
});

test('obra já vinculada e enviada à mesma conta é reaproveitada', async () => {
  const legacy = database();
  const target = database();
  try {
    await initializeDatabase(legacy, false);
    await initializeDatabase(target, false);
    const old = await registerUser(legacy, { email: 'antiga@example.test', password: 'senha-forte', name: 'Autora', confirmPassword: 'senha-forte' });
    const account = makeAccount();
    await saveDeviceAccount(target, account);
    const project = await createLocalContentStore(legacy, old).createProject({ title: 'Obra existente' });
    const repository = createSyncRepository(legacy, old);
    await repository.link(project.id, account.id);
    const [link] = await repository.links();
    const pending = await repository.prepare(link);
    await repository.acknowledge(link, pending, { projectId: link.remoteId, revision: 1, deleted: false, conflict: false, copyId: null, copyRevision: null });
    assert.deepEqual(await migrateLegacyProject(legacy, target, old, account, project.id, new Set([link.remoteId])),
      { copied: false, alreadyOnline: true });
    assert.deepEqual(await createSyncRepository(target, account).links(), []);
  } finally { legacy.close(); target.close(); }
});
