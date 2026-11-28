"use client";

import {
  BoldIcon,
  CalendarIcon,
  ChevronRightIcon,
  ClipboardListIcon,
  ItalicIcon,
  PillIcon,
  SearchIcon,
  UnderlineIcon,
  UserRoundIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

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
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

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
    <section
      className={`space-y-3 rounded-lg border border-line bg-card p-5 shadow-highlight ${className ?? ""}`}
    >
      <h3 className="font-mono text-xs tracking-wide text-ink-muted uppercase">{title}</h3>
      {children}
    </section>
  );
}

const DRUGS = [
  "Paracetamol 650 mg",
  "Cetirizine 10 mg",
  "Pantoprazole 40 mg",
  "Amlodipine 5 mg",
  "Metformin 500 mg",
  "Azithromycin 500 mg",
];

/** shadcn components added in the component upgrade, styled by the same tokens. */
export function GalleryExtra() {
  const [range, setRange] = useState("week");

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
      <Block title="Alert dialog · hover card · kbd · spinner">
        <div className="flex flex-wrap items-center gap-2">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button>Complete visit</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Complete this visit?</AlertDialogTitle>
                <AlertDialogDescription>
                  A completed visit becomes read-only. You can still add a follow-up later.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep editing</AlertDialogCancel>
                <AlertDialogAction onClick={() => toast.success("Visit completed")}>
                  Complete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <HoverCard>
            <HoverCardTrigger asChild>
              <Button variant="link">@dr_mehta</Button>
            </HoverCardTrigger>
            <HoverCardContent>
              <div className="flex gap-3">
                <Avatar>
                  <AvatarFallback>RM</AvatarFallback>
                </Avatar>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-ink-heading">Dr. Rohan Mehta</p>
                  <p className="text-xs text-ink-muted">MBBS, MD (General Medicine)</p>
                  <p className="text-xs text-ink-muted">Mon–Sat · 9:00–13:00, 17:00–20:00</p>
                </div>
              </div>
            </HoverCardContent>
          </HoverCard>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm text-ink-muted">
          <span className="inline-flex items-center gap-2">
            Search
            <KbdGroup>
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
            </KbdGroup>
          </span>
          <span className="inline-flex items-center gap-2">
            <Spinner /> Loading patients…
          </span>
        </div>
      </Block>

      <Block title="Combobox (searchable picker)">
        <Combobox items={DRUGS}>
          <ComboboxInput placeholder="Search drugs…" />
          <ComboboxContent>
            <ComboboxEmpty>No drug found.</ComboboxEmpty>
            <ComboboxList>
              {(item: string) => (
                <ComboboxItem key={item} value={item}>
                  <PillIcon className="text-sage" /> {item}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
        <p className="text-xs text-ink-muted">Type to filter; arrow keys and Enter to choose.</p>
      </Block>

      <Block title="Breadcrumb · pagination">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="#">Patients</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="#">Asha Rao</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>Visit · 28 Nov</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <Pagination>
          <PaginationContent>
            <PaginationItem>
              <PaginationPrevious href="#" />
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#">1</PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#" isActive>
                2
              </PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationLink href="#">3</PaginationLink>
            </PaginationItem>
            <PaginationItem>
              <PaginationEllipsis />
            </PaginationItem>
            <PaginationItem>
              <PaginationNext href="#" />
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      </Block>

      <Block title="Toggle group · button group">
        <ToggleGroup
          type="single"
          value={range}
          onValueChange={(v) => v && setRange(v)}
          variant="outline"
          aria-label="Date range"
        >
          <ToggleGroupItem value="today">Today</ToggleGroupItem>
          <ToggleGroupItem value="week">This week</ToggleGroupItem>
          <ToggleGroupItem value="month">This month</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="multiple" aria-label="Text style">
          <ToggleGroupItem value="bold" aria-label="Bold">
            <BoldIcon />
          </ToggleGroupItem>
          <ToggleGroupItem value="italic" aria-label="Italic">
            <ItalicIcon />
          </ToggleGroupItem>
          <ToggleGroupItem value="underline" aria-label="Underline">
            <UnderlineIcon />
          </ToggleGroupItem>
        </ToggleGroup>
        <ButtonGroup>
          <Button variant="outline">
            <CalendarIcon /> Reschedule
          </Button>
          <Button variant="outline">Cancel</Button>
          <Button variant="outline">No-show</Button>
        </ButtonGroup>
      </Block>

      <Block title="Item (list rows)">
        <div className="space-y-2">
          <Item variant="outline">
            <ItemMedia>
              <Avatar>
                <AvatarFallback>AR</AvatarFallback>
              </Avatar>
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Asha Rao</ItemTitle>
              <ItemDescription className="font-mono">PCT-2026-0042 · token #3</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button size="sm" variant="outline">
                Open <ChevronRightIcon data-icon="inline-end" />
              </Button>
            </ItemActions>
          </Item>
          <Item variant="muted">
            <ItemMedia variant="icon">
              <ClipboardListIcon />
            </ItemMedia>
            <ItemContent>
              <ItemTitle>Follow-up in 7 days</ItemTitle>
              <ItemDescription>Viral fever · Dr. Mehta</ItemDescription>
            </ItemContent>
          </Item>
        </div>
      </Block>

      <Block title="Empty state">
        <Empty className="border border-dashed border-line-strong">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UserRoundIcon />
            </EmptyMedia>
            <EmptyTitle>No patients waiting</EmptyTitle>
            <EmptyDescription>Checked-in patients appear here with their token number.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button size="sm" variant="outline">
              <SearchIcon /> Find a patient
            </Button>
          </EmptyContent>
        </Empty>
      </Block>
    </div>
  );
}
