export function ResearchPermissionNote({ accessLevel }: { accessLevel: string | null | undefined }) {
  if (accessLevel !== 'view' && accessLevel !== 'contribute') return null;
  return <aside className="research-permission-note" data-testid={`note-research-${accessLevel}`}>
    <b>{accessLevel === 'contribute' ? 'Contribute access' : 'View access'}</b>
    <p>{accessLevel === 'contribute'
      ? 'You can add Research Evidence to this thesis. The thesis owner’s reasoning, assumptions, risks, status, and sharing settings remain read-only.'
      : 'You can review this thesis and its research, but you cannot make changes.'}</p>
  </aside>;
}
