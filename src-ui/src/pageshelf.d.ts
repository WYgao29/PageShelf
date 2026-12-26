declare const __PAGESHELF_BUILD__: { version: string; commit: string | null; dirty: boolean };

interface PageshelfApi {
  invoke(method: string, params?: Record<string, unknown>): Promise<unknown>;
  on(
    event: "scan-progress" | "library-changed" | "worker-status" | "command" | "external-link",
    callback: (payload: unknown) => void,
  ): () => void;
  pickFolder(): Promise<unknown>;
  revealInFinder(target: Record<string, unknown>): Promise<unknown>;
  openTrash(): Promise<unknown>;
  openOriginal(itemId: string, fileId?: string): Promise<unknown>;
  openExternal(url: string, confirmed: boolean): Promise<unknown>;
}

interface Window {
  pageshelf?: PageshelfApi;
}
