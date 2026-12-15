import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./supabase-config.js";

const configured = SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR-PROJECT") &&
  SUPABASE_ANON_KEY.length > 20 &&
  !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");

let client = null;
if (configured) {
  client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });
}

async function currentUser() {
  if (!client) return null;
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return null;
  return data.user;
}

async function getProfile() {
  const user = await currentUser();
  if (!user) return null;
  const { data, error } = await client.from("profiles")
    .select("id, username, display_name, avatar_url, bio, created_at")
    .eq("id", user.id).maybeSingle();
  if (error) throw error;
  return data;
}

async function register({ email, password, username, displayName }) {
  if (!client) throw new Error("Online accounts are not configured. Set Supabase URL and publishable key in src/supabase-config.js.");
  const cleanUsername = String(username || "").trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(cleanUsername)) {
    throw new Error("Username must be 3–20 characters: lowercase letters, numbers or underscores.");
  }
  const { data, error } = await client.auth.signUp({
    email: String(email).trim(),
    password,
    options: { data: { username: cleanUsername, display_name: String(displayName || username).trim().slice(0, 40) } }
  });
  if (error) throw error;
  return { needsEmailConfirmation: !data.session, user: data.user };
}

async function signIn({ email, password }) {
  if (!client) throw new Error("Online accounts are not configured. Set Supabase URL and publishable key in src/supabase-config.js.");
  const { data, error } = await client.auth.signInWithPassword({ email: String(email).trim(), password });
  if (error) throw error;
  return data.user;
}
async function signOut() {
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) throw error;
}
async function listFriends() {
  const user = await currentUser();
  if (!user) throw new Error("Sign in to view friends.");
  const { data, error } = await client.from("friendships")
    .select("id, status, requester_id, addressee_id, created_at")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const otherIds = [...new Set((data || []).map(x => x.requester_id === user.id ? x.addressee_id : x.requester_id))];
  if (!otherIds.length) return [];
  const { data: profiles, error: profileError } = await client.from("profiles")
    .select("id, username, display_name, avatar_url").in("id", otherIds);
  if (profileError) throw profileError;
  const byId = Object.fromEntries((profiles || []).map(p => [p.id, p]));
  return data.map(row => ({ ...row, person: byId[row.requester_id === user.id ? row.addressee_id : row.requester_id] || null, direction: row.requester_id === user.id ? "outgoing" : "incoming" }));
}
async function sendFriendRequest(username) {
  const user = await currentUser();
  if (!user) throw new Error("Sign in to add friends.");
  const { data: target, error: findError } = await client.from("profiles")
    .select("id, username").eq("username", String(username).trim().toLowerCase()).maybeSingle();
  if (findError) throw findError;
  if (!target) throw new Error("No player found with that username.");
  if (target.id === user.id) throw new Error("You cannot add yourself.");
  const { error } = await client.from("friendships").insert({ requester_id: user.id, addressee_id: target.id, status: "pending" });
  if (error) throw error;
}
async function respondFriendRequest(friendshipId, accept) {
  const { error } = await client.from("friendships")
    .update({ status: accept ? "accepted" : "declined" })
    .eq("id", friendshipId).eq("status", "pending");
  if (error) throw error;
}
async function listMyAchievements() {
  const user = await currentUser();
  if (!user) throw new Error("Sign in to view achievements.");
  const { data, error } = await client.from("user_achievements")
    .select("id, game_id, achievement_key, unlocked_at")
    .eq("user_id", user.id).order("unlocked_at", { ascending: false });
  if (error) throw error;
  return data || [];
}
async function getSessionState() {
  if (!client) return { configured: false, user: null, profile: null };
  const { data } = await client.auth.getSession();
  const user = data.session?.user || null;
  return { configured: true, user, profile: user ? await getProfile() : null };
}
window.saudplayOnline = {
  configured, register, signIn, signOut, getSessionState, getProfile,
  listFriends, sendFriendRequest, respondFriendRequest, listMyAchievements
};
