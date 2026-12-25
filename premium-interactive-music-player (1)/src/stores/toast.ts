import { create } from "zustand";

export interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

export const useToast = create<{ toast: Toast | null }>()(() => ({ toast: null }));

let count = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export function dismissToast() {
  clearTimeout(timer);
  useToast.setState({ toast: null });
}

export function toast(text: string, action?: Toast["action"]) {
  clearTimeout(timer);
  useToast.setState({ toast: { id: ++count, text, action } });
  timer = setTimeout(dismissToast, action ? 6500 : 4000);
}
