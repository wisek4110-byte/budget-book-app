import { NextResponse } from "next/server";
import { checkAuth, handle } from "@/lib/auth";
import { addPhoto, deletePhoto, listPhotos, normId } from "@/lib/notion";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };
const MAX_BYTES = 4 * 1024 * 1024; // Vercel 요청 한도(4.5MB) 아래로 — 앱에서 미리 압축해서 보냄

// 거래 페이지 본문의 사진 목록
export async function GET(req: Request, { params }: Ctx) {
  const { id } = await params;
  return handle(req, () => listPhotos(normId(id)));
}

// 사진 1장 업로드 (multipart/form-data, 필드: file)
export async function POST(req: Request, { params }: Ctx) {
  const denied = checkAuth(req);
  if (denied) return denied;
  const { id } = await params;
  let file: File | null = null;
  try {
    file = (await req.formData()).get("file") as File | null;
  } catch {}
  if (!file || typeof file === "string") return NextResponse.json({ error: "사진 파일이 없어요" }, { status: 400 });
  if (!file.type.startsWith("image/")) return NextResponse.json({ error: "이미지 파일만 올릴 수 있어요" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "사진이 너무 커요 (4MB 이하)" }, { status: 413 });
  return handle(req, () => addPhoto(normId(id), file!, file!.name || "photo.jpg"));
}

// 사진 1장 삭제 (?block=블록ID)
export async function DELETE(req: Request) {
  const block = new URL(req.url).searchParams.get("block");
  return handle(req, async () => {
    if (!block) throw new Error("block 파라미터가 필요해요");
    await deletePhoto(normId(block));
    return { ok: true };
  });
}
