"use client";

import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUpRight, CloseIcon, MenuIcon } from "@/components/site/Icons";
import { useFocusTrap } from "@/components/site/useFocusTrap";
import { HOME_MENU } from "@/config/nav";

/** Navigation on narrow screens: a card under the header on the home page, or a drawer on the left when `drawer` is given. */
export function MenuSheet({ drawer }: { drawer?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useFocusTrap(box, open, close);
  return (
    <>
      <button type="button" className="menu-btn" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)} data-testid="menu-open">
        {open ? <CloseIcon size={16} /> : <MenuIcon size={16} />}
      </button>
      {open
        ? createPortal(
            <>
              <div className="menu-shade" onClick={close} />
              {/* A click on any link inside closes the menu, also when the link stays on this page. */}
              <div ref={box} className={drawer ? "side-nav in-drawer" : "menu-card"} role="dialog" aria-modal="true" aria-label="Menu" tabIndex={-1} onClick={(e) => (e.target as HTMLElement).closest("a") && close()}>
                <button type="button" className="menu-close" onClick={close}>Close menu <CloseIcon size={12} /></button>
                {drawer ?? <nav aria-label="Menu">{HOME_MENU.map((l) => <Link key={l.href} href={l.href}>{l.label}<ArrowUpRight size={13} /></Link>)}</nav>}
              </div>
            </>,
            document.body,
          )
        : null}
    </>
  );
}
