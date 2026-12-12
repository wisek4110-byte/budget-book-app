import { handle } from "@/lib/auth";
import { deleteTx, updateTx } from "@/lib/notion";
import type { TxInput } from "@/lib/types";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(req, async () => updateTx(id, (await req.json()) as Partial<TxInput>));
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(req, async () => {
    await deleteTx(id);
    return { ok: true };
  });
}
