"use client";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import Icon, { type IconName } from "./Icon";

interface PopoverProps {
  anchor: HTMLElement;
  label: string;
  onClose: () => void;
  /** Which edge of the anchor the menu lines up with. */
  align?: "right" | "left";
  children: ReactNode;
}

const WIDTH = 256;
const EDGE = 12;
const ITEMS = '[role^="menuitem"], input';

export default function Popover({ anchor, label, onClose, align = "right", children }: PopoverProps) {
  const box = useRef<HTMLDivElement>(null);
  const close = useEffectEvent(onClose);

  useLayoutEffect(() => {
    const el = box.current!;
    const at = anchor.getBoundingClientRect();
    const place = () => {
      const left = align === "right" ? at.right - WIDTH : at.left;
      const below = at.bottom + 8;
      const fits = below + el.offsetHeight <= window.innerHeight - EDGE;
      el.style.left = `${Math.max(EDGE, Math.min(left, window.innerWidth - WIDTH - EDGE))}px`;
      el.style.top = `${fits ? below : Math.max(EDGE, at.top - el.offsetHeight - 8)}px`;
      el.style.transformOrigin = `${align} ${fits ? "top" : "bottom"}`;
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(el);
    return () => watch.disconnect();
  }, [anchor, align]);

  useEffect(() => {
    const el = box.current!;
    el.querySelector<HTMLElement>(ITEMS)?.focus({ preventScroll: true });

    const onDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!el.contains(target) && !anchor.contains(target)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close();
        anchor.focus({ preventScroll: true });
      } else if (event.key === "Tab") {
        close();
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        const items = [...el.querySelectorAll<HTMLElement>(ITEMS)];
        const step = event.key === "ArrowDown" ? 1 : -1;
        const from = items.indexOf(document.activeElement as HTMLElement);
        items[(from + step + items.length) % items.length]?.focus();
      }
    };
    const onResize = () => close();
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
    };
  }, [anchor]);

  return createPortal(
    <motion.div
      ref={box}
      role="menu"
      aria-label={label}
      className="glass popover"
      style={{ width: WIDTH }}
      initial={{ opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
    >
      {children}
    </motion.div>,
    document.body,
  );
}

interface MenuItemProps {
  icon?: IconName;
  children: ReactNode;
  hint?: string;
  checked?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

export function MenuItem({ icon, children, hint, checked, danger, onSelect }: MenuItemProps) {
  return (
    <button
      type="button"
      role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={checked}
      className="menu-item"
      data-danger={danger || undefined}
      onClick={onSelect}
    >
      {icon && <Icon name={icon} size={19} />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint && <span className="text-[12.5px] text-ink-2">{hint}</span>}
      {checked && <Icon name="check" size={18} />}
    </button>
  );
}
