import type { Metadata } from "next";
import { TOOL_NAME, withdrawTool } from "@/lib/server/withdraw-tool";
import { AppShell, PageHead } from "@/components/site/AppShell";
import { PAGES } from "@/config/nav";
import { KeyPage } from "@/components/treasury/KeyManager";

export const metadata: Metadata = { title: "Post-quantum key", description: "Make your ML-DSA-65 key in the browser, save the encrypted file and test that it restores.", alternates: { canonical: "/key" } };

const COMMAND = `node ${TOOL_NAME} --treasury 0x… --key-file kasstra-key-….json --to 0x… --amount all`;

export default async function Page() {
  const { sha256 } = await withdrawTool();
  return (
    <AppShell>
      <PageHead eyebrow="ML-DSA-65 / FIPS 204" title="Post-quantum key" text="The second owner key of your treasury. It is made here, encrypted here, and never sent anywhere." link={{ href: "/security", label: PAGES.security }} />
      <div className="risk" style={{ marginBottom: 16 }}>
        <p><b>Lose the file, or the password of it, and your treasury can never pay out again.</b> There is no reset and no recovery. We do not have a copy.</p>
        <p>Keep two copies of the file in different places. Keep the password away from the file.</p>
      </div>
      <KeyPage />
      <section className="panel" id="withdraw-tool">
        <h2>Withdraw without this website</h2>
        <p>Common wallets cannot make the post-quantum signature. This tool can, on your own computer, also when this website no longer exists. Save it next to your key file now.</p>
        <div className="acts-row"><a href={`/${TOOL_NAME}`} download={TOOL_NAME} className="btn btn-line" data-testid="tool-download">Save the withdrawal tool</a></div>
        <p>It is one readable file and needs Node.js 22 or newer. It talks only to an RPC of the network, which you can choose.</p>
        <pre className="code" tabIndex={0} aria-label="Command">{COMMAND}</pre>
        <p>It asks for the password of your key file, makes the signature, and prints the transaction. You then send that from your own wallet, with any wallet that accepts transaction data. Or add <span className="mono-cut">--send</span>: the tool then also asks for the private key of your wallet and sends it for you. Never type a password or a private key into the command itself.</p>
        <p className="dim">You also need to know the address of your treasury, so write it down. sha256 of the file: <span className="mono-cut" data-testid="tool-sha">{sha256}</span>. The hash changes when we publish a new version.</p>
      </section>
    </AppShell>
  );
}
