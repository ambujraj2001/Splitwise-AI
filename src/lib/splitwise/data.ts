import type { SupabaseClient } from "@supabase/supabase-js";
import type { Profile } from "@/types/database";

export async function getCurrentProfile(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  return data as Profile | null;
}

export async function getAcceptedFriends(
  supabase: SupabaseClient,
  userId: string,
) {
  const { data: friendships } = await supabase
    .from("friendships")
    .select("*")
    .eq("status", "accepted")
    .or(`user_id.eq.${userId},friend_id.eq.${userId}`);

  const otherIds = (friendships ?? []).map((f) =>
    f.user_id === userId ? f.friend_id : f.user_id,
  );
  if (!otherIds.length) return [] as Profile[];

  const { data: profiles } = await supabase
    .from("profiles")
    .select("*")
    .in("id", otherIds)
    .order("full_name");
  return (profiles ?? []) as Profile[];
}

export async function getPendingFriendRequests(
  supabase: SupabaseClient,
  userId: string,
) {
  const { data } = await supabase
    .from("friendships")
    .select("*, profiles:user_id(id, full_name, email, avatar_url)")
    .eq("friend_id", userId)
    .eq("status", "pending");
  return data ?? [];
}

export async function getUserGroups(supabase: SupabaseClient, userId: string) {
  const { data: memberships } = await supabase
    .from("group_members")
    .select("group_id, role, groups(*)")
    .eq("user_id", userId);
  return (memberships ?? [])
    .map((m) => ({
      ...(m.groups as unknown as Record<string, unknown>),
      role: m.role,
    }))
    .filter(Boolean);
}
