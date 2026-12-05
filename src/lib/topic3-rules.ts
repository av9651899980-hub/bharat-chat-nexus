export const OWNER_PROTOCOLS = ["lockdown", "registration_freeze", "mute_groups", "broadcast_freeze"] as const;
export type OwnerProtocol = (typeof OWNER_PROTOCOLS)[number];

export function canDelegatePermission(isOwner: boolean, actorPermissions: string[], permission: string) {
  return isOwner || (permission !== "manage_permissions" && actorPermissions.includes(permission));
}

export function canManageGroupMember(creatorId: string | null, targetId: string, actorId: string, isAdmin: boolean) {
  return isAdmin && targetId !== creatorId && targetId !== actorId;
}