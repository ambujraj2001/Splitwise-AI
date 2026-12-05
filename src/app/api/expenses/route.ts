import { saveExpense } from "@/lib/splitwise/save-expense";
import type { ExpenseDraft } from "@/lib/splitwise/expense-draft";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const draft = (await req.json()) as ExpenseDraft;
  const result = await saveExpense(supabase, user.id, draft);
  if (result.error) {
    return Response.json({ error: result.error }, { status: 400 });
  }
  return Response.json(result);
}
