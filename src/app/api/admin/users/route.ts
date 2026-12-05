import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

async function requireAdmin() {
  const jar = await cookies();
  return jar.get("sw_admin")?.value === "1";
}

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = await createServiceClient();
  const { data, error } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const users = (data.users ?? []).map((u) => ({
    id: u.id,
    email: u.email,
    name: (u.user_metadata?.full_name as string) || "",
    created_at: u.created_at,
  }));

  return NextResponse.json({ users });
}

export async function PATCH(req: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as {
    userId?: string;
    password?: string;
  };

  if (!body.userId || !body.password || body.password.length < 6) {
    return NextResponse.json(
      { error: "userId and password (min 6 chars) required" },
      { status: 400 },
    );
  }

  const supabase = await createServiceClient();
  const { error } = await supabase.auth.admin.updateUserById(body.userId, {
    password: body.password,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
