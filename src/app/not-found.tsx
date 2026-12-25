import Link from "next/link";
import { AppShell, PageHead } from "@/components/site/AppShell";

export default function NotFound() {
  return (
    <AppShell>
      <PageHead eyebrow="404" title="No gate here." text="This page does not exist." />
      <Link href="/" className="btn btn-primary">Go to the home page</Link>
    </AppShell>
  );
}
