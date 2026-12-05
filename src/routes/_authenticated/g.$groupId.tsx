import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Camera, MessageCircle, Search, Share2, UserPlus, FileText, Download, LogOut } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAccount } from "@/hooks/useAccount";
import { ProfileAvatar } from "@/components/profile-avatar";
import { PhotoLightbox } from "@/components/photo-lightbox";
import { RoleBadge } from "@/components/role-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { topRole } from "@/lib/identity";
import { canEditGroupInfo } from "@/lib/group-info";
import { canManageGroupMember } from "@/lib/topic3-rules";

export const Route = createFileRoute("/_authenticated/g/$groupId")({
  head: () => ({ meta: [
    { title: "Group information — BharatChat" },
    { name: "description", content: "Manage BharatChat group details, members, shared media and messaging settings." },
    { property: "og:title", content: "Group information — BharatChat" },
    { property: "og:description", content: "Your BharatChat group details, members and shared media." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: GroupInfoPage,
});

function GroupInfoPage() {
  const { groupId } = Route.useParams();
  const { userId, data: account } = useAccount();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const uploadRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [term, setTerm] = useState("");
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [messageSearch, setMessageSearch] = useState(false);
  const [messageTerm, setMessageTerm] = useState("");
  const [busy, setBusy] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const update = () => setCompact(window.scrollY > 180);
    window.addEventListener("scroll", update, { passive: true });
    update();
    return () => window.removeEventListener("scroll", update);
  }, []);

  const groupQuery = useQuery({ queryKey: ["chat", groupId], queryFn: async () => {
    const { data, error } = await supabase.from("chats").select("*").eq("id", groupId).eq("is_group", true).maybeSingle();
    if (error) throw error;
    return data;
  } });
  const memberQuery = useQuery({ queryKey: ["group-info-members", groupId], queryFn: async () => {
    const { data, error } = await supabase.from("chat_members").select("user_id, is_admin, profiles:user_id(display_name, username, avatar_url)").eq("chat_id", groupId);
    if (error) throw error;
    const ids = (data ?? []).map((row) => row.user_id);
    const roles = ids.length ? await supabase.from("user_roles").select("user_id, role").in("user_id", ids) : { data: [], error: null };
    if (roles.error) throw roles.error;
    return (data ?? []).map((row) => ({ ...row, role: topRole((roles.data ?? []).filter((r) => r.user_id === row.user_id).map((r) => r.role)) }));
  } });
  const group = groupQuery.data;
  const members = memberQuery.data ?? [];
  const isMember = members.some((m) => m.user_id === userId);
  const isAdmin = account?.isJarvis === true || members.some((m) => m.user_id === userId && m.is_admin);
  const canEdit = !!group && canEditGroupInfo(isAdmin, group.only_admins_edit);

  const peopleQuery = useQuery({ queryKey: ["group-info-add", search, userId], enabled: adding && isAdmin && search.trim().length >= 2, queryFn: async () => {
    const safe = search.trim().replace(/[%_,().]/g, "").slice(0, 60);
    if (!safe) return [];
    const { data, error } = await supabase.from("profiles").select("id, display_name, username, avatar_url").eq("is_system", false).or(`username.ilike.%${safe}%,display_name.ilike.%${safe}%`).limit(20);
    if (error) throw error;
    return data ?? [];
  } });
  const mediaQuery = useQuery({ queryKey: ["group-info-media", groupId], queryFn: async () => {
    const { data, error } = await supabase.from("messages").select("id, attachment_url, attachment_name, attachment_mime, created_at").eq("chat_id", groupId).is("deleted_at", null).not("attachment_url", "is", null).order("created_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  } });
  const messageQuery = useQuery({ queryKey: ["group-info-search", groupId, messageTerm], enabled: messageSearch && messageTerm.trim().length >= 2, queryFn: async () => {
    const safe = messageTerm.trim().replace(/[%_]/g, "").slice(0, 80);
    const { data, error } = await supabase.from("messages").select("id, content, created_at").eq("chat_id", groupId).is("deleted_at", null).ilike("content", `%${safe}%`).order("created_at", { ascending: false }).limit(50);
    if (error) throw error;
    return data ?? [];
  } });

  async function refresh() {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ["chat", groupId] }),
      cache.invalidateQueries({ queryKey: ["group-info-members", groupId] }),
      cache.invalidateQueries({ queryKey: ["chat-members", groupId] }),
      cache.invalidateQueries({ queryKey: ["chats"] }),
    ]);
  }
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try { await action(); await refresh(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not update this group."); }
    finally { setBusy(false); }
  }
  async function updateGroup(values: { name?: string; description?: string; avatar_url?: string | null; only_admins_edit?: boolean; only_admins_send?: boolean }) {
    const { error } = await supabase.from("chats").update(values).eq("id", groupId).select("id").single();
    if (error) throw error;
  }
  async function upload(file: File | undefined) {
    if (!file || !userId || !canEdit) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      toast.error("Choose a JPEG, PNG or WebP photo up to 5 MB."); return;
    }
    const path = `${userId}/${crypto.randomUUID()}.${file.type.split("/")[1]}`;
    await run(async () => {
      const { error } = await supabase.storage.from("profile-photos").upload(path, file, { contentType: file.type });
      if (error) throw error;
      try { await updateGroup({ avatar_url: path }); }
      catch (error) { await supabase.storage.from("profile-photos").remove([path]); throw error; }
      toast.success("Group photo updated");
    });
  }
  async function memberAction(targetId: string, action: "add" | "promote" | "demote" | "remove") {
    if (action === "remove" && !window.confirm("Remove this member from the group? Saved messages will remain.")) return;
    await run(async () => {
      const result = action === "add"
        ? await supabase.from("chat_members").insert({ chat_id: groupId, user_id: targetId })
        : action === "remove"
          ? await supabase.from("chat_members").delete().eq("chat_id", groupId).eq("user_id", targetId).select("user_id").single()
          : await supabase.from("chat_members").update({ is_admin: action === "promote" }).eq("chat_id", groupId).eq("user_id", targetId).select("user_id").single();
      if (result.error) throw result.error;
      setSearch(""); toast.success("Group membership updated");
    });
  }

  if (groupQuery.isLoading || memberQuery.isLoading) return <p className="p-6 text-muted-foreground">Loading group…</p>;
  if (groupQuery.error || memberQuery.error || !group || (!isMember && !account?.isJarvis)) return <div className="p-6"><p className="text-destructive">This group is unavailable or you no longer have access.</p><Button asChild variant="outline" className="mt-4"><Link to="/chats">Conversations</Link></Button></div>;

  return <div className="min-h-dvh bg-background text-foreground">
    <header className="sticky top-0 z-20 border-b border-border bg-card">
      <div className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4">
        <Button asChild variant="ghost" size="icon"><Link to="/c/$chatId" params={{ chatId: groupId }} aria-label="Back to group conversation"><ArrowLeft className="size-5" /></Link></Button>
        {compact ? <ProfileAvatar src={group.avatar_url} name={group.name} className="size-9" /> : null}
        <h1 className="min-w-0 truncate font-semibold">{compact ? group.name : "Group information"}</h1>
      </div>
    </header>
    <main className="mx-auto max-w-3xl px-4 pb-12">
      <section className="border-b border-border py-7 text-center">
        <Button variant="ghost" className="h-auto rounded-full p-0" disabled={!group.avatar_url} aria-label="View group photo" onClick={() => setPhoto(true)}><ProfileAvatar src={group.avatar_url} name={group.name} className="size-28" textClassName="text-3xl" /></Button>
        {canEdit ? <div className="mt-2 flex justify-center gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={() => uploadRef.current?.click()}><Camera className="size-4" /> Change photo</Button>{group.avatar_url ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(async () => { await updateGroup({ avatar_url: null }); })}>Remove photo</Button> : null}</div> : null}
        <input ref={uploadRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} />
        <h2 className="mt-4 break-words text-2xl font-bold">{group.name}</h2>
        <p className="mt-1 text-sm text-muted-foreground">Group · {members.length} members</p>
        <p className="mt-4 whitespace-pre-wrap break-words text-sm">{group.description || "No group bio"}</p>
        {canEdit ? <Button variant="ghost" size="sm" className="mt-2" onClick={() => { setName(group.name ?? ""); setBio(group.description ?? ""); setEditing(!editing); }}>Edit group details</Button> : null}
        {editing && canEdit ? <form className="mx-auto mt-4 max-w-md space-y-3 text-left" onSubmit={(event) => { event.preventDefault(); void run(async () => { if (!name.trim()) throw new Error("Group name is required."); await updateGroup({ name: name.trim(), description: bio.trim() }); setEditing(false); }); }}>
          <Input aria-label="Group name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} required />
          <textarea aria-label="Group bio" value={bio} maxLength={300} onChange={(e) => setBio(e.target.value)} className="w-full rounded-lg border border-input bg-background p-3 text-sm" />
          <Button type="submit" disabled={busy}>Save details</Button><Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
        </form> : null}
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <Button asChild variant="outline"><Link to="/c/$chatId" params={{ chatId: groupId }}><MessageCircle className="size-4" /> Chat</Link></Button>
          <Button variant="outline" onClick={() => void run(async () => { const url = `${window.location.origin}/g/${groupId}`; if (navigator.share) await navigator.share({ title: group.name ?? "Group", url }); else { await navigator.clipboard.writeText(url); toast.success("Group link copied; only existing members can open it"); } })}><Share2 className="size-4" /> Share</Button>
          <Button variant="outline" onClick={() => setMessageSearch(!messageSearch)}><Search className="size-4" /> Search</Button>
        </div>
        {messageSearch ? <div className="mt-4 text-left"><Input aria-label="Search group messages" placeholder="Search group messages" value={messageTerm} onChange={(e) => setMessageTerm(e.target.value)} />{messageQuery.error ? <p className="mt-2 text-destructive">Could not search messages.</p> : messageQuery.isFetching ? <p className="mt-2 text-muted-foreground">Searching…</p> : messageTerm.trim().length >= 2 && !messageQuery.data?.length ? <p className="mt-2 text-muted-foreground">No matching messages.</p> : null}<ul className="mt-3 max-h-64 overflow-auto">{messageQuery.data?.map((m) => <li key={m.id} className="border-b border-border py-3 text-sm"><p className="whitespace-pre-wrap break-words">{m.content}</p><time className="text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()}</time></li>)}</ul></div> : null}
      </section>
      <Tabs defaultValue="members" className="mt-5">
        <TabsList className="grid w-full grid-cols-3"><TabsTrigger value="members">Members</TabsTrigger><TabsTrigger value="media">Media</TabsTrigger><TabsTrigger value="settings">Settings</TabsTrigger></TabsList>
        <TabsContent value="members" className="space-y-4 pt-3">
          <div className="flex gap-2"><Input aria-label="Search group members" placeholder="Search members" value={term} onChange={(e) => setTerm(e.target.value)} />{isAdmin ? <Button variant="outline" aria-label="Add members" onClick={() => setAdding(!adding)}><UserPlus className="size-4" /></Button> : null}</div>
          {adding && isAdmin ? <div className="space-y-2 border-y border-border py-3"><Input aria-label="Find people to add" placeholder="Find people by name or username" value={search} onChange={(e) => setSearch(e.target.value)} />{peopleQuery.isFetching ? <p className="text-sm text-muted-foreground">Searching…</p> : peopleQuery.error ? <p className="text-sm text-destructive">Member search failed.</p> : search.trim().length >= 2 && !peopleQuery.data?.filter((p) => !members.some((m) => m.user_id === p.id)).length ? <p className="text-sm text-muted-foreground">No new members match.</p> : null}{peopleQuery.data?.filter((p) => !members.some((m) => m.user_id === p.id)).map((p) => <div key={p.id} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate text-sm">{p.display_name} · @{p.username}</span><Button size="sm" variant="secondary" disabled={busy} onClick={() => void memberAction(p.id, "add")}>Add</Button></div>)}</div> : null}
          <ul>{members.filter((m) => `${m.profiles?.display_name ?? ""} ${m.profiles?.username ?? ""}`.toLowerCase().includes(term.trim().toLowerCase())).map((m) => <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-3">
            <Link to="/u/$userId" params={{ userId: m.user_id }} className="flex min-w-0 flex-1 items-center gap-3"><ProfileAvatar src={m.profiles?.avatar_url} name={m.profiles?.display_name} /><span className="min-w-0"><span className="block truncate text-sm font-semibold">{m.profiles?.display_name ?? "Member"}<RoleBadge role={m.role} /></span><span className="block truncate text-xs text-muted-foreground">@{m.profiles?.username}</span></span></Link>
            {m.is_admin ? <span className="text-xs font-semibold text-primary">Group Admin</span> : null}
            {userId && canManageGroupMember(group.created_by, m.user_id, userId, isAdmin) ? <div className="flex gap-1"><Button variant="ghost" size="sm" disabled={busy} onClick={() => void memberAction(m.user_id, m.is_admin ? "demote" : "promote")}>{m.is_admin ? "Demote" : "Promote"}</Button><Button variant="ghost" size="sm" className="text-destructive" disabled={busy} onClick={() => void memberAction(m.user_id, "remove")}>Remove</Button></div> : null}
          </li>)}</ul>
        </TabsContent>
        <TabsContent value="media" className="pt-3">{mediaQuery.error ? <p className="text-destructive">Unable to load shared media.</p> : mediaQuery.isLoading ? <p className="text-muted-foreground">Loading media…</p> : !mediaQuery.data?.length ? <p className="text-sm text-muted-foreground">No shared photos or documents yet.</p> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{mediaQuery.data.map((m) => m.attachment_url ? <MediaItem key={m.id} path={m.attachment_url} name={m.attachment_name ?? "Attachment"} isImage={m.attachment_mime?.startsWith("image/") ?? false} /> : null)}</div>}</TabsContent>
        <TabsContent value="settings" className="space-y-4 pt-3">
          <label className="flex items-center justify-between gap-3 border-b border-border py-3 text-sm">Only admins can edit group info<Switch aria-label="Only admins can edit group info" checked={group.only_admins_edit} disabled={!isAdmin || busy} onCheckedChange={(checked) => void run(async () => { await updateGroup({ only_admins_edit: checked }); })} /></label>
          <label className="flex items-center justify-between gap-3 border-b border-border py-3 text-sm">Only admins can send messages<Switch aria-label="Only admins can send messages" checked={group.only_admins_send} disabled={!isAdmin || busy} onCheckedChange={(checked) => void run(async () => { await updateGroup({ only_admins_send: checked }); })} /></label>
          {group.created_by === userId ? <p className="text-sm text-muted-foreground">The group creator cannot leave or be removed.</p> : isMember ? <Button variant="destructive" disabled={busy} onClick={() => { if (!window.confirm("Leave this group? You will lose member access; saved group history will remain.")) return; void run(async () => { const { error } = await supabase.from("chat_members").delete().eq("chat_id", groupId).eq("user_id", userId ?? "").select("user_id").single(); if (error) throw error; await navigate({ to: "/chats" }); }); }}><LogOut className="size-4" /> Leave group</Button> : null}
        </TabsContent>
      </Tabs>
    </main>
    {photo && group.avatar_url ? <PhotoLightbox src={group.avatar_url} name={group.name ?? "Group"} onClose={() => setPhoto(false)} /> : null}
  </div>;
}

function MediaItem({ path, name, isImage }: { path: string; name: string; isImage: boolean }) {
  const query = useQuery({ queryKey: ["group-media-url", path], queryFn: async () => {
    const { data, error } = await supabase.storage.from("chat-attachments").createSignedUrl(path, 3600);
    if (error) throw error;
    return data.signedUrl;
  }, staleTime: 3_000_000 });
  return <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">{isImage && query.data ? <a href={query.data} target="_blank" rel="noreferrer" aria-label={`View ${name}`}><img src={query.data} alt={name} className="aspect-square w-full object-cover" loading="lazy" /></a> : <div className="flex aspect-square items-center justify-center"><FileText className="size-10 text-muted-foreground" /></div>}<div className="flex items-center gap-2 p-2"><span className="min-w-0 flex-1 truncate text-xs">{name}</span>{query.data ? <Button asChild size="icon" variant="ghost" className="size-8"><a href={query.data} target="_blank" rel="noreferrer" download={name} aria-label={`Download ${name}`}><Download className="size-4" /></a></Button> : <span className="text-xs text-muted-foreground">{query.error ? "Unavailable" : "Loading…"}</span>}</div></div>;
}