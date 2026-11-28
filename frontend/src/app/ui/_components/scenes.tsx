"use client";

/**
 * Product scenes for the /ui showcase: the components composed into realistic CaseFlow screens.
 * All data here is sample data.
 */
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BellIcon,
  CheckIcon,
  ClockIcon,
  HeartPulseIcon,
  MoreHorizontalIcon,
  PhoneIcon,
  PillIcon,
  PlusIcon,
  StethoscopeIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  UserCheckIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import { toast } from "sonner";

import { ActionButton } from "@/components/app/action-button";
import { ChoiceChips } from "@/components/app/choice-chips";
import { FloatingInput } from "@/components/app/floating-input";
import { AnimatedNumber } from "@/components/fx/animated-number";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/* ------------------------------------------------------------------ Today */

const STATS = [
  { label: "Patients today", value: 42, change: "+6 vs last Sat", up: true },
  { label: "Waiting now", value: 6, change: "2 over 20 min", up: false },
  { label: "Avg. consultation", value: 11.5, suffix: " min", decimals: 1, change: "-0.8 min", up: true },
  { label: "Follow-ups due", value: 9, change: "this week", up: true },
];

const WEEK = [
  { day: "Mon", visits: 38, followUps: 12 },
  { day: "Tue", visits: 44, followUps: 15 },
  { day: "Wed", visits: 40, followUps: 11 },
  { day: "Thu", visits: 51, followUps: 18 },
  { day: "Fri", visits: 46, followUps: 14 },
  { day: "Sat", visits: 42, followUps: 9 },
];
const weekConfig = {
  visits: { label: "Visits", color: "var(--chart-1)" },
  followUps: { label: "Follow-ups", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function TodayScene() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STATS.map((s) => (
          <Card key={s.label} size="sm" className="gap-2">
            <CardHeader>
              <CardDescription>{s.label}</CardDescription>
            </CardHeader>
            <CardContent className="flex items-end justify-between gap-2">
              <AnimatedNumber
                value={s.value}
                suffix={s.suffix}
                format={s.decimals ? { minimumFractionDigits: 1, maximumFractionDigits: 1 } : undefined}
                className="font-display text-4xl leading-none text-ink-heading"
              />
              <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                {s.up ? (
                  <TrendingUpIcon className="size-3.5 text-sage" />
                ) : (
                  <TrendingDownIcon className="size-3.5 text-clay" />
                )}
                {s.change}
              </span>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Visits this week</CardTitle>
          <CardDescription>New visits and follow-ups per day</CardDescription>
          <CardAction>
            <Badge variant="secondary">Mon – Sat</Badge>
          </CardAction>
        </CardHeader>
        <CardContent>
          <ChartContainer config={weekConfig} className="h-52 w-full">
            <BarChart data={WEEK} barGap={4}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
              <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
              <Bar dataKey="visits" fill="var(--color-visits)" radius={6} isAnimationActive={false} />
              <Bar dataKey="followUps" fill="var(--color-followUps)" radius={6} isAnimationActive={false} />
            </BarChart>
          </ChartContainer>
        </CardContent>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ Front desk */

type QueueStatus = "waiting" | "vitals" | "consultation" | "done";
interface QueueEntry {
  token: number;
  name: string;
  id: string;
  doctor: string;
  since: string;
  status: QueueStatus;
}

const QUEUE: QueueEntry[] = [
  { token: 1, name: "Asha Rao", id: "PCT-2026-0042", doctor: "Dr. Mehta", since: "9:02", status: "done" },
  {
    token: 2,
    name: "Ravi Kumar",
    id: "PCT-2026-0017",
    doctor: "Dr. Mehta",
    since: "9:20",
    status: "consultation",
  },
  { token: 3, name: "Meera Joshi", id: "PCT-2026-0051", doctor: "Dr. Iyer", since: "9:35", status: "vitals" },
  {
    token: 4,
    name: "Arjun Nair",
    id: "PCT-2026-0008",
    doctor: "Dr. Mehta",
    since: "9:41",
    status: "waiting",
  },
  {
    token: 5,
    name: "Fatima Shaikh",
    id: "PCT-2026-0063",
    doctor: "Dr. Iyer",
    since: "9:48",
    status: "waiting",
  },
];

const STATUS: Record<
  QueueStatus,
  { label: string; variant: "warning" | "alert" | "success" | "done"; icon: typeof ClockIcon }
> = {
  waiting: { label: "Waiting", variant: "warning", icon: ClockIcon },
  vitals: { label: "Vitals", variant: "alert", icon: HeartPulseIcon },
  consultation: { label: "With doctor", variant: "success", icon: StethoscopeIcon },
  done: { label: "Done", variant: "done", icon: CheckIcon },
};

const REASONS = [
  { value: "fever", label: "Fever" },
  { value: "cough", label: "Cough" },
  { value: "follow-up", label: "Follow-up" },
  { value: "bp-check", label: "BP check" },
  { value: "diabetes", label: "Diabetes review" },
];

export function FrontDeskScene() {
  const [filter, setFilter] = useState<"all" | "waiting" | "active">("all");
  const [reasons, setReasons] = useState<string[]>(["fever"]);
  const rows = QUEUE.filter((q) =>
    filter === "all"
      ? true
      : filter === "waiting"
        ? q.status === "waiting"
        : q.status === "vitals" || q.status === "consultation",
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <Card>
        <CardHeader>
          <CardTitle>Today&apos;s queue</CardTitle>
          <CardDescription>Saturday · tokens are issued at check-in</CardDescription>
          <CardAction>
            <ToggleGroup
              type="single"
              size="sm"
              variant="outline"
              value={filter}
              onValueChange={(v) => v && setFilter(v as typeof filter)}
              aria-label="Filter queue"
            >
              <ToggleGroupItem value="all">All</ToggleGroupItem>
              <ToggleGroupItem value="waiting">Waiting</ToggleGroupItem>
              <ToggleGroupItem value="active">In progress</ToggleGroupItem>
            </ToggleGroup>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {rows.map((q) => {
            const s = STATUS[q.status];
            return (
              <div
                key={q.token}
                className="group flex items-center gap-3 rounded-md border border-transparent px-2 py-2.5 transition-colors hover:border-line hover:bg-subtle/60"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-md bg-mist font-mono text-sm font-medium text-ink-heading">
                  #{q.token}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink-heading">{q.name}</p>
                  <p className="truncate font-mono text-xs text-ink-muted">
                    {q.id} · {q.doctor} · since {q.since}
                  </p>
                </div>
                <Badge variant={s.variant}>
                  <s.icon /> {s.label}
                </Badge>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon-sm" variant="ghost" aria-label={`Actions for ${q.name}`}>
                      <MoreHorizontalIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => toast(`Calling token #${q.token}`)}>
                      <BellIcon /> Call to room
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <HeartPulseIcon /> Record vitals
                    </DropdownMenuItem>
                    <DropdownMenuItem>
                      <PhoneIcon /> Call patient
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive">
                      <XIcon /> Mark no-show
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            );
          })}
          {rows.length === 0 && (
            <p className="py-8 text-center text-sm text-ink-muted">Nobody in this list right now.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Walk-in check-in</CardTitle>
          <CardDescription>A token and a draft visit are created on check-in.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <FloatingInput label="Patient name or ID" defaultValue="Kiran Patil" />
          <FloatingInput
            label="Mobile number"
            inputMode="numeric"
            inputClassName="font-mono"
            hint="10 digits, used for reminders"
          />
          <Select defaultValue="mehta">
            <SelectTrigger className="w-full" aria-label="Doctor">
              <SelectValue placeholder="Choose a doctor" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="mehta">Dr. Rohan Mehta · General Medicine</SelectItem>
              <SelectItem value="iyer">Dr. Kavya Iyer · Family Medicine</SelectItem>
            </SelectContent>
          </Select>
          <div className="space-y-2">
            <p className="text-sm font-medium text-ink-heading">Reason for visit</p>
            <ChoiceChips label="Reason for visit" options={REASONS} value={reasons} onChange={setReasons} />
          </div>
          <ActionButton
            className="w-full"
            workingLabel="Checking in…"
            doneLabel="Checked in · token #6"
            onAction={async () => {
              await wait(900);
              toast.success("Kiran Patil checked in", { description: "Token #6 · Dr. Mehta" });
            }}
          >
            <UserCheckIcon /> Check in
          </ActionButton>
        </CardContent>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ Consultation */

const SYMPTOMS = [
  { value: "fever", label: "Fever" },
  { value: "body-ache", label: "Body ache" },
  { value: "headache", label: "Headache" },
  { value: "cough", label: "Cough" },
  { value: "sore-throat", label: "Sore throat" },
  { value: "fatigue", label: "Fatigue" },
  { value: "nausea", label: "Nausea" },
];

const VITALS = [
  { label: "BP", value: "120/80", unit: "mmHg" },
  { label: "Pulse", value: 92, unit: "/min" },
  { label: "SpO₂", value: 98, unit: "%" },
  { label: "Temp", value: 38.4, unit: "°C", decimals: 1, flag: true },
  { label: "BMI", value: 22.9, unit: "", decimals: 1 },
];

const DRUGS = [
  "Paracetamol 650 mg",
  "Cetirizine 10 mg",
  "Pantoprazole 40 mg",
  "Azithromycin 500 mg",
  "ORS sachet",
];

export function ConsultationScene() {
  const [symptoms, setSymptoms] = useState<string[]>(["fever", "body-ache", "headache"]);
  const [rx, setRx] = useState([
    { drug: "Paracetamol 650 mg", dose: "1 tablet", freq: "1-1-1", days: 5 },
    { drug: "Cetirizine 10 mg", dose: "1 tablet", freq: "0-0-1", days: 3 },
  ]);

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-wrap items-center gap-4 border-b border-line p-5">
        <Avatar size="lg">
          <AvatarFallback>AR</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-2xl text-ink-heading">Asha Rao</h3>
            <Badge variant="urgent">
              <AlertTriangleIcon /> Penicillin allergy
            </Badge>
          </div>
          <p className="font-mono text-xs text-ink-muted">
            PCT-2026-0042 · 34 y · Female · O+ · follow-up visit
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-ink-muted">
          <span>with</span>
          <HoverCard>
            <HoverCardTrigger asChild>
              <Button variant="link" className="text-sm">
                Dr. Mehta
              </Button>
            </HoverCardTrigger>
            <HoverCardContent align="end">
              <p className="text-sm font-medium text-ink-heading">Dr. Rohan Mehta</p>
              <p className="text-xs text-ink-muted">MBBS, MD (General Medicine) · Reg. MMC-2011-048213</p>
            </HoverCardContent>
          </HoverCard>
        </div>
      </div>

      <Tabs defaultValue="history" className="gap-0">
        <div className="border-b border-line px-5 py-3">
          <TabsList>
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="vitals">Vitals</TabsTrigger>
            <TabsTrigger value="rx">Prescription</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="history" className="space-y-5 p-5">
          <div className="space-y-2">
            <p className="text-sm font-medium text-ink-heading">Chief complaints</p>
            <ChoiceChips
              label="Chief complaints"
              options={SYMPTOMS}
              value={symptoms}
              onChange={setSymptoms}
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="hpi" className="text-sm font-medium text-ink-heading">
              History of present illness
            </label>
            <Textarea
              id="hpi"
              defaultValue="Sudden-onset fever for 3 days, high grade with chills, worse in the evenings. Body ache and frontal headache. No rash or bleeding."
            />
          </div>
        </TabsContent>

        <TabsContent value="vitals" className="p-5">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {VITALS.map((v) => (
              <div
                key={v.label}
                className={`rounded-md border p-4 ${v.flag ? "border-status-alert-text/25 bg-status-alert-bg" : "border-line bg-subtle/60"}`}
              >
                <p className={`text-xs ${v.flag ? "text-status-alert-text" : "text-ink-muted"}`}>
                  {v.label}
                  {v.flag ? " · high" : ""}
                </p>
                <p className="mt-1 font-mono text-2xl text-ink-heading">
                  {typeof v.value === "number" ? (
                    <AnimatedNumber
                      value={v.value}
                      format={v.decimals ? { minimumFractionDigits: 1, maximumFractionDigits: 1 } : undefined}
                    />
                  ) : (
                    v.value
                  )}
                  <span className="ml-1 text-xs text-ink-muted">{v.unit}</span>
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-ink-muted">
            Recorded by reception at 9:38 · BMI is calculated automatically.
          </p>
        </TabsContent>

        <TabsContent value="rx" className="space-y-3 p-5">
          {rx.map((r, i) => (
            <div
              key={r.drug}
              className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-card p-3"
            >
              <span className="grid size-9 place-items-center rounded-md bg-mist text-sage">
                <PillIcon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink-heading">{r.drug}</p>
                <p className="font-mono text-xs text-ink-muted">
                  {r.dose} · {r.freq} · {r.days} days · after food
                </p>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Remove ${r.drug}`}
                    onClick={() => setRx((list) => list.filter((_, j) => j !== i))}
                  >
                    <XIcon />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Remove</TooltipContent>
              </Tooltip>
            </div>
          ))}
          <Combobox
            items={DRUGS}
            value={null}
            onValueChange={(item: string | null) => {
              if (!item) return;
              setRx((list) =>
                list.some((r) => r.drug === item)
                  ? list
                  : [...list, { drug: item, dose: "1 tablet", freq: "1-0-1", days: 5 }],
              );
            }}
          >
            <ComboboxInput placeholder="Add a drug…" />
            <ComboboxContent>
              <ComboboxEmpty>No drug found.</ComboboxEmpty>
              <ComboboxList>
                {(item: string) => (
                  <ComboboxItem key={item} value={item}>
                    <PlusIcon className="text-sage" /> {item}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </TabsContent>
      </Tabs>

      <Separator />
      <div className="flex flex-wrap items-center justify-end gap-2 p-5">
        <span className="mr-auto text-xs text-ink-muted">Draft · autosaved 2 minutes ago</span>
        <ActionButton
          variant="outline"
          onAction={async () => {
            await wait(800);
          }}
        >
          Save draft
        </ActionButton>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button>
              Complete visit <ArrowRightIcon data-icon="inline-end" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Complete Asha Rao&apos;s visit?</AlertDialogTitle>
              <AlertDialogDescription>
                The visit becomes read-only and the prescription is ready to print. Follow-up suggested in 7
                days.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep editing</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => toast.success("Visit completed", { description: "Prescription ready" })}
              >
                Complete visit
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </Card>
  );
}
