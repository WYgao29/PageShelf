import type { Reading } from "./pipeline";
export function createFind(options: {
  article: HTMLElement; query?: string;
  onChange?: (position: number, total: number) => void;
}): NonNullable<Reading["find"]>;
