import { isSyncPending } from '../../domain/sync/projectSync';
import type { SyncApply, SyncRepository } from '../../data/repositories/syncRepository';
import { SyncApiError, type SyncTransport } from '../../infrastructure/api/syncApi';

export type ApplyDownloadedProject = (
  localId: string, deleted: boolean, apply: () => Promise<boolean>,
) => Promise<boolean>;

export async function synchronizeLibrary(repository: SyncRepository, accountId: string, transport: SyncTransport,
  blocked: (id: string) => boolean, signal: AbortSignal, applied: (result: SyncApply) => void, applyDownload?: ApplyDownloadedProject) {
  let validationError: SyncApiError | undefined;
  for (const link of (await repository.links()).filter((row) => row.accountId === accountId && isSyncPending(row))) {
    if (signal.aborted) return;
    const pending = await repository.prepare(link);
    if (!pending || signal.aborted) continue;
    let receipt;
    try {
      receipt = await transport.push(link.remoteId, pending.change, signal);
    } catch (error) {
      if (!(error instanceof SyncApiError) || error.status !== 400 || signal.aborted) throw error;
      // O servidor rejeitou a operação; a próxima tentativa lê as correções locais.
      await repository.reject(link, pending);
      validationError = error;
      continue;
    }
    if (!signal.aborted) applied(await repository.acknowledge(link, pending, receipt));
  }
  for (const link of (await repository.links()).filter((row) => row.accountId === accountId)) {
    if (signal.aborted) return;
    if (blocked(link.localId) || link.generation !== link.cleanGeneration || link.pending) continue;
    const remote = await transport.pull(link.remoteId, link.revision, signal);
    if (remote && !signal.aborted) {
      const apply = () => repository.pull(link, remote, () => !signal.aborted && !blocked(link.localId));
      const changed = await (applyDownload ? applyDownload(link.localId, remote.manuscript === null, apply) : apply());
      if (changed) applied({ changed, conflict: false });
    }
  }
  if (validationError) throw validationError;
}
