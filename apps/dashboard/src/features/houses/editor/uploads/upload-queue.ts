import Uppy, { RestrictionError } from '@uppy/core';
import type { SentContentType, StaffMedia } from '@uplink/contracts';
import { createTurns } from '@/lib/uploads/turns';
import { canTryAgain, type UploadProblem, uploadProblemOf } from './upload-problem';

export type UploadRow = {
  readonly id: string;
  readonly name: string;
  readonly bytes: number;
  readonly percent: number;
  readonly state: 'waiting' | 'sending' | 'sent' | 'failed';
  readonly problem: UploadProblem | undefined;
  /** The file on the house, once the API gave it an id. */
  readonly mediaId: string | undefined;
};

export type SendRequest = {
  readonly file: File;
  readonly contentType: SentContentType;
  readonly mediaId?: string;
  readonly signal: AbortSignal;
  readonly onStarted: (mediaId: string) => void;
  readonly onProgress: (bytes: number) => void;
};

type QueueOptions = {
  /** Resolves with the file as the house has it, when the API said so. */
  readonly send: (request: SendRequest) => Promise<StaffMedia | undefined>;
  /** The house has the whole file; the row stays until this is done, so nothing blinks. */
  readonly onArrived: (file: StaffMedia | undefined) => Promise<void>;
  /** Clears a file from the house that was cancelled, or started and will not be finished. */
  readonly discard: (
    mediaId: string,
    file: { readonly name: string; readonly isWhole: boolean },
  ) => void;
  readonly onChange: (rows: readonly UploadRow[]) => void;
};

type Item = {
  readonly file: File;
  readonly contentType: SentContentType;
  state: UploadRow['state'];
  problem?: UploadProblem;
  mediaId?: string;
  controller?: AbortController;
  /** Every byte was sent, so the house may have it, whatever the last answer was. */
  isWhole?: boolean;
  isCancelled?: boolean;
};

/** More at once would only share the same line, and keep links waiting until they run out. */
const FILES_AT_ONCE = 3;
const nothing = () => undefined;
/** Uppy would write file names to the console. */
const SILENT = { debug: nothing, warn: nothing, error: nothing };

/**
 * The files picked on this page. Uppy keeps the list, the batches, the progress, the retries and
 * the check for the same file twice; the bytes go through `send`, as the API signs the parts itself
 * (docs/DECISIONS.md, 2026-12-30). This file is loaded only when the first file is picked.
 */
export class UploadQueue {
  private readonly uppy = new Uppy({ autoProceed: true, logger: SILENT });
  private readonly items = new Map<string, Item>();
  private readonly inTurn = createTurns(FILES_AT_ONCE);
  private readonly options: QueueOptions;
  private isSignedOut = false;
  private isClosed = false;
  private shown = '';

  constructor(options: QueueOptions) {
    this.options = options;
    this.uppy.addUploader(async (ids) => {
      this.uppy.emit(
        'upload-start',
        ids.map((id) => this.uppy.getFile(id)),
      );
      await Promise.all(ids.map((id) => this.inTurn(() => this.sendOne(id))));
    });
    this.uppy.on('state-update', () => {
      this.publish();
    });
    this.uppy.on('file-removed', ({ id }) => {
      this.onRemoved(id);
    });
  }

  /** False when the same file is in the list already. */
  add({ file, contentType }: Pick<Item, 'file' | 'contentType'>): boolean {
    try {
      const id = this.uppy.addFile({ name: file.name, type: contentType, data: file });
      this.items.set(id, { file, contentType, state: 'waiting' });
      this.publish();
      return true;
    } catch (error) {
      if (error instanceof RestrictionError) return false;
      throw error;
    }
  }

  /** Tries a failed file again, going on with the parts that arrived. */
  retry(id: string) {
    const item = this.items.get(id);
    if (item?.state !== 'failed') return;
    this.isSignedOut = false;
    item.state = 'waiting';
    delete item.problem;
    void this.uppy.retryUpload(id);
  }

  /** Tries every failed file again that can work the next time. */
  retryAll() {
    for (const [id, { problem }] of this.items) {
      if (problem !== undefined && canTryAgain(problem)) this.retry(id);
    }
  }

  /** Cancels a file that is not sent yet; one that is sent only leaves the list. */
  remove(id: string) {
    this.uppy.removeFile(id);
  }

  /** Stops everything and clears what was not finished, when the page is left. */
  close() {
    this.isClosed = true;
    this.uppy.destroy();
  }

  private publish() {
    if (this.isClosed) return;
    const rows = this.uppy.getFiles().flatMap(({ id, progress }): UploadRow[] => {
      const item = this.items.get(id);
      if (item === undefined) return [];
      const { file, state, problem, mediaId } = item;
      const percent = state === 'sent' ? 100 : (progress.percentage ?? 0);
      return [{ id, name: file.name, bytes: file.size, percent, state, problem, mediaId }];
    });
    // Uppy reports every few bytes; a list that reads the same is not drawn again.
    const next = JSON.stringify(rows);
    if (next === this.shown) return;
    this.shown = next;
    this.options.onChange(rows);
  }

  private onRemoved(id: string) {
    const item = this.items.get(id);
    if (item === undefined) return;
    this.items.delete(id);
    item.isCancelled = !this.isClosed;
    // One that is being sent is cleared when that has ended.
    if (item.controller !== undefined) item.controller.abort();
    else if (item.state !== 'sent') this.discard(item);
  }

  /** Clears what arrived of a file; leaving the page keeps one that may be whole. */
  private discard({ file, mediaId, isWhole = false, isCancelled = false }: Item) {
    if (mediaId === undefined || (isWhole && !isCancelled)) return;
    this.options.discard(mediaId, { name: file.name, isWhole });
  }

  /** Still in the list itself; the same file picked again has the same id. */
  private isListed(id: string, item: Item) {
    return this.items.get(id) === item;
  }

  private async sendOne(id: string) {
    const item = this.items.get(id);
    // Also when a file cancelled in the queue was picked again: its first turn sends it.
    if (item?.state !== 'waiting' || item.controller !== undefined) return;
    const sent = await this.trySending(id, item);
    if (!this.isListed(id, item)) {
      this.discard(item);
    } else if (sent !== undefined) {
      await this.options.onArrived(sent.file);
      if (this.isListed(id, item)) this.succeed(id, item);
    }
  }

  /** Undefined when it failed. */
  private async trySending(id: string, item: Item) {
    const controller = new AbortController();
    item.controller = controller;
    try {
      if (this.isSignedOut) controller.abort();
      const file = await this.run(id, item, controller.signal);
      item.isWhole = true;
      return { file };
    } catch (error) {
      if (this.isListed(id, item)) this.fail(id, item, error);
      return undefined;
    } finally {
      delete item.controller;
    }
  }

  private async run(id: string, item: Item, signal: AbortSignal) {
    signal.throwIfAborted();
    const { file, contentType, mediaId } = item;
    item.state = 'sending';
    this.publish();
    return this.options.send({
      file,
      contentType,
      ...(mediaId !== undefined && { mediaId }),
      signal,
      onStarted: (started) => {
        item.mediaId = started;
        this.publish();
      },
      onProgress: (bytesUploaded) => {
        item.isWhole = bytesUploaded >= file.size;
        if (!this.isListed(id, item)) return;
        const progress = { uploadStarted: Date.now(), bytesUploaded, bytesTotal: file.size };
        this.uppy.emit('upload-progress', this.uppy.getFile(id), progress);
      },
    });
  }

  private succeed(id: string, item: Item) {
    item.state = 'sent';
    this.uppy.emit('upload-success', this.uppy.getFile(id), { status: 200, body: {} });
    this.publish();
  }

  private fail(id: string, item: Item, error: unknown) {
    const problem = uploadProblemOf(error);
    if (problem === 'signed_out' && !this.isSignedOut) {
      this.isSignedOut = true;
      // The others would fail the same way, each sending the person to sign in once more.
      for (const other of this.items.values()) other.controller?.abort();
    }
    item.state = 'failed';
    item.problem = this.isSignedOut ? 'signed_out' : problem;
    this.uppy.emit('upload-error', this.uppy.getFile(id), new Error(item.problem));
    this.publish();
  }
}
