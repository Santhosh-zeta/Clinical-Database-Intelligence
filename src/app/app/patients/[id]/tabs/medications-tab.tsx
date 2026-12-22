'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Lightbulb, Pill, Plus } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { useAction, useMedicationCatalog, unwrap } from '@/lib/queries';
import { cn, fmtDate, fmtDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown';
import { EmptyState } from '@/components/app/empty-state';
import { StatusBadge } from '@/components/app/clinical-badges';
import type { PatientRecord } from '../use-patient';

const ROUTES = ['oral', 'IV', 'IM', 'SC', 'topical', 'inhaled', 'sublingual', 'PR'] as const;

export function MedicationsTab({ record }: { record: PatientRecord }) {
  const { can } = useOrg();
  const pid = record.patient!.id;
  const [prescribing, setPrescribing] = useState(false);

  const rx = useQuery({
    queryKey: ['patient', pid, 'prescriptions'],
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('prescriptions')
          .select('*, medication:medications(name, generic_name), prescriber:profiles!prescriptions_prescribed_by_fkey(full_name), medication_administrations(administered_at, status)')
          .eq('patient_id', pid)
          .order('created_at', { ascending: false }),
      ),
  });

  const setStatus = useAction(
    async ({ id, status }: { id: string; status: 'active' | 'on_hold' | 'completed' | 'cancelled' }) =>
      unwrap(
        await getSupabase()
          .from('prescriptions')
          .update({ status, end_date: status === 'completed' || status === 'cancelled' ? new Date().toISOString().slice(0, 10) : null })
          .eq('id', id)
          .select('id')
          .single(),
      ),
    { success: 'Prescription updated', invalidate: [['patient', pid]] },
  );

  const current = (rx.data ?? []).filter((p) => p.status === 'active' || p.status === 'on_hold');
  const past = (rx.data ?? []).filter((p) => p.status !== 'active' && p.status !== 'on_hold');

  const renderRows = (rows: typeof current) => (
    <Table>
      <THead>
        <TR className="hover:bg-transparent">
          <TH>Medication</TH>
          <TH>Dose</TH>
          <TH className="hidden md:table-cell">Route</TH>
          <TH className="hidden lg:table-cell">Prescriber</TH>
          <TH className="hidden md:table-cell">Last given</TH>
          <TH>Status</TH>
          <TH />
        </TR>
      </THead>
      <TBody>
        {rows.map((p) => {
          const last = [...(p.medication_administrations ?? [])].sort((a, b) => b.administered_at.localeCompare(a.administered_at))[0];
          return (
            <TR key={p.id}>
              <TD>
                <p className="font-medium">{p.medication?.name}</p>
                <p className="text-xs text-muted-foreground">
                  {p.medication?.generic_name} · from {fmtDate(p.start_date)}
                  {p.end_date ? ` to ${fmtDate(p.end_date)}` : ''}
                </p>
              </TD>
              <TD className="whitespace-nowrap">{p.dose} · {p.frequency}</TD>
              <TD className="hidden md:table-cell">{p.route}</TD>
              <TD className="hidden text-muted-foreground lg:table-cell">{p.prescriber?.full_name ?? '—'}</TD>
              <TD className="hidden whitespace-nowrap text-muted-foreground md:table-cell">{last ? `${fmtDateTime(last.administered_at)} (${last.status})` : '—'}</TD>
              <TD><StatusBadge status={p.status} /></TD>
              <TD className="text-right">
                {can.updatePrescriptions && (p.status === 'active' || p.status === 'on_hold') && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm">Change</Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      {p.status === 'active' ? (
                        <DropdownMenuItem onSelect={() => setStatus.mutate({ id: p.id, status: 'on_hold' })}>Put on hold</DropdownMenuItem>
                      ) : (
                        <DropdownMenuItem onSelect={() => setStatus.mutate({ id: p.id, status: 'active' })}>Resume</DropdownMenuItem>
                      )}
                      <DropdownMenuItem onSelect={() => setStatus.mutate({ id: p.id, status: 'completed' })}>Mark course complete</DropdownMenuItem>
                      <DropdownMenuItem className="text-danger" onSelect={() => setStatus.mutate({ id: p.id, status: 'cancelled' })}>Cancel</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </TD>
            </TR>
          );
        })}
      </TBody>
    </Table>
  );

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Current medications</CardTitle>
            <CardDescription>Interaction checks run against every active prescription when you prescribe</CardDescription>
          </div>
          {can.prescribe && (
            <Button size="sm" onClick={() => setPrescribing(true)}>
              <Plus /> Prescribe
            </Button>
          )}
        </CardHeader>
        <CardContent className="px-0">
          {rx.isLoading ? (
            <Skeleton className="mx-5 h-24" />
          ) : current.length === 0 ? (
            <EmptyState className="mx-5" icon={Pill} title="No active prescriptions" />
          ) : (
            renderRows(current)
          )}
        </CardContent>
      </Card>
      {past.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>History</CardTitle>
          </CardHeader>
          <CardContent className="px-0">{renderRows(past)}</CardContent>
        </Card>
      )}
      {can.prescribe && <PrescribeDialog open={prescribing} onOpenChange={setPrescribing} record={record} />}
    </div>
  );
}

function PrescribeDialog({ open, onOpenChange, record }: { open: boolean; onOpenChange: (o: boolean) => void; record: PatientRecord }) {
  const patient = record.patient!;
  const catalog = useMedicationCatalog();
  const [medId, setMedId] = useState('');
  const [dose, setDose] = useState('');
  const [frequency, setFrequency] = useState('');
  const [route, setRoute] = useState<(typeof ROUTES)[number]>('oral');
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [ack, setAck] = useState(false);

  const diagnosis = record.active?.diagnosis ?? record.active?.reason ?? '';
  const suggestions = useQuery({
    queryKey: ['suggestions', diagnosis],
    enabled: open && diagnosis.length > 2,
    queryFn: async () => unwrap(await getSupabase().rpc('suggest_medications', { p_diagnosis: diagnosis })),
  });
  const interactions = useQuery({
    queryKey: ['interactions', patient.id, medId],
    enabled: open && !!medId,
    queryFn: async () => unwrap(await getSupabase().rpc('check_interactions', { p_patient: patient.id, p_medication: medId })),
  });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new drug needs a fresh acknowledgement
    setAck(false);
  }, [medId]);

  const severe = (interactions.data ?? []).some((i) => i.severity === 'contraindicated' || i.severity === 'major');
  const reset = () => {
    setMedId('');
    setDose('');
    setFrequency('');
    setRoute('oral');
    setQuantity('1');
    setNotes('');
  };

  const save = useAction(
    async () =>
      unwrap(
        await getSupabase()
          .from('prescriptions')
          .insert({
            organization_id: patient.organization_id,
            patient_id: patient.id,
            admission_id: record.active?.id ?? null,
            medication_id: medId,
            dose: dose.trim(),
            frequency: frequency.trim(),
            route,
            quantity: Number(quantity) || 1,
            notes: notes.trim() || null,
          })
          .select('id')
          .single(),
      ),
    {
      success: 'Prescription added',
      invalidate: [['patient', patient.id], ['medications']],
      onSuccess: () => {
        reset();
        onOpenChange(false);
      },
    },
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Prescribe for ${patient.full_name}`} description={patient.allergies ? `Allergies: ${patient.allergies}` : 'No known allergies recorded'} size="lg">
        {patient.allergies && (
          <div className="mb-4 flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft p-3 text-sm text-danger">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> Check against documented allergies: {patient.allergies}
          </div>
        )}
        {suggestions.data && suggestions.data.length > 0 && (
          <div className="mb-4 rounded-lg border border-border bg-muted/40 p-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Lightbulb className="size-3.5 text-warning" /> Suggested for “{diagnosis}”
            </p>
            <div className="flex flex-wrap gap-2">
              {suggestions.data.map((s) => (
                <button
                  key={s.medication_id + s.dose}
                  type="button"
                  onClick={() => {
                    setMedId(s.medication_id);
                    setDose(s.dose ?? '');
                    setFrequency(s.frequency ?? '');
                    if (ROUTES.includes(s.route as (typeof ROUTES)[number])) setRoute(s.route as (typeof ROUTES)[number]);
                  }}
                  className="rounded-md border border-border bg-card px-2 py-1 text-xs hover:border-primary hover:text-primary"
                >
                  {s.medication_name} · {s.dose} {s.frequency}
                </button>
              ))}
            </div>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate(undefined);
          }}
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field label="Medication" htmlFor="med" className="sm:col-span-2">
            <Select id="med" required value={medId} onChange={(e) => setMedId(e.target.value)}>
              <option value="" disabled>Select a medication…</option>
              {(catalog.data ?? []).map((m) => (
                <option key={m.id} value={m.id}>{m.name}{m.generic_name ? ` — ${m.generic_name}` : ''}</option>
              ))}
            </Select>
          </Field>
          {(interactions.data ?? []).length > 0 && (
            <div className={cn('rounded-lg border p-3 text-sm sm:col-span-2', severe ? 'border-danger/40 bg-danger-soft' : 'border-warning/40 bg-warning-soft')}>
              <p className="flex items-center gap-1.5 font-medium"><AlertTriangle className="size-4" /> Interaction warning</p>
              <ul className="mt-1 list-disc pl-5 text-xs">
                {interactions.data!.map((i) => (
                  <li key={i.medication_name}><span className="font-medium capitalize">{i.severity}</span> with {i.medication_name}: {i.description}</li>
                ))}
              </ul>
              {severe && (
                <label className="mt-2 flex items-center gap-2 text-xs font-medium">
                  <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> I have reviewed this interaction and want to proceed
                </label>
              )}
            </div>
          )}
          <Field label="Dose" htmlFor="dose">
            <Input id="dose" required value={dose} onChange={(e) => setDose(e.target.value)} placeholder="e.g. 500 mg" />
          </Field>
          <Field label="Frequency" htmlFor="freq">
            <Input id="freq" required value={frequency} onChange={(e) => setFrequency(e.target.value)} placeholder="e.g. BD, TDS, Q8H, PRN" list="freq-list" />
            <datalist id="freq-list">
              {['OD', 'BD', 'TDS', 'QDS', 'Q8H', 'Q6H', 'PRN', 'STAT', 'Nocte'].map((f) => <option key={f} value={f} />)}
            </datalist>
          </Field>
          <Field label="Route" htmlFor="route">
            <Select id="route" value={route} onChange={(e) => setRoute(e.target.value as (typeof ROUTES)[number])}>
              {ROUTES.map((r) => <option key={r} value={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label="Quantity to dispense" htmlFor="qty" hint="Used for billing">
            <Input id="qty" type="number" min="0.5" step="0.5" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </Field>
          <Field label="Notes" htmlFor="rxnotes" className="sm:col-span-2">
            <Textarea id="rxnotes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" loading={save.isPending} disabled={!medId || (severe && !ack)}>Prescribe</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
