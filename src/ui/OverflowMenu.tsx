import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export interface MenuItem {
  label: string;
  /** Not called for an item with a submenu: it opens the submenu instead. */
  onSelect?: () => void;
  shortcut?: string;
  icon?: IconName;
  /** Drawn in the icon slot instead of `icon` (e.g. a layout thumbnail). */
  graphic?: ReactNode;
  /** Makes the item a radio choice (`menuitemradio`). */
  checked?: boolean;
  danger?: boolean;
  disabled?: boolean;
  submenu?: MenuItem[];
}

export type MenuEntry = MenuItem | "divider";

export interface OverflowMenuProps {
  label: string;
  items: MenuEntry[];
  /** A text button (e.g. "Layout") instead of the ⋯ icon button. */
  trigger?: { icon: IconName; text?: string };
  disabled?: boolean;
  title?: string;
}

const ITEMS = [
  ':scope > [role^="menuitem"]:not([disabled])',
  ':scope > [role="none"] > [role="menuitem"]:not([disabled])',
].join(", ");

function menuItems(menu: Element | null | undefined): HTMLElement[] {
  return menu ? [...menu.querySelectorAll<HTMLElement>(ITEMS)] : [];
}

/**
 * The ⋯ menu holding secondary actions. Arrow keys move, Enter selects, Esc closes;
 * → opens a submenu and ← (or Esc) returns to its trigger.
 */
export function OverflowMenu({ label, items, trigger, disabled, title }: OverflowMenuProps) {
  const [open, setOpen] = useState(false);
  const [submenu, setSubmenu] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) {
      setSubmenu(null);
      return;
    }
    menuItems(rootRef.current?.querySelector('[role="menu"]'))[0]?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Focus moves into a submenu once it has rendered.
  const focusSubmenu = useRef(false);
  useEffect(() => {
    if (!submenu || !focusSubmenu.current) return;
    focusSubmenu.current = false;
    menuItems(rootRef.current?.querySelector(".overflow-menu__list--sub"))[0]?.focus();
  }, [submenu]);

  const openSubmenu = (name: string, focusFirst: boolean) => {
    focusSubmenu.current = focusFirst;
    setSubmenu(name);
  };

  const closeSubmenu = () => {
    rootRef.current?.querySelector<HTMLElement>('[aria-expanded="true"][role="menuitem"]')?.focus();
    setSubmenu(null);
  };

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const active = document.activeElement as HTMLElement | null;
    const menu = active?.closest('[role="menu"]');
    const inSubmenu = menu?.classList.contains("overflow-menu__list--sub") ?? false;
    const entries = menuItems(menu);
    const index = active ? entries.indexOf(active) : -1;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (inSubmenu) closeSubmenu();
      else close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      entries[(index + step + entries.length) % entries.length]?.focus();
    } else if (event.key === "ArrowRight" && active?.getAttribute("aria-haspopup") === "menu") {
      event.preventDefault();
      openSubmenu(active.dataset.label ?? "", true);
    } else if (event.key === "ArrowLeft" && inSubmenu) {
      event.preventDefault();
      closeSubmenu();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  const renderItem = (item: MenuItem, sub: boolean) => {
    const button = (
      <button
        key={item.label}
        className="overflow-menu__item"
        data-danger={item.danger || undefined}
        data-label={item.label}
        type="button"
        role={item.checked === undefined ? "menuitem" : "menuitemradio"}
        aria-checked={item.checked}
        disabled={item.disabled}
        aria-haspopup={item.submenu ? "menu" : undefined}
        aria-expanded={item.submenu ? submenu === item.label : undefined}
        onPointerEnter={(event) => {
          // Hover moves focus, so only one item is ever highlighted.
          if (!item.disabled) event.currentTarget.focus();
          if (sub) return;
          if (item.submenu && !item.disabled) openSubmenu(item.label, false);
          else setSubmenu(null);
        }}
        onClick={() => {
          if (item.submenu) {
            if (submenu === item.label) setSubmenu(null);
            else openSubmenu(item.label, true);
            return;
          }
          setOpen(false);
          item.onSelect?.();
        }}
      >
        <span className="overflow-menu__icon">{item.graphic ?? (item.icon ? <Icon name={item.icon} /> : null)}</span>
        <span className="overflow-menu__label">{item.label}</span>
        {item.shortcut ? <kbd className="overflow-menu__shortcut">{item.shortcut}</kbd> : null}
        {item.submenu ? <Icon name="chevronRight" className="icon overflow-menu__more" /> : null}
        {item.checked ? <Icon name="check" className="icon overflow-menu__check" /> : null}
      </button>
    );
    if (!item.submenu) return button;
    return (
      <div key={item.label} className="overflow-menu__group" role="none">
        {button}
        {submenu === item.label ? (
          <div className="overflow-menu__list overflow-menu__list--sub" role="menu" aria-label={item.label}>
            {item.submenu.map((child) => renderItem(child, true))}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="overflow-menu" ref={rootRef} onKeyDown={open ? onKeyDown : undefined}>
      <button
        ref={triggerRef}
        className={trigger?.text ? "button button--quiet" : "icon-button"}
        type="button"
        aria-label={trigger?.text ? undefined : label}
        title={title ?? (trigger?.text ? undefined : label)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        {trigger ? <><Icon name={trigger.icon} />{trigger.text ? <span className="button__label">{trigger.text}</span> : null}</> : <Icon name="more" />}
      </button>
      {open ? (
        <div className="overflow-menu__list" role="menu" id={menuId} aria-label={label}>
          {items.map((item, index) => item === "divider" ? (
            <div key={`divider-${index}`} className="overflow-menu__divider" role="separator" />
          ) : renderItem(item, false))}
        </div>
      ) : null}
    </div>
  );
}
