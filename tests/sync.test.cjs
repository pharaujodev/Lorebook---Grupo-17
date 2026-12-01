const assert = require('node:assert/strict');
const test = require('node:test');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { database } = require('./helpers.cjs');
const { initializeDatabase } = require('../src/infrastructure/database/database.ts');
const { registerUser } = require('../src/data/repositories/authRepository.ts');
const { createProject, createChapter, saveChapter, deleteChapter, deleteProject, listChapters } = require('../src/data/repositories/contentRepository.ts');
const { createSyncRepository } = require('../src/data/repositories/syncRepository.ts');
const { synchronizeLibrary } = require('../src/application/sync/synchronizeLibrary.ts');
const { SyncApiError } = require('../src/infrastructure/api/syncApi.ts');

const signal = () => new AbortController().signal;
const draft = (content) => ({ content, status: 'Rascunho' });

async function fixture(db) {
  await initializeDatabase(db);
  const user = await registerUser(db, { name: 'Autora', email: 'autora@example.test', password: 'senha123', confirmPassword: 'senha123' });
  const project = await createProject(db, user, { title: 'Minha obra' });
  const chapter = await createChapter(db, project.id, 'Um capítulo', user);
  return { user, project, chapter };
}

test('a fila persiste após reabrir o SQLite, usa o mesmo id no reenvio e preserva uma edição posterior', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'lorebook-sync-'));
  const file = join(directory, 'library.db');
  let db = database(file);
  try {
    const { user, project, chapter } = await fixture(db);
    let store = createSyncRepository(db, user);
    assert.deepEqual(await store.links(), []);
    await store.link(project.id, 'online-1');
    let [link] = await store.links();
    const sent = await store.prepare(link);
    await saveChapter(db, project.id, chapter.id, draft('Edição salva após o primeiro envio'), user);
    db.close();
    db = database(file);
    await initializeDatabase(db);
    store = createSyncRepository(db, user);
    [link] = await store.links();
    assert.deepEqual(await store.prepare(link), sent);
    await synchronizeLibrary(store, 'outra-conta', {
      push() { assert.fail('Uma obra não pode ser enviada para outra conta.'); },
      pull() { assert.fail('Conta sem vínculos.'); },
    }, () => false, signal(), () => {});
    await store.acknowledge(link, sent, { projectId: link.remoteId, revision: 1, conflict: false, deleted: false, copyId: null, copyRevision: null });
    [link] = await store.links();
    const next = await store.prepare(link);
    assert.notEqual(next.change.operationId, sent.change.operationId);
    assert.equal(next.change.baseRevision, 1);
    assert.equal(next.change.manuscript.chapters[0].content, 'Edição salva após o primeiro envio');
  } finally { db.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('versão remota só substitui a cópia limpa e uma edição em conflito mantém a obra e o capítulo locais', async () => {
  const db = database();
  try {
    const { user, project, chapter } = await fixture(db);
    const store = createSyncRepository(db, user);
    await store.link(project.id, 'online');
    let [link] = await store.links();
    const first = await store.prepare(link);
    const originalId = link.remoteId;
    const accepted = { projectId: originalId, revision: 1, conflict: false, deleted: false, copyId: null, copyRevision: null };
    await store.acknowledge(link, first, accepted);
    [link] = await store.links();
    const remote = { revision: 2, manuscript: {
      ...first.change.manuscript, chapters: [{ ...first.change.manuscript.chapters[0], content: 'Versão do computador' }],
    } };
    assert.equal(await store.pull(link, remote, () => false), false);
    await saveChapter(db, project.id, chapter.id, draft('Versão sem conexão'), user);
    assert.equal(await store.pull(link, remote, () => true), false);
    const queued = await store.prepare(link);
    await store.acknowledge(link, queued, { ...accepted, revision: 2, conflict: true, copyId: 'remote-copy', copyRevision: 1 });
    const links = await store.links();
    const copy = links.find((item) => item.remoteId === 'remote-copy');
    const original = links.find((item) => item.remoteId === originalId);
    assert.equal(copy.localId, project.id);
    assert.equal((await listChapters(db, copy.localId, user))[0].id, chapter.id);
    assert.equal((await listChapters(db, copy.localId, user))[0].content, 'Versão sem conexão');
    assert.equal(await store.pull(original, remote, () => true), true);
    assert.equal((await listChapters(db, original.localId, user))[0].content, 'Versão do computador');
    await deleteChapter(db, copy.localId, chapter.id, user);
    const deletion = await store.prepare(copy);
    assert.deepEqual(deletion.change.manuscript.chapters, []);
    await deleteProject(db, user, original.localId);
    assert.equal((await store.prepare(original)).change.manuscript, null);
  } finally { db.close(); }
});

test('falha de rede mantém a operação e rejeição de validação permite corrigir o manuscrito', async () => {
  const db = database();
  try {
    const { user, project, chapter } = await fixture(db);
    const store = createSyncRepository(db, user);
    await store.link(project.id, 'online');
    const [link] = await store.links();
    const pending = await store.prepare(link);
    const run = (status) => synchronizeLibrary(store, 'online', {
      async push() { throw new SyncApiError(status, 'Falhou'); },
      async pull() { assert.fail('Obra ainda pendente de envio.'); },
    }, () => false, signal(), () => {});
    await assert.rejects(run(0));
    assert.deepEqual(await store.prepare(link), pending);
    await assert.rejects(run(400));
    await saveChapter(db, project.id, chapter.id, draft('Correção do autor'), user);
    const retry = await store.prepare(link);
    assert.notEqual(retry.change.operationId, pending.change.operationId);
    assert.equal(retry.change.manuscript.chapters[0].content, 'Correção do autor');
  } finally { db.close(); }
});
