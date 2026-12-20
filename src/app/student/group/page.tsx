"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Lightbulb, MailPlus, Users, X } from "lucide-react";
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Input, StatusBadge } from "@/components/ui";
import { useToast } from "@/hooks/use-toast";
import {
  acceptGroupInvitation,
  declineGroupInvitation,
  getMyGroups,
  getStudentInvitations,
  sendGroupInvitation,
  type GroupWorkflow,
  type InvitationsOverview,
} from "@/services/lifecycle-api";

export default function MyGroupPage() {
  const { toast } = useToast();
  const [groups, setGroups] = useState<GroupWorkflow[]>([]);
  const [invitations, setInvitations] = useState<InvitationsOverview>({ received: [], sent: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [inviteRegByGroup, setInviteRegByGroup] = useState<Record<string, string>>({});
  const [invitingGroupId, setInvitingGroupId] = useState<string | null>(null);
  const [respondingId, setRespondingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true); setError(null);
    void Promise.all([
      getMyGroups(),
      getStudentInvitations().catch(() => ({ received: [], sent: [] }) as InvitationsOverview),
    ])
      .then(([rows, inv]) => {
        if (!active) return;
        setGroups(rows);
        setInvitations(inv);
      })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Could not load your group records."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const handleInvite = async (groupId: string) => {
    const reg = (inviteRegByGroup[groupId] ?? "").trim();
    if (!reg) return;
    setInvitingGroupId(groupId);
    try {
      await sendGroupInvitation(groupId, reg);
      toast("success", "Invitation sent", `Invited ${reg} to join your group.`);
      setInviteRegByGroup(prev => ({ ...prev, [groupId]: "" }));
      setReloadKey(key => key + 1);
    } catch (reason) {
      toast("error", "Could not send invitation", reason instanceof Error ? reason.message : undefined);
    } finally {
      setInvitingGroupId(null);
    }
  };

  const handleRespond = async (invitationId: string, action: "accept" | "decline") => {
    setRespondingId(invitationId);
    try {
      if (action === "accept") {
        await acceptGroupInvitation(invitationId);
        toast("success", "Invitation accepted", "You have joined the group.");
      } else {
        await declineGroupInvitation(invitationId);
        toast("info", "Invitation declined");
      }
      setReloadKey(key => key + 1);
    } catch (reason) {
      toast("error", "Could not process invitation", reason instanceof Error ? reason.message : undefined);
    } finally {
      setRespondingId(null);
    }
  };

  const activeGroups = groups.filter(group => group.status.toLowerCase() === "active");
  const proposals = groups.filter(group => group.formationMethod === "StudentProposal");
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">My group</h2>
        <p className="mt-1 text-sm text-ink-soft">Group membership and proposal status from the application database.</p>
      </div>
      {loading ? <p role="status" className="text-sm text-ink-soft">Loading your groups…</p> : null}
      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
          <button type="button" className="ml-3 underline" onClick={() => setReloadKey(key => key + 1)}>Retry</button>
        </div>
      ) : null}
      {!loading && !error && invitations.received.length > 0 ? (
        <Card>
          <CardHeader title="Received group invitations" subtitle="Accepting adds you to the group for that academic session" />
          <ul className="divide-y divide-line/70">
            {invitations.received.map(inv => (
              <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink">{inv.projectTitle ?? "Group invitation"}</p>
                    <StatusBadge status={inv.status.toLowerCase()} />
                  </div>
                  <p className="mt-0.5 text-xs text-ink-soft">
                    {inv.academicSessionName} · Invited by {inv.invitedByName}
                  </p>
                </div>
                {inv.status === "Pending" ? (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      loading={respondingId === inv.id}
                      onClick={() => void handleRespond(inv.id, "decline")}
                    >
                      <X className="h-3.5 w-3.5" /> Decline
                    </Button>
                    <Button
                      size="sm"
                      loading={respondingId === inv.id}
                      onClick={() => void handleRespond(inv.id, "accept")}
                    >
                      <Check className="h-3.5 w-3.5" /> Accept
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {!loading && !error && !groups.length ? (
        <Card className="p-8">
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No group yet"
            body="Start by submitting a group proposal."
            action={<Link href="/student/propose"><Button><Lightbulb className="h-4 w-4" /> Propose a group</Button></Link>}
          />
        </Card>
      ) : null}
      {activeGroups.map(group => (
        <Card key={group.id}>
          <CardHeader
            title={group.projectTitle ?? "Project not specified"}
            subtitle={group.academicSessionName}
            action={
              <div className="flex items-center gap-2">
                {group.advisorName ? <Badge tone="sky">Advisor: {group.advisorName}</Badge> : <Badge tone="amber">Advisor unassigned</Badge>}
                <StatusBadge status={group.status.toLowerCase()} />
              </div>
            }
          />
          <div className="px-5 py-5">
            <p className="whitespace-pre-line text-sm text-ink-soft">{group.projectDescription ?? "No project description recorded."}</p>
            <p className="mt-3 whitespace-pre-line text-sm text-ink-soft">{group.projectObjectives ?? "No objectives recorded."}</p>
            <h3 className="mt-5 text-xs font-bold uppercase text-stone-500">Members ({group.members.length})</h3>
            <div className="mt-3 flex flex-wrap gap-3">
              {group.members.map(member => (
                <span key={member.studentId} className="inline-flex items-center gap-2 rounded-lg border border-line p-2 text-sm">
                  <Avatar name={member.fullName} size="xs" />
                  <span>
                    {member.fullName}
                    <span className="block text-xs text-ink-soft">{member.registrationNumber} · {member.email}</span>
                  </span>
                </span>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line/70 pt-4">
              <Input
                value={inviteRegByGroup[group.id] ?? ""}
                onChange={e => setInviteRegByGroup(prev => ({ ...prev, [group.id]: e.target.value }))}
                placeholder="Invite teammate by registration number (e.g. FA22-BCS-002)"
                className="max-w-sm"
              />
              <Button
                size="sm"
                variant="outline"
                loading={invitingGroupId === group.id}
                disabled={!(inviteRegByGroup[group.id] ?? "").trim()}
                onClick={() => void handleInvite(group.id)}
              >
                <MailPlus className="h-3.5 w-3.5" /> Send invite
              </Button>
            </div>
          </div>
        </Card>
      ))}
      {proposals.length ? (
        <div className="space-y-3">
          <h3 className="font-display text-lg font-semibold">Proposals</h3>
          {proposals.map(proposal => (
            <Card key={proposal.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-ink">{proposal.projectTitle ?? "Project proposal"}</p>
                  <p className="mt-1 text-xs text-ink-soft">{proposal.academicSessionName} · {proposal.formationMethod}</p>
                </div>
                <StatusBadge status={proposal.status.toLowerCase()} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {proposal.members.map(member => (
                  <Badge key={member.studentId} tone="stone">{member.fullName} · {member.registrationNumber}</Badge>
                ))}
              </div>
              {proposal.status === "PendingApproval" ? (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
                  <Input
                    value={inviteRegByGroup[proposal.id] ?? ""}
                    onChange={e => setInviteRegByGroup(prev => ({ ...prev, [proposal.id]: e.target.value }))}
                    placeholder="Invite teammate by registration number"
                    className="max-w-xs"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    loading={invitingGroupId === proposal.id}
                    disabled={!(inviteRegByGroup[proposal.id] ?? "").trim()}
                    onClick={() => void handleInvite(proposal.id)}
                  >
                    <MailPlus className="h-3.5 w-3.5" /> Invite
                  </Button>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      ) : null}

      {!loading && !error && invitations.sent.length > 0 ? (
        <Card>
          <CardHeader title="Sent invitations" subtitle="Teammate invitations sent from your group" />
          <ul className="divide-y divide-line/70">
            {invitations.sent.map(inv => (
              <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm">
                <div>
                  <span className="font-medium text-ink">{inv.invitedStudentName}</span>
                  <span className="ml-2 text-xs text-ink-soft">{inv.invitedStudentRegistrationNumber} · {inv.projectTitle ?? inv.academicSessionName}</span>
                </div>
                <StatusBadge status={inv.status.toLowerCase()} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
