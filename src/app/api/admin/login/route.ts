import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const body = (await req.json()) as { id?: string; password?: string };
  const expected = process.env.ADMIN_PASSWORD || "admin2026";
  if (body.id && body.id.trim().toLowerCase() !== "admin") {
    return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  }

  if (!body.password || body.password !== expected) {
    return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set("sw_admin", "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
  return res;
}
