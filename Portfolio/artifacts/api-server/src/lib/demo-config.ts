export const fixedDemoUserIds = ["demo-investor", "demo-analyst", "demo-admin"] as const;
export const managementDemoUserIds = ["demo-management-jordan", "demo-management-avery"] as const;
export const demoFixtureUserIds: readonly string[] = [...fixedDemoUserIds, ...managementDemoUserIds];

// Fail closed in every environment. NODE_ENV never enables anonymous demo access.
export function isDemoAccessEnabled(): boolean {
  return process.env.CLASSROOM_DEMO_ENABLED === "true";
}

export function isDemoFixtureUserId(id: string): boolean {
  return demoFixtureUserIds.includes(id);
}
