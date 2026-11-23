/** Runs store operations one at a time, so read-modify-write never interleaves. */
export class SerialQueue {
  private pending: Promise<unknown> = Promise.resolve();

  run<T>(work: () => Promise<T>): Promise<T> {
    const operation = this.pending.then(work);
    this.pending = operation.catch(() => undefined);
    return operation;
  }
}
