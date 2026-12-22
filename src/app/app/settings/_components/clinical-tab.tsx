'use client';

import { getSupabase } from '@/lib/supabase/client';
import { useOrg } from '@/lib/org-context';
import { unwrap, useAction, useSettings } from '@/lib/queries';
import type { Row } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { TBody, TD, TH, THead, TR, Table } from '@/components/ui/table';
import { ErrorState } from '@/components/app/empty-state';
import { ReadOnlyNotice, SettingsSection } from './section';

type Settings = Row<'organization_settings'>;
type NumericKey = Exclude<{ [K in keyof Settings]: Settings[K] extends number ? K : never }[keyof Settings], undefined>;

const ESCALATION: { key: NumericKey; label: string; unit: string; min: number; max: number; hint: string }[] = [
  {
    key: 'ews_high_threshold',
    label: 'High-risk NEWS2 score',
    unit: 'points',
    min: 1,
    max: 20,
    hint: 'Raises a high-severity alert for an urgent ward-based review. RCP guidance: 5.',
  },
  {
    key: 'ews_urgent_threshold',
    label: 'Emergency NEWS2 score',
    unit: 'points',
    min: 1,
    max: 20,
    hint: 'Raises a critical alert for an emergency response. RCP guidance: 7.',
  },
  {
    key: 'alert_cooldown_minutes',
    label: 'Alert cooldown',
    unit: 'min',
    min: 1,
    max: 240,
    hint: 'Suppresses repeat alerts of the same kind for a patient within this window.',
  },
  {
    key: 'response_window_minutes',
    label: 'Response window',
    unit: 'min',
    min: 1,
    max: 240,
    hint: 'How long an alert can stay unacknowledged before it is escalated.',
  },
];

const LIMITS: { label: string; unit: string; min?: NumericKey; max?: NumericKey; step?: string }[] = [
  { label: 'Heart rate', unit: 'bpm', min: 'hr_min', max: 'hr_max' },
  { label: 'Systolic BP', unit: 'mmHg', min: 'sbp_min', max: 'sbp_max' },
  { label: 'SpO₂', unit: '%', min: 'spo2_min', step: '0.5' },
  { label: 'Temperature', unit: '°C', min: 'temp_min', max: 'temp_max', step: '0.1' },
  { label: 'Respiratory rate', unit: '/min', min: 'rr_min', max: 'rr_max' },
];

export function ClinicalTab() {
  const { orgId, can } = useOrg();
  const { data, error } = useSettings();
  const s = data as Settings | null | undefined;
  const readOnly = !can.manageSettings;

  const save = useAction(
    async (patch: Partial<Record<NumericKey, number>>) => {
      if ((patch.ews_urgent_threshold ?? 0) <= (patch.ews_high_threshold ?? 0)) {
        throw new Error('The emergency score must be higher than the high-risk score.');
      }
      for (const l of LIMITS) {
        if (l.min && l.max && (patch[l.min] ?? 0) >= (patch[l.max] ?? 0)) {
          throw new Error(`${l.label}: the lower limit must be below the upper limit.`);
        }
      }
      return unwrap(await getSupabase().from('organization_settings').update(patch).eq('organization_id', orgId!).select('organization_id').single());
    },
    { success: 'Clinical settings saved. New rules apply to the next observation.', invalidate: [['settings']] },
  );

  if (error) return <ErrorState error={error} />;
  if (!s) return <Skeleton className="h-[32rem]" />;

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const patch: Partial<Record<NumericKey, number>> = {};
    const keys = [...ESCALATION.map((f) => f.key), ...LIMITS.flatMap((l) => [l.min, l.max]).filter((k): k is NumericKey => !!k)];
    for (const key of keys) patch[key] = Number(fd.get(key));
    save.mutate(patch);
  }

  const footer = readOnly ? (
    <ReadOnlyNotice />
  ) : (
    <Button type="submit" loading={save.isPending}>
      Save clinical settings
    </Button>
  );

  return (
    <div className="grid gap-6">
      <form key={s.updated_at} onSubmit={submit} className="grid gap-6">
        <SettingsSection
          title="Early-warning escalation"
          description="Every observation is scored with NEWS2 in the database. These thresholds decide when an alert fires and how quickly it must be answered."
        >
          <fieldset disabled={readOnly} className="grid gap-4 sm:grid-cols-2">
            {ESCALATION.map((f) => (
              <Field key={f.key} label={f.label} htmlFor={f.key} hint={f.hint}>
                <UnitInput id={f.key} name={f.key} unit={f.unit} defaultValue={s[f.key]} min={f.min} max={f.max} step="1" />
              </Field>
            ))}
          </fieldset>
        </SettingsSection>

        <SettingsSection
          title="Safe vital-sign limits"
          description="Independent of NEWS2, any single reading outside these limits raises a threshold alert. Two or more breaches at once are marked critical."
          footer={footer}
        >
          <fieldset disabled={readOnly} className="overflow-hidden rounded-lg border border-border">
            <Table>
              <THead>
                <tr className="bg-muted/50">
                  <TH>Parameter</TH>
                  <TH>Lower limit</TH>
                  <TH>Upper limit</TH>
                </tr>
              </THead>
              <TBody>
                {LIMITS.map((l) => (
                  <TR key={l.label} className="hover:bg-transparent">
                    <TD className="font-medium">{l.label}</TD>
                    <TD>
                      {l.min ? (
                        <UnitInput aria-label={`${l.label} lower limit`} name={l.min} unit={l.unit} defaultValue={s[l.min]} step={l.step ?? '1'} min={0} required />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TD>
                    <TD>
                      {l.max ? (
                        <UnitInput aria-label={`${l.label} upper limit`} name={l.max} unit={l.unit} defaultValue={s[l.max]} step={l.step ?? '1'} min={0} required />
                      ) : (
                        <span className="text-xs text-muted-foreground">Not used</span>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </fieldset>
        </SettingsSection>
      </form>

      <News2Reference high={s.ews_high_threshold} urgent={s.ews_urgent_threshold} />
    </div>
  );
}

function UnitInput({ unit, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { unit: string }) {
  return (
    <div className={cn('relative', className)}>
      <Input type="number" inputMode="decimal" required className="pr-14 tabular" {...props} />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unit}</span>
    </div>
  );
}

// NEWS2 chart (Royal College of Physicians, 2017), SpO₂ scale 1. Columns are the score awarded.
const BANDS: { parameter: string; cells: [string, string, string, string, string, string, string] }[] = [
  { parameter: 'Respiration rate (/min)', cells: ['≤8', '', '9–11', '12–20', '', '21–24', '≥25'] },
  { parameter: 'SpO₂ scale 1 (%)', cells: ['≤91', '92–93', '94–95', '≥96', '', '', ''] },
  { parameter: 'Air or oxygen', cells: ['', 'Oxygen', '', 'Air', '', '', ''] },
  { parameter: 'Systolic BP (mmHg)', cells: ['≤90', '91–100', '101–110', '111–219', '', '', '≥220'] },
  { parameter: 'Pulse (/min)', cells: ['≤40', '', '41–50', '51–90', '91–110', '111–130', '≥131'] },
  { parameter: 'Consciousness', cells: ['', '', '', 'Alert', '', '', 'New confusion, V, P or U'] },
  { parameter: 'Temperature (°C)', cells: ['≤35.0', '', '35.1–36.0', '36.1–38.0', '38.1–39.0', '≥39.1', ''] },
];
const SCORES = [3, 2, 1, 0, 1, 2, 3];
const SCORE_TONE: Record<number, string> = {
  0: 'bg-card',
  1: 'bg-warning-soft/60',
  2: 'bg-warning-soft',
  3: 'bg-danger-soft',
};

function News2Reference({ high, urgent }: { high: number; urgent: number }) {
  return (
    <SettingsSection
      title="NEWS2 reference"
      description="The scoring bands IntelliCare uses for each observation. The aggregate score is the sum of all seven parameters."
    >
      <div className="overflow-hidden rounded-lg border border-border">
        <Table className="text-xs">
          <THead>
            <tr className="bg-muted/50">
              <TH>Parameter</TH>
              {SCORES.map((n, i) => (
                <TH key={i} className="text-center tabular">
                  {n}
                </TH>
              ))}
            </tr>
          </THead>
          <TBody>
            {BANDS.map((b) => (
              <TR key={b.parameter} className="hover:bg-transparent">
                <TD className="whitespace-nowrap py-2 font-medium">{b.parameter}</TD>
                {b.cells.map((c, i) => (
                  <TD key={i} className={cn('border-l border-border py-2 text-center tabular', c && SCORE_TONE[SCORES[i]])}>
                    {c}
                  </TD>
                ))}
              </TR>
            ))}
          </TBody>
        </Table>
      </div>
      <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-4">
        <Band tone="bg-success" label="Low" detail="Score 0–2: routine monitoring" />
        <Band tone="bg-warning" label="Medium" detail="Score 3+ or a 3 in any single parameter: prompt review" />
        <Band tone="bg-danger" label="High" detail={`Score ${high}+ in this workspace: urgent ward-based response`} />
        <Band tone="bg-danger" label="Urgent" detail={`Score ${urgent}+ in this workspace: emergency response`} />
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Decision support only. Escalation should always follow your local clinical protocol and clinical judgement.</p>
    </SettingsSection>
  );
}

function Band({ tone, label, detail }: { tone: string; label: string; detail: string }) {
  return (
    <li className="flex items-start gap-2 rounded-lg border border-border p-3">
      <span className={cn('mt-1 size-2.5 shrink-0 rounded-full', tone)} />
      <span>
        <span className="block font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
      </span>
    </li>
  );
}
