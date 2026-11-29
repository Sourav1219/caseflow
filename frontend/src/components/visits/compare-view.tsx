"use client";

/** Two visits of a patient side by side, older on the left, section by section. Rows that differ are
 * tinted and marked "Changed"; vitals show an arrow, green when it moved toward the usual range and
 * coral when away from it; resolved complaints are struck through and new ones tagged. */
import { ArrowDownIcon, ArrowLeftIcon, ArrowUpIcon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

import { PatientLoadError } from "@/components/patients/use-patient";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { usePatientAccess } from "@/lib/patients/access";
import { formatDate } from "@/lib/patients/format";
import { medicineLine } from "@/lib/prescriptions/rx";
import {
  VITAL_LABELS,
  examinationFacts,
  historyFacts,
  planFacts,
  presentIllnessFacts,
  systemsFacts,
  type Fact,
} from "@/lib/visits/facts";
import type { VisitCompare, VisitDetail, VisitHistory, VitalChange } from "@/lib/visits/types";
import { cn } from "@/lib/utils";

import { ProgressBadge } from "./sections";
import { useCompare } from "./use-visit";

export function CompareView({ patientId }: { patientId: number }) {
  const access = usePatientAccess();
  const params = useSearchParams();
  const a = Number(params.get("a")) || 0;
  const b = Number(params.get("b")) || 0;
  const query = useCompare(a, b);
  const back = `${access.profile(patientId)}?tab=visits`;

  if (!a || !b || a === b) return <Unavailable back={back} text="Choose two visits on the Visits tab." />;
  if (query.isPending) return <Skeleton className="mx-auto h-96 max-w-5xl rounded-lg" />;
  if (query.isError) return <PatientLoadError error={query.error} />;
  if (query.data.a.patient !== patientId)
    return <Unavailable back={back} text="Those visits belong to a different patient." />;
  return <Comparison data={query.data} back={back} />;
}

function Unavailable({ back, text }: { back: string; text: string }) {
  return (
    <Empty className="rounded-lg border border-line bg-card py-14">
      <EmptyHeader>
        <EmptyTitle>Nothing to compare</EmptyTitle>
        <EmptyDescription>
          {text}{" "}
          <Link href={back} className="text-clay-text underline-offset-4 hover:underline">
            Back to the patient
          </Link>
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

const COLUMNS = "grid gap-x-4 gap-y-1 md:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)]";

function Row({ label, a, b, changed }: { label: string; a: ReactNode; b: ReactNode; changed?: boolean }) {
  return (
    <div className={cn(COLUMNS, "rounded-md px-3 py-2 text-sm", changed && "bg-status-waiting-bg/60")}>
      <div className="flex items-center gap-2 text-ink-muted">
        {label}
        {changed ? <span className="text-[11px] font-medium text-status-waiting-text">Changed</span> : null}
      </div>
      <div className="min-w-0 break-words text-ink-body">
        <span className="text-xs text-ink-muted md:hidden">Earlier: </span>
        {a}
      </div>
      <div className="min-w-0 break-words text-ink-heading">
        <span className="text-xs text-ink-muted md:hidden">Later: </span>
        {b}
      </div>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-line bg-card p-3 shadow-highlight sm:p-4">
      <h3 className="px-3 pb-2 font-display text-xl text-ink-heading">{title}</h3>
      <div className="space-y-1">{children}</div>
    </section>
  );
}

const dash = <span className="text-ink-muted">–</span>;

/** One row per label found in either visit. A part that one visit didn't record at all (a follow-up
 * skips several) is listed without highlighting: not asking is not a change. */
function FactRows({ a, b }: { a: Fact[]; b: Fact[] }) {
  const first = new Map(a);
  const second = new Map(b);
  const labels = [...new Set([...first.keys(), ...second.keys()])];
  if (!labels.length) return <p className="px-3 text-sm text-ink-muted">Not recorded in either visit.</p>;
  const comparable = a.length > 0 && b.length > 0;
  return (
    <>
      {comparable ? null : (
        <p className="px-3 text-xs text-ink-muted">
          Not recorded in the {a.length ? "later" : "earlier"} visit.
        </p>
      )}
      {labels.map((label) => (
        <Row
          key={label}
          label={label}
          a={first.get(label) ?? dash}
          b={second.get(label) ?? dash}
          changed={comparable && first.get(label) !== second.get(label)}
        />
      ))}
    </>
  );
}

function Change({ row }: { row: VitalChange }) {
  if (!row.delta) return null;
  const Icon = row.delta > 0 ? ArrowUpIcon : ArrowDownIcon;
  const amount = Math.round(Math.abs(row.delta) * 10) / 10;
  return (
    <span
      className={cn(
        "ml-2 inline-flex items-center gap-0.5 rounded-pill px-2 py-0.5 text-xs font-medium",
        row.trend === "better" && "bg-status-active-bg text-status-active-text",
        row.trend === "worse" && "bg-status-urgent-bg text-status-urgent-text",
        !row.trend && "bg-subtle text-ink-muted",
      )}
    >
      <Icon aria-label={row.delta > 0 ? "up" : "down"} className="size-3" />
      {amount}
      {row.trend === "better" || row.trend === "worse" ? ` ${row.trend}` : ""}
    </span>
  );
}

function Complaints({ data }: { data: VisitCompare }) {
  const { complaints } = data.diff;
  const resolved = (text: string) => (
    <li key={text} className="flex flex-wrap items-center gap-2">
      <span className="text-status-active-text line-through">{text}</span>
      <Badge variant="success">Resolved</Badge>
    </li>
  );
  const earlier = [...complaints.persisting.map((item) => item.complaint), ...complaints.resolved];

  return (
    <div className={cn(COLUMNS, "px-3 py-1 text-sm")}>
      <div className="hidden md:block" />
      <ul className="space-y-1.5">
        <li className="text-xs text-ink-muted md:hidden">Earlier</li>
        {complaints.resolved.length || earlier.length ? null : <li className="text-ink-muted">None</li>}
        {earlier.map((text) =>
          complaints.resolved.includes(text) ? (
            <li key={text} className="text-status-active-text line-through">
              {text}
            </li>
          ) : (
            <li key={text}>{text}</li>
          ),
        )}
      </ul>
      <ul className="space-y-1.5">
        <li className="text-xs text-ink-muted md:hidden">Later</li>
        {complaints.persisting.map((item) => (
          <li key={item.complaint} className="flex flex-wrap items-center gap-2 text-ink-heading">
            {item.complaint}
            {item.status ? <ProgressBadge status={item.status as "SAME"} /> : null}
          </li>
        ))}
        {complaints.new.map((text) => (
          <li key={text} className="flex flex-wrap items-center gap-2 text-ink-heading">
            {text}
            <Badge>New</Badge>
          </li>
        ))}
        {complaints.resolved.map(resolved)}
      </ul>
    </div>
  );
}

function Diagnoses({ data }: { data: VisitCompare }) {
  const { added, removed } = data.diff.diagnoses;
  const addedIds = new Set(added.map((item) => item.id));
  const removedIds = new Set(removed.map((item) => item.id));
  const list = (visit: VisitDetail) =>
    visit.diagnoses?.length ? (
      <ul className="space-y-1.5">
        {visit.diagnoses.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-2">
            <span className={cn(removedIds.has(item.id) && "text-ink-muted")}>{item.description}</span>
            {item.icd10_code ? (
              <span className="font-mono text-xs text-ink-muted">{item.icd10_code}</span>
            ) : null}
            {addedIds.has(item.id) ? <Badge>Added</Badge> : null}
            {removedIds.has(item.id) ? <Badge variant="done">Not carried on</Badge> : null}
          </li>
        ))}
      </ul>
    ) : (
      dash
    );
  return <Row label="Diagnoses" a={list(data.a)} b={list(data.b)} />;
}

const medicines = (visit: VisitDetail): Fact[] =>
  (visit.prescription_items ?? []).map((item) => [item.drug_name ?? "Medicine", medicineLine(item)]);

const history = (visit: VisitDetail) =>
  visit.history_snapshot ? historyFacts(visit.history_snapshot as VisitHistory) : [];

function Comparison({ data, back }: { data: VisitCompare; back: string }) {
  const access = usePatientAccess();
  const { a, b } = data;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href={back}>
            <ArrowLeftIcon /> {a.patient_detail.full_name}
          </Link>
        </Button>
        <h2 className="font-display text-3xl text-ink-heading">Compare visits</h2>
      </div>

      <div className={cn(COLUMNS, "sticky top-16 z-10 bg-paper px-3 py-2 sm:px-4")}>
        <div className="hidden md:block" />
        {[a, b].map((visit, index) => (
          <div key={visit.id} className="rounded-md border border-line bg-card px-3 py-2 shadow-highlight">
            <p className="text-xs text-ink-muted">{index === 0 ? "Earlier" : "Later"}</p>
            <Link href={access.visit(visit.id)} className="font-display text-lg text-ink-heading">
              {formatDate(visit.started_at ?? visit.created_at)}
            </Link>
            <p className="text-xs text-ink-muted">
              {visit.visit_type === "FOLLOW_UP" ? "Follow-up" : "New"} · {visit.doctor_name}
            </p>
          </div>
        ))}
      </div>

      <Block title="Vitals">
        {data.diff.vitals.length ? (
          data.diff.vitals.map((row) => {
            const meta = VITAL_LABELS[row.field];
            const show = (value: number | null) =>
              value === null ? dash : <span className="font-mono">{`${value} ${meta.unit}`}</span>;
            return (
              <Row
                key={row.field}
                label={meta.label}
                a={show(row.a)}
                b={
                  <>
                    {show(row.b)}
                    <Change row={row} />
                  </>
                }
                changed={row.a !== null && row.b !== null && row.a !== row.b}
              />
            );
          })
        ) : (
          <p className="px-3 text-sm text-ink-muted">Not recorded in either visit.</p>
        )}
      </Block>
      <Block title="Complaints">
        <Complaints data={data} />
      </Block>
      <Block title="Present illness">
        <FactRows a={presentIllnessFacts(a)} b={presentIllnessFacts(b)} />
      </Block>
      <Block title="Past, family and social history">
        <FactRows a={history(a)} b={history(b)} />
      </Block>
      <Block title="Review of systems">
        <FactRows a={systemsFacts(a)} b={systemsFacts(b)} />
      </Block>
      <Block title="Examination">
        <FactRows a={examinationFacts(a)} b={examinationFacts(b)} />
      </Block>
      <Block title="Prescription">
        <FactRows a={medicines(a)} b={medicines(b)} />
      </Block>
      <Block title="Diagnosis and plan">
        <Diagnoses data={data} />
        <FactRows a={planFacts(a)} b={planFacts(b)} />
        {a.doctor_private_notes || b.doctor_private_notes ? (
          <Row
            label="Private notes"
            a={a.doctor_private_notes || dash}
            b={b.doctor_private_notes || dash}
            changed={a.doctor_private_notes !== b.doctor_private_notes}
          />
        ) : null}
      </Block>
    </div>
  );
}
