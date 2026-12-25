import { TOOL_NAME, withdrawTool } from "@/lib/server/withdraw-tool";

export const dynamic = "force-static";

/* GET /kasstra-withdraw.mjs: the withdrawal tool, to keep next to the key file. */
export async function GET() {
  return new Response((await withdrawTool()).text, { headers: { "content-type": "text/javascript; charset=utf-8", "content-disposition": `attachment; filename="${TOOL_NAME}"` } });
}
