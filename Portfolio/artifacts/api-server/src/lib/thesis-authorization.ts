import { getPermission, getUserById } from "./user-access";
import { getThesisRecord } from "./thesis-management";

export type ThesisAccessResult =
  | { kind: "not-found" }
  | { kind: "forbidden"; thesisId: string }
  | {
      kind: "allowed";
      thesis: NonNullable<Awaited<ReturnType<typeof getThesisRecord>>>;
      isOwner: boolean;
      accessLevel: "owner" | "view" | "contribute";
    };

export async function authorizeThesis(
  userId: string,
  thesisId: string,
  required: "view" | "contribute" = "view",
): Promise<ThesisAccessResult> {
  const collaborator = await getUserById(userId);
  if (!collaborator || collaborator.closedAt || collaborator.workspaceStatus !== "active" || collaborator.role === "system_administrator") {
    return { kind: "not-found" };
  }
  const thesis = await getThesisRecord(thesisId);
  if (!thesis) return { kind: "not-found" };
  if (thesis.ownerUserId === userId && collaborator.role === "individual_investor") {
    return { kind: "allowed", thesis, isOwner: true, accessLevel: "owner" };
  }
  if (
    !collaborator ||
    collaborator.closedAt ||
    collaborator.role !== "investment_analyst"
  ) {
    return { kind: "not-found" };
  }
  const permission = await getPermission(thesisId, userId);
  if (!permission) return { kind: "not-found" };
  if (required === "contribute" && permission.accessLevel !== "contribute") {
    return { kind: "forbidden", thesisId };
  }
  return {
    kind: "allowed",
    thesis,
    isOwner: false,
    accessLevel: permission.accessLevel as "view" | "contribute",
  };
}
