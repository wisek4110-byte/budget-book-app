import { handle } from "@/lib/auth";
import { getMeta } from "@/lib/notion";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const force = new URL(req.url).searchParams.has("refresh");
  return handle(req, () => getMeta(force));
}
