"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ListIcon } from "@/components/site/Icons";
import { APP_HEADER, APP_HOME, APP_NAV, APP_RESOURCES } from "@/config/nav";

type Item = { href: string; label: string };
const here = (path: string, l: Item) => (path === l.href ? ("page" as const) : undefined);

export function SideLinks() {
  const path = usePathname();
  const row = (l: Item) => <Link key={l.href} href={l.href} aria-current={here(path, l)}>{l.label}</Link>;
  return (
    <>
      <Link href={APP_HOME.href} aria-current={here(path, APP_HOME)}><ListIcon size={14} />{APP_HOME.label}</Link>
      <nav aria-label="Treasury pages">{APP_NAV.map(row)}</nav>
      <p className="cap">More</p>
      <nav aria-label="More">{APP_RESOURCES.map(row)}</nav>
    </>
  );
}

export function AppHeaderNav() {
  const path = usePathname();
  return <nav aria-label="Main">{APP_HEADER.map((l) => <Link key={l.href} href={l.href} aria-current={here(path, l)}>{l.label}</Link>)}</nav>;
}
