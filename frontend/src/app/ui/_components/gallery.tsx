"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BellIcon,
  CheckIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  ClockIcon,
  InfoIcon,
  PlusIcon,
  SettingsIcon,
  UserIcon,
} from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import { z } from "zod";

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

function Block({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`space-y-3 rounded-xl border bg-card p-4 shadow-sm ${className ?? ""}`}>
      <h3 className="font-mono text-xs tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

const chartData = [
  { day: "Mon", visits: 24, followUps: 9, walkIns: 7 },
  { day: "Tue", visits: 31, followUps: 12, walkIns: 9 },
  { day: "Wed", visits: 27, followUps: 10, walkIns: 8 },
  { day: "Thu", visits: 35, followUps: 15, walkIns: 10 },
  { day: "Fri", visits: 29, followUps: 11, walkIns: 8 },
  { day: "Sat", visits: 18, followUps: 6, walkIns: 6 },
];
const chartConfig = {
  visits: { label: "New visits", color: "var(--chart-1)" },
  followUps: { label: "Follow-ups", color: "var(--chart-2)" },
  walkIns: { label: "Walk-ins", color: "var(--chart-3)" },
} satisfies ChartConfig;

const formSchema = z.object({
  name: z.string().min(2, "Enter at least 2 characters"),
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
});

function DemoForm() {
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: "", phone: "" },
  });
  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit((values) => toast.success(`Saved ${values.name}`))}
        className="space-y-3"
      >
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Patient name</FormLabel>
              <FormControl>
                <Input placeholder="Asha Rao" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Mobile</FormLabel>
              <FormControl>
                <Input inputMode="numeric" className="font-mono" placeholder="98XXXXXXXX" {...field} />
              </FormControl>
              <FormDescription>Submit empty to see validation errors.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit">Save</Button>
      </form>
    </Form>
  );
}

export function Gallery() {
  const [date, setDate] = useState<Date | undefined>();
  const [role, setRole] = useState("DOCTOR");

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <Block title="Button">
        <div className="flex flex-wrap gap-2">
          <Button>Primary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Delete</Button>
          <Button variant="link">Text link</Button>
          <Button disabled>Disabled</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="xs">xs</Button>
          <Button size="sm">Small</Button>
          <Button>Default</Button>
          <Button size="lg">Large</Button>
          <Button size="icon" variant="outline" aria-label="Settings">
            <SettingsIcon />
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button>
            <PlusIcon data-icon="inline-start" /> New patient
          </Button>
          <Button variant="outline">
            Next step <ArrowRightIcon data-icon="inline-end" />
          </Button>
          <Button disabled>
            <Spinner /> Saving…
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-inverse p-4">
          <span className="mr-auto text-sm text-on-inverse-body">On a dark section:</span>
          <Button variant="inverse">Book a demo</Button>
        </div>
      </Block>

      <Block title="Badge · status · allergy alert">
        <div className="flex flex-wrap gap-2">
          <Badge>Chip</Badge>
          <Badge variant="secondary">Secondary</Badge>
          <Badge variant="outline">Outline</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge variant="success">
            <CheckIcon /> Completed
          </Badge>
          <Badge variant="warning">
            <ClockIcon /> Waiting
          </Badge>
          <Badge variant="urgent">
            <AlertTriangleIcon /> Urgent
          </Badge>
          <Badge variant="done">
            <CircleCheckIcon /> Done
          </Badge>
          <Badge variant="alert">
            <BellIcon /> Follow-up due
          </Badge>
        </div>
        <Alert className="border-alert-foreground/25 bg-alert text-alert-foreground">
          <AlertTriangleIcon className="text-alert-foreground" />
          <AlertTitle>Allergy alert</AlertTitle>
          <AlertDescription>Penicillin: severe skin reaction. Confirm before prescribing.</AlertDescription>
        </Alert>
      </Block>

      <Block title="Input · Textarea · Label · Select">
        <div className="space-y-3">
          <div className="grid gap-1.5">
            <Label htmlFor="g-name">Name</Label>
            <Input id="g-name" placeholder="Asha Rao" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="g-id">Patient ID</Label>
            <Input id="g-id" className="font-mono" defaultValue="PCT-2026-0042" readOnly />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="g-note">Notes</Label>
            <Textarea id="g-note" placeholder="Chief complaint in the patient's words…" />
          </div>
          <div className="grid gap-1.5">
            <Label>Role</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Choose a role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="DOCTOR">Doctor</SelectItem>
                <SelectItem value="RECEPTIONIST">Receptionist</SelectItem>
                <SelectItem value="ADMIN">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Block>

      <Block title="Checkbox · Radio · Switch · Slider · Progress">
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Checkbox id="g-fever" defaultChecked />
            <Label htmlFor="g-fever">Fever</Label>
            <Checkbox id="g-cough" />
            <Label htmlFor="g-cough">Cough</Label>
          </div>
          <RadioGroup defaultValue="NEVER" className="flex gap-4">
            {["NEVER", "FORMER", "CURRENT"].map((v) => (
              <div key={v} className="flex items-center gap-2">
                <RadioGroupItem value={v} id={`g-${v}`} />
                <Label htmlFor={`g-${v}`}>{v.charAt(0) + v.slice(1).toLowerCase()}</Label>
              </div>
            ))}
          </RadioGroup>
          <div className="flex items-center gap-2">
            <Switch id="g-follow" defaultChecked />
            <Label htmlFor="g-follow">Needs follow-up</Label>
          </div>
          <div className="grid gap-2">
            <Label>Pain severity</Label>
            <Slider defaultValue={[6]} max={10} step={1} />
          </div>
          <Progress value={64} />
        </div>
      </Block>

      <Block title="Form (react-hook-form + zod)">
        <DemoForm />
      </Block>

      <Block title="Tabs · Accordion">
        <Tabs defaultValue="history">
          <TabsList>
            <TabsTrigger value="history">History</TabsTrigger>
            <TabsTrigger value="exam">Examination</TabsTrigger>
            <TabsTrigger value="rx">Prescription</TabsTrigger>
          </TabsList>
          <TabsContent value="history" className="text-sm text-muted-foreground">
            Chief complaints, present illness and review of systems.
          </TabsContent>
          <TabsContent value="exam" className="text-sm text-muted-foreground">
            General and systemic examination, body map.
          </TabsContent>
          <TabsContent value="rx" className="text-sm text-muted-foreground">
            Drugs, doses and instructions.
          </TabsContent>
        </Tabs>
        <Accordion type="single" collapsible>
          <AccordionItem value="a">
            <AccordionTrigger>Why cookies, not localStorage?</AccordionTrigger>
            <AccordionContent>
              httpOnly cookies can&apos;t be read by scripts, so an XSS bug can&apos;t steal them.
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="b">
            <AccordionTrigger>Who sees private notes?</AccordionTrigger>
            <AccordionContent>Only doctors and admins.</AccordionContent>
          </AccordionItem>
        </Accordion>
      </Block>

      <Block title="Dialog · Sheet · Popover · Dropdown · Tooltip">
        <div className="flex flex-wrap gap-2">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline">Dialog</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Complete this visit?</DialogTitle>
                <DialogDescription>A completed visit is read-only.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline">Cancel</Button>
                <Button>Complete</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline">Sheet</Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Patient summary</SheetTitle>
                <SheetDescription>Slides in from the right.</SheetDescription>
              </SheetHeader>
            </SheetContent>
          </Sheet>

          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline">Popover</Button>
            </PopoverTrigger>
            <PopoverContent className="text-sm">Last visit: 12 Nov 2026, Dr. Mehta.</PopoverContent>
          </Popover>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline">Menu</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuLabel>Account</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem>
                <UserIcon /> Profile
              </DropdownMenuItem>
              <DropdownMenuItem>
                <SettingsIcon /> Settings
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Info">
                <InfoIcon />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Tooltips show on hover and focus</TooltipContent>
          </Tooltip>
        </div>
      </Block>

      <Block title="Toast (sonner)">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => toast("Draft saved", { description: "Autosaved a moment ago" })}
          >
            Default
          </Button>
          <Button variant="outline" onClick={() => toast.success("Visit completed")}>
            Success
          </Button>
          <Button variant="outline" onClick={() => toast.warning("Slot almost full")}>
            Warning
          </Button>
          <Button
            variant="outline"
            onClick={() => toast.error("Couldn't save", { description: "Try again." })}
          >
            Error
          </Button>
        </div>
      </Block>

      <Block title="Card · Avatar · Separator · Skeleton">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <Avatar>
                <AvatarFallback>AR</AvatarFallback>
              </Avatar>
              <div>
                <CardTitle>Asha Rao</CardTitle>
                <CardDescription className="font-mono">PCT-2026-0042</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Separator />
            <p>34 y · Female · O+</p>
          </CardContent>
          <CardFooter>
            <Button size="sm">Open case</Button>
          </CardFooter>
        </Card>
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Skeleton (loading state)</p>
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
          <Skeleton className="h-20 w-full" />
        </div>
      </Block>

      <Block title="Table · ScrollArea">
        <Table>
          <TableCaption>Today&apos;s queue</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>Token</TableHead>
              <TableHead>Patient</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="font-mono">#1</TableCell>
              <TableCell>Asha Rao</TableCell>
              <TableCell>
                <Badge className="bg-success text-success-foreground">Done</Badge>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-mono">#2</TableCell>
              <TableCell>Ravi Kumar</TableCell>
              <TableCell>
                <Badge className="bg-warning text-warning-foreground">Waiting</Badge>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <ScrollArea className="h-24 rounded-md border">
          <ul className="space-y-1 p-3 text-sm">
            {[
              "Paracetamol 650 mg",
              "Cetirizine 10 mg",
              "Pantoprazole 40 mg",
              "Amlodipine 5 mg",
              "Metformin 500 mg",
            ].map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </ScrollArea>
      </Block>

      <Block title="Calendar">
        <Calendar mode="single" selected={date} onSelect={setDate} className="rounded-md border" />
        <p className="text-sm text-muted-foreground">
          {date ? format(date, "EEEE, d MMM yyyy") : "Pick a date"}
        </p>
      </Block>

      <Block title="Command (search palette)">
        <Command className="rounded-lg border">
          <CommandInput placeholder="Search patients, drugs…" />
          <CommandList>
            <CommandEmpty>No results.</CommandEmpty>
            <CommandGroup heading="Patients">
              <CommandItem>
                <UserIcon /> Asha Rao
              </CommandItem>
              <CommandItem>
                <UserIcon /> Ravi Kumar
              </CommandItem>
            </CommandGroup>
            <CommandGroup heading="Drugs">
              <CommandItem>
                <CheckIcon /> Paracetamol 650 mg
              </CommandItem>
              <CommandItem>
                <CircleAlertIcon /> Aspirin 75 mg
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </Block>

      <Block title="Chart (recharts, chart-1…5)" className="lg:col-span-2 xl:col-span-2">
        <ChartContainer config={chartConfig} className="h-56 w-full">
          <BarChart data={chartData}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Bar dataKey="visits" fill="var(--color-visits)" radius={4} isAnimationActive={false} />
            <Bar dataKey="followUps" fill="var(--color-followUps)" radius={4} isAnimationActive={false} />
            <Bar dataKey="walkIns" fill="var(--color-walkIns)" radius={4} isAnimationActive={false} />
          </BarChart>
        </ChartContainer>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} className="h-3 flex-1 rounded-full" style={{ background: `var(--chart-${n})` }} />
          ))}
        </div>
      </Block>

      <Block title="Alert">
        <div className="space-y-2">
          <Alert>
            <InfoIcon />
            <AlertTitle>Heads up</AlertTitle>
            <AlertDescription>Vitals are recorded at check-in.</AlertDescription>
          </Alert>
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>Couldn&apos;t save</AlertTitle>
            <AlertDescription>Phone number already registered.</AlertDescription>
          </Alert>
        </div>
      </Block>
    </div>
  );
}
