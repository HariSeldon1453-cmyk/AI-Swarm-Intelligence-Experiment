import { handleMcpGet, handleMcpOptions, handleMcpPost } from "@/mcp/handler";

export const runtime = "nodejs";

export function GET() {
  return handleMcpGet();
}

export function OPTIONS() {
  return handleMcpOptions();
}

export async function POST(req: Request) {
  return handleMcpPost(req);
}
