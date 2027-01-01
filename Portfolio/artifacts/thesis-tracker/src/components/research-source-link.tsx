import React, { type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { safeResearchHref } from "@workspace/api-zod/research-url";

export function ResearchSourceLink({ sourceUrl, children, testId }: {
  sourceUrl?: string | null;
  children: ReactNode;
  testId?: string;
}) {
  const href = safeResearchHref(sourceUrl);
  return href
    ? <a href={href} target="_blank" rel="noopener noreferrer" data-testid={testId}>{children} <ExternalLink size={12} /></a>
    : <>{children}</>;
}
