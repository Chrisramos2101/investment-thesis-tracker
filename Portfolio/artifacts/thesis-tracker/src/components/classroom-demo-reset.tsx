import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useResetClassroomDemo } from '@workspace/api-client-react';
import { LoaderCircle, ShieldAlert } from 'lucide-react';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from '@/components/ui/alert-dialog';

export function ClassroomDemoReset() {
  const [open, setOpen] = useState(false);
  const [restored, setRestored] = useState(false);
  const reset = useResetClassroomDemo();
  const client = useQueryClient();
  return (
    <section className="panel classroom-reset-panel" aria-labelledby="classroom-demo-title">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">SESSION DEMO</div>
          <h2 className="font-display" id="classroom-demo-title">Reset Demo Data</h2>
        </div>
        <ShieldAlert size={20} aria-hidden="true" />
      </div>
      <p>Restore the original sample theses, research, permissions and accounts.</p>
      <p className="quiet-copy">This clears demo changes for this browser session. It cannot be undone.</p>
      {restored && <p className="inline-success" role="status" data-testid="status-demo-reset">Demo restored to its original state.</p>}
      <button className="btn btn-danger" data-testid="button-reset-demo" onClick={() => {
        reset.reset();
        setRestored(false);
        setOpen(true);
      }}>Reset Demo Data</button>
      <AlertDialog open={open} onOpenChange={value => { if (!reset.isPending) setOpen(value); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset the demo for your session?</AlertDialogTitle>
            <AlertDialogDescription>
              This session will lose all changes, including new theses, research and account edits. The original sample data will be restored. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {reset.isError && <p className="inline-error" role="alert">Demo could not be restored. No partial reset was saved. Please try again.</p>}
          <AlertDialogFooter>
            <AlertDialogCancel className="btn btn-outline" disabled={reset.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction className="btn btn-danger" disabled={reset.isPending} onClick={event => {
              event.preventDefault();
              reset.mutate(undefined, {
                onSuccess: async () => {
                  setOpen(false);
                  setRestored(true);
                  const affected = { predicate: (query: { queryKey: readonly unknown[] }) =>
                    typeof query.queryKey[0] === 'string'
                    && /^\/api\/(theses|research|users|dashboard|auth\/me)(\/|$)/.test(query.queryKey[0]) };
                  await client.cancelQueries(affected);
                  await client.invalidateQueries(affected);
                },
              });
            }}>
              {reset.isPending && <LoaderCircle size={15} className="spin" aria-hidden="true" />}
              {reset.isPending ? 'Restoring…' : 'Reset Demo Data'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
