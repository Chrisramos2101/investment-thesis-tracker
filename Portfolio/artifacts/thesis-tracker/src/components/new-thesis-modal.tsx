import { useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation } from 'wouter';
import { ArrowRight, LoaderCircle, Plus, Trash2, X } from 'lucide-react';
import { getGetDashboardQueryKey, getListThesesQueryKey, useCreateThesis, type RiskInput, type ThesisStatus } from '@workspace/api-client-react';
import { withTicker } from './ticker';
import { Form } from '@/components/ui/form';

type ThesisForm = {
  title: string;
  investmentName: string;
  reasoning: string;
  status: ThesisStatus;
  assumptionText: string;
  risks: RiskInput[];
};
const emptyRisk = (): RiskInput => ({ description: '', severity: 'medium', mitigation: '' });

export function NewThesisModal({ close }: { close: () => void }) {
  const form = useForm<ThesisForm>({
    defaultValues: { title: '', investmentName: '', reasoning: '', status: 'active', assumptionText: '', risks: [emptyRisk()] },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'risks' });
  const [ticker,setTicker]=useState("");
  const [error, setError] = useState('');
  const create = useCreateThesis();
  const client = useQueryClient();
  const [, setLocation] = useLocation();
  const submit = form.handleSubmit((values) => {
    setError('');
    const assumptions = values.assumptionText.split(/\r?\n/).map(item => item.trim()).filter(Boolean);
    if (assumptions.length > 30) { setError('Use up to 30 assumptions.'); return; }
    let invalidRisk = false;
    const risks = values.risks.flatMap((risk, index) => {
      const description = risk.description.trim();
      const mitigation = risk.mitigation.trim();
      if (!description && !mitigation) return [];
      if (!description || !mitigation) {
        form.setError(`risks.${index}.${!description ? 'description' : 'mitigation'}`, { message: 'Complete the risk description and Mitigation / Watch For, or remove this risk.' });
        invalidRisk = true;
      }
      return [{ description, mitigation, severity: risk.severity }];
    });
    if (invalidRisk) return;
    const company=withTicker(values.investmentName,ticker);
    if(!company){setError("Use 1–5 ticker letters and keep the company with its ticker within 140 characters.");return;}
    create.mutate({ data: {
      title: values.title.trim(), investmentName: company, reasoning: values.reasoning.trim(), status: values.status,
      assumptions: assumptions.map(description => ({ description, status: 'active' })), risks,
    } }, {
      onSuccess: (thesis) => {
        client.invalidateQueries({ queryKey: getListThesesQueryKey() });
        client.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
        setLocation(`/theses/${thesis.id}`);
      },
      onError: () => setError('Could not create this thesis. Please try again.'),
    });
  });
  const required = { required: 'This field is required.', validate: (value: string) => !!value.trim() || 'This field is required.' };
  return <Form {...form}>
    <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && !create.isPending && close()}>
      <form className="modal-card" role="dialog" aria-modal="true" aria-labelledby="new-thesis-heading" onSubmit={submit}>
        <div className="modal-head"><div><div className="eyebrow">NEW INVESTMENT THESIS</div><h2 id="new-thesis-heading" className="font-display">Start with the case.</h2></div><button type="button" className="icon-btn" onClick={close} aria-label="Close" disabled={create.isPending} data-testid="button-close-new-thesis"><X size={18} /></button></div>
        <label>Thesis title *<input autoFocus required {...form.register('title', required)} placeholder="The durable advantage is…" maxLength={140} data-testid="input-thesis-title" /></label>
        <label>Investment / company *<input required {...form.register('investmentName', required)} placeholder="e.g. Microsoft" maxLength={140} data-testid="input-investment-name" /></label>
        <label>US stock ticker <span className="field-hint">Optional · saved with the company name</span><input value={ticker} onChange={e=>setTicker(e.target.value.trim().toUpperCase())} maxLength={5} placeholder="e.g. AMZN" data-testid="input-ticker" /></label>
        <label>Your reasoning *<textarea required {...form.register('reasoning', required)} placeholder="What is the market missing? What makes this opportunity durable?" rows={4} maxLength={12000} data-testid="input-thesis-reasoning" /></label>
        {(form.formState.errors.title || form.formState.errors.investmentName || form.formState.errors.reasoning) && <p className="form-error" role="alert">Complete the title, company, and reasoning.</p>}
        <label>Thesis status<select {...form.register('status')} data-testid="select-new-thesis-status"><option value="active">Active</option><option value="under_review">Under Review</option><option value="archived">Archived</option></select></label>
        <label>Assumptions <span className="field-hint">One per line · optional</span><textarea {...form.register('assumptionText')} placeholder="What needs to be true for the case to hold?" rows={2} data-testid="input-initial-assumptions" /></label>
        <div className="initial-risks">
          <div className="initial-risks-heading">Risks <span className="field-hint">Optional</span></div>
          {fields.map((field, index) => <fieldset className="initial-risk-entry" key={field.id} data-testid={`initial-risk-${index}`}>
            <legend>Risk {index + 1}</legend>
            <label>Risk description<textarea {...form.register(`risks.${index}.description`)} maxLength={2000} rows={2} placeholder="What could invalidate the case?" data-testid={`input-initial-risk-description-${index}`} /></label>
            <label>Severity<select {...form.register(`risks.${index}.severity`)} data-testid={`select-initial-risk-severity-${index}`}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label>
            <label>Mitigation / Watch For<textarea {...form.register(`risks.${index}.mitigation`)} maxLength={2000} rows={2} placeholder="How will you monitor or reduce this risk?" data-testid={`input-initial-risk-mitigation-${index}`} /></label>
            {(form.formState.errors.risks?.[index]?.description || form.formState.errors.risks?.[index]?.mitigation) && <p className="form-error" role="alert" data-testid={`error-initial-risk-${index}`}>Complete the risk description and Mitigation / Watch For, or remove this risk.</p>}
            <button type="button" className="btn btn-quiet" onClick={() => remove(index)} disabled={create.isPending} aria-label={`Remove risk ${index + 1}`} data-testid={`button-remove-initial-risk-${index}`}><Trash2 size={13} /> Remove risk</button>
          </fieldset>)}
          <button type="button" className="btn btn-outline" disabled={fields.length >= 30 || create.isPending} onClick={() => append(emptyRisk())} data-testid="button-add-initial-risk"><Plus size={14} /> {fields.length ? 'Add another risk' : 'Add risk'}</button>
        </div>
        {error && <p className="form-error" role="alert" data-testid="status-create-thesis-error">{error}</p>}
        <div className="modal-actions"><button type="button" className="btn btn-quiet" onClick={close} disabled={create.isPending} data-testid="button-cancel-new-thesis">Cancel</button><button type="submit" className="btn btn-primary" disabled={create.isPending} data-testid="button-submit-new-thesis">{create.isPending && <LoaderCircle size={15} className="spin" />} Create thesis <ArrowRight size={15} /></button></div>
      </form>
    </div>
  </Form>;
}
