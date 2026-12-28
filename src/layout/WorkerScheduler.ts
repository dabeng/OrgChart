// One active job per layout owner. Cancellation never publishes a stale result.
export class WorkerScheduler {
  private cancel?: () => void;

  constructor(private readonly win: Window & typeof globalThis, private readonly signal: AbortSignal) {
    signal.addEventListener('abort', () => this.cancel?.(), { once: true });
  }

  invalidate() { this.cancel?.(); }

  run<Input, Output>(script: string, input: Input, done: (result?: Output, error?: unknown) => void) {
    this.cancel?.();
    if (this.signal.aborted) return;
    const win = this.win;
    let worker: Worker | undefined, url: string | undefined, timer: number | undefined;
    const cancel = () => {
      if (this.cancel !== cancel) return;
      this.cancel = undefined;
      if (timer !== undefined) win.clearTimeout(timer);
      worker?.terminate();
      if (url) win.URL.revokeObjectURL(url);
    };
    const finish = (result?: Output, error?: unknown) => {
      if (this.cancel !== cancel) return;
      cancel();
      done(result, error);
    };
    this.cancel = cancel;
    try {
      url = win.URL.createObjectURL(new win.Blob([script], { type: 'text/javascript' }));
      worker = new win.Worker(url);
      worker.onmessage = (event: MessageEvent<Output>) => finish(event.data);
      worker.onerror = event => {
        event.preventDefault();
        finish(undefined, event.message || 'Worker layout failed');
      };
      worker.onmessageerror = () => finish(undefined, 'Cannot deserialize layout result');
      timer = win.setTimeout(() => finish(undefined, 'Worker layout timed out'), 30000);
      worker.postMessage(input);
    } catch (error) {
      if (this.cancel !== cancel) throw error;
      finish(undefined, error);
    }
  }
}
