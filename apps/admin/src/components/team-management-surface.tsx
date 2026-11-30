"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCard, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ContactRowsSkeleton } from "@/components/loading-skeletons";
import { useActiveBusiness } from "@/hooks/use-active-business";
import { formatDateTime } from "@/lib/locale";
import { requestJson } from "@/lib/request-json";

type Member = { membershipId: string; userId: string; name: string | null; email: string | null; role: string; status: string; joinedAt: string };
type Invitation = { invitationId: string; email: string; role: string; status: string; expiresAt: string; invitedAt: string; transfersOwnership: boolean };
type TeamResponse = {
  members: Member[];
  invitations: Invitation[];
  summary: { totalMembers: number; activeMembers: number; owners: number; admins: number; pendingInvitations: number };
  pagination: { total: number; invitationTotal: number; hasNext: boolean };
};
type ActivityEvent = { id: string; eventType: string; actorUserId: string | null; entityType: string; entityId: string | null; payload: Record<string, unknown>; createdAt: string };

const TABS = ["overview", "members", "invitations", "roles", "activity"] as const;
const ASSIGNABLE = ["viewer", "scheduler", "business_admin"] as const;
const ROLE_RANKS = [
  ["viewer", "10"],
  ["scheduler", "20"],
  ["business_admin", "30"],
  ["business_owner", "40"],
  ["platform_admin", "50"],
] as const;

/** Team management built on the existing membership and invitation APIs. */
export function TeamManagementSurface() {
  const { i18n, t } = useTranslation("settings");
  const { business } = useActiveBusiness();
  const queryClient = useQueryClient();
  const businessId = business?.businessId ?? "";
  const canManage = Boolean(business && ["business_owner", "business_admin"].includes(business.role));
  const [tab, setTab] = useState<(typeof TABS)[number]>("overview");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("recent");
  const [pageIndex, setPageIndex] = useState(0);
  const [removing, setRemoving] = useState<Member | null>(null);
  const pageSize = 20;

  const queryString = () => {
    const params = new URLSearchParams({ businessId, limit: String(pageSize), offset: String(pageIndex * pageSize) });
    if (search.trim()) params.set("search", search.trim());
    if (role) params.set("role", role);
    if (status) params.set("status", status);
    if (sort !== "recent") params.set("sort", sort);
    return params.toString();
  };
  const team = useQuery({
    queryKey: ["team-management", businessId, search, role, status, sort, pageIndex],
    queryFn: () => requestJson<TeamResponse>(`/api/team?${queryString()}`),
    enabled: Boolean(businessId),
  });
  const activity = useQuery({
    queryKey: ["team-activity", businessId],
    queryFn: () => requestJson<{ events: ActivityEvent[] }>(`/api/team/activity?businessId=${encodeURIComponent(businessId)}`),
    enabled: Boolean(businessId) && tab === "activity" && canManage,
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["team-management", businessId] });

  const changeRole = useMutation({
    mutationFn: ({ membershipId, role: next }: { membershipId: string; role: string }) => requestJson("/api/team", { method: "PATCH", body: JSON.stringify({ membershipId, role: next }) }),
    onSuccess: () => { toast.success(t("teamManagement.members.changed")); refresh(); void queryClient.invalidateQueries({ queryKey: ["team-activity", businessId] }); },
    onError: () => toast.error(t("teamManagement.members.changeFailed")),
  });
  const removeMember = useMutation({
    mutationFn: (membershipId: string) => requestJson("/api/team", { method: "DELETE", body: JSON.stringify({ membershipId }) }),
    onSuccess: () => { setRemoving(null); toast.success(t("teamManagement.members.removed")); refresh(); },
  });
  const resend = useMutation({
    mutationFn: (invitationId: string) => requestJson(`/api/team/invitations/${encodeURIComponent(invitationId)}/resend?businessId=${encodeURIComponent(businessId)}`, { method: "POST", body: JSON.stringify({}) }),
    onSuccess: () => { toast.success(t("teamManagement.invitations.resent")); refresh(); },
    onError: () => toast.error(t("teamManagement.invitations.resendFailed")),
  });
  const revoke = useMutation({
    mutationFn: (invitationId: string) => requestJson("/api/team", { method: "DELETE", body: JSON.stringify({ invitationId }) }),
    onSuccess: () => { toast.success(t("teamManagement.invitations.revoked")); refresh(); },
  });

  const summary = team.data?.summary;
  const members = team.data?.members ?? [];
  const invitations = team.data?.invitations ?? [];
  const total = team.data?.pagination.total ?? 0;

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-1"><h1 className="type-page-title">{t("teamManagement.title")}</h1><p className="type-body-muted">{t("teamManagement.description")}</p></div>
      <Tabs onValueChange={(value) => setTab(value as (typeof TABS)[number])} value={tab}>
        <TabsList>{TABS.map((name) => <TabsTrigger key={name} value={name}>{t(`teamManagement.tabs.${name}`)}</TabsTrigger>)}</TabsList>

        <TabsContent value="overview">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {([
              ["totalMembers", summary?.totalMembers],
              ["activeMembers", summary?.activeMembers],
              ["pendingInvitations", summary?.pendingInvitations],
              ["owners", summary?.owners],
              ["admins", summary?.admins],
            ] as const).map(([key, value]) => <Card key={key}><CardContent className="flex flex-col gap-1"><span className="type-meta">{t(`teamManagement.overview.${key}`)}</span><span className="type-metric-sm">{team.isLoading ? "—" : value ?? 0}</span></CardContent></Card>)}
          </div>
          <Card><CardContent className="flex flex-col gap-2"><h2 className="type-section-title">{t("teamManagement.overview.recentActivity")}</h2>{(activity.data?.events ?? []).slice(0, 5).map((event) => <div className="flex justify-between gap-2" key={event.id}><span className="type-body">{t(`teamManagement.activity.${event.eventType}`, { defaultValue: event.eventType })}</span><span className="type-meta">{formatDateTime(event.createdAt, i18n.language, { dateStyle: "medium", timeStyle: "short" })}</span></div>)}{!activity.data?.events.length ? <p className="type-body-muted">{t("teamManagement.activity.empty")}</p> : null}</CardContent></Card>
        </TabsContent>

        <TabsContent value="members">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <Input aria-label={t("teamManagement.directory.search")} className="w-full lg:max-w-xs" onChange={(event) => { setSearch(event.target.value); setPageIndex(0); }} placeholder={t("teamManagement.directory.search")} value={search} />
            <Input aria-label={t("teamManagement.directory.allRoles")} className="w-full lg:w-36" onChange={(event) => { setRole(event.target.value); setPageIndex(0); }} placeholder={t("teamManagement.directory.allRoles")} value={role} />
            <Input aria-label={t("teamManagement.directory.allStatuses")} className="w-full lg:w-36" onChange={(event) => { setStatus(event.target.value); setPageIndex(0); }} placeholder={t("teamManagement.directory.allStatuses")} value={status} />
            <Select items={[{ value: "recent", label: t("teamManagement.directory.sortRecent") }, { value: "name", label: t("teamManagement.directory.sortName") }]} onValueChange={(value) => setSort(typeof value === "string" ? value : "recent")} value={sort}>
              <SelectTrigger aria-label={t("teamManagement.directory.sort")} className="w-full lg:w-40"><SelectValue /></SelectTrigger>
              <SelectContent><SelectGroup>{[{ value: "recent", label: t("teamManagement.directory.sortRecent") }, { value: "name", label: t("teamManagement.directory.sortName") }].map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectGroup></SelectContent>
            </Select>
          </div>
          {team.isError ? <Card><CardContent className="type-body text-destructive" role="alert">{t("teamManagement.directory.failed")}</CardContent></Card> : null}
          <TableCard>
            <Table className="w-full table-fixed"><colgroup><col className="w-40" /><col className="w-1/3" /><col className="w-32" /><col className="w-24" /><col className="w-32" /><col className="w-40" /></colgroup>
              <TableHeader><TableRow><TableHead>{t("teamManagement.directory.name")}</TableHead><TableHead>{t("teamManagement.directory.email")}</TableHead><TableHead>{t("teamManagement.directory.role")}</TableHead><TableHead>{t("teamManagement.directory.status")}</TableHead><TableHead>{t("teamManagement.directory.joined")}</TableHead><TableHead>{t("teamManagement.directory.actions")}</TableHead></TableRow></TableHeader>
              <TableBody aria-busy={team.isLoading || undefined}>
                {team.isLoading ? <ContactRowsSkeleton rows={5} /> : null}
                {!team.isLoading && members.map((member) => <TableRow key={member.membershipId}>
                  <TableCell>{member.name ?? "—"}</TableCell>
                  <TableCell className="truncate">{member.email ?? "—"}</TableCell>
                  <TableCell>{t(`teamManagement.roles.${member.role}`, { defaultValue: member.role })}</TableCell>
                  <TableCell>{t(`teamManagement.roles.${member.status}`, { defaultValue: member.status })}</TableCell>
                  <TableCell>{formatDateTime(member.joinedAt, i18n.language, { dateStyle: "medium" })}</TableCell>
                  <TableCell className="flex flex-wrap gap-1">
                    {canManage && member.status === "active" && member.role !== "business_owner" ? <Select items={ASSIGNABLE.map((value) => ({ value, label: t(`teamManagement.roles.${value}`) }))} onValueChange={(value) => { if (typeof value === "string") changeRole.mutate({ membershipId: member.membershipId, role: value }); }} value={ASSIGNABLE.includes(member.role as (typeof ASSIGNABLE)[number]) ? member.role : "viewer"}><SelectTrigger className="h-8 w-28"><SelectValue /></SelectTrigger><SelectContent><SelectGroup>{ASSIGNABLE.map((value) => <SelectItem key={value} value={value}>{t(`teamManagement.roles.${value}`)}</SelectItem>)}</SelectGroup></SelectContent></Select> : null}
                    {canManage && member.status === "active" && member.role !== "business_owner" ? <Button disabled={removeMember.isPending} onClick={() => setRemoving(member)} size="sm" variant="destructive">{t("teamManagement.members.remove")}</Button> : null}
                  </TableCell>
                </TableRow>)}
                {!team.isLoading && !members.length ? <TableRow><TableCell className="h-24 text-center" colSpan={6}><EmptyState title={t("teamManagement.directory.empty")} /></TableCell></TableRow> : null}
              </TableBody>
            </Table>
          </TableCard>
          <div className="flex items-center justify-between gap-2"><span className="type-body-muted">{Math.min(pageIndex * pageSize + 1, total)}-{Math.min((pageIndex + 1) * pageSize, total)} / {total}</span><div className="flex gap-2"><Button disabled={pageIndex === 0} onClick={() => setPageIndex((value) => value - 1)} size="sm" variant="outline">{t("teamManagement.directory.previous")}</Button><Button disabled={!team.data?.pagination.hasNext} onClick={() => setPageIndex((value) => value + 1)} size="sm" variant="outline">{t("teamManagement.directory.next")}</Button></div></div>
        </TabsContent>

        <TabsContent value="invitations">
          <Card><CardContent className="flex flex-col gap-2">
            <h2 className="type-section-title">{t("teamManagement.invitations.title")}</h2>
            {invitations.map((invitation) => <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2" key={invitation.invitationId}>
              <div className="flex flex-col"><span className="type-body">{invitation.email}</span><span className="type-meta">{t(`teamManagement.roles.${invitation.role}`)} · {t(`teamManagement.roles.${invitation.status}`)} · {t("teamManagement.invitations.expires")} {formatDateTime(invitation.expiresAt, i18n.language, { dateStyle: "medium" })}</span></div>
              {canManage && invitation.status === "pending" ? <div className="flex gap-2"><Button disabled={resend.isPending} onClick={() => resend.mutate(invitation.invitationId)} size="sm" variant="outline">{t("teamManagement.invitations.resend")}</Button><Button disabled={revoke.isPending} onClick={() => revoke.mutate(invitation.invitationId)} size="sm" variant="destructive">{t("teamManagement.invitations.revoke")}</Button></div> : null}
            </div>)}
            {!invitations.length ? <EmptyState title={t("teamManagement.invitations.noInvitations")} /> : null}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="roles">
          <Card><CardContent className="flex flex-col gap-3">
            <h2 className="type-section-title">{t("teamManagement.permissions.title")}</h2>
            <p className="type-body-muted">{t("teamManagement.permissions.description")}</p>
            {ROLE_RANKS.map(([role, rank]) => <div className="flex flex-wrap justify-between gap-2 rounded-md border px-3 py-2" key={role}><span className="type-body">{t(`teamManagement.roles.${role}`)}</span><span className="type-meta">{t("teamManagement.permissions.rank")}: {rank}</span></div>)}
            <div className="flex flex-col gap-1"><span className="type-body">{t("teamManagement.permissions.teamManagement")}</span><span className="type-body-muted">{t("teamManagement.permissions.minimum")}: {t("teamManagement.roles.business_admin")}</span></div>
            <div className="flex flex-col gap-1"><span className="type-body">{t("teamManagement.permissions.billingManagement")}</span><span className="type-body-muted">{t("teamManagement.permissions.minimum")}: {t("teamManagement.roles.business_admin")}</span></div>
            <p className="type-body">{t("teamManagement.permissions.ownerSafety")}</p>
            <p className="type-body-muted">{t("teamManagement.permissions.accessNote")}</p>
            <p className="type-body-muted">{t("teamManagement.permissions.customRoles")}</p>
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="activity">
          <Card><CardContent className="flex flex-col gap-2">
            <h2 className="type-section-title">{t("teamManagement.activity.title")}</h2>
            {!canManage ? <p className="type-body-muted">{t("teamManagement.directory.failed")}</p> : null}
            {activity.data?.events.map((event) => <div className="flex flex-wrap justify-between gap-2 rounded-md border px-3 py-2" key={event.id}><span className="type-body">{t(`teamManagement.activity.${event.eventType}`, { defaultValue: event.eventType })}</span><span className="type-meta">{formatDateTime(event.createdAt, i18n.language, { dateStyle: "medium", timeStyle: "short" })}</span></div>)}
            {canManage && !activity.data?.events.length ? <EmptyState title={t("teamManagement.activity.empty")} /> : null}
          </CardContent></Card>
        </TabsContent>
      </Tabs>
      <ConfirmActionDialog cancelLabel="Cancel" confirmLabel={t("teamManagement.members.remove")} description={t("teamManagement.members.removeDescription")} onConfirm={async () => { if (removing) await removeMember.mutateAsync(removing.membershipId); }} onOpenChange={(open) => { if (!open) setRemoving(null); }} open={Boolean(removing)} title={t("teamManagement.members.removeTitle")} />
    </div>
  );
}
