import { DatabaseIcon, GraduationCapIcon, MonitorIcon, ServerIcon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { BackendStatus } from "@/components/app/backend-status";
import { LightLines } from "@/components/fx/light-lines";
import { MouseFollowCard } from "@/components/fx/mouse-follow-card";
import { WordStagger } from "@/components/fx/word-stagger";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { FinalCta } from "@/components/landing/final-cta";
import { Section, SectionHeading } from "@/components/landing/section";
import { COLLEGE, STACK, TEAM } from "@/content/about";

export const metadata: Metadata = {
  title: "About",
  description: "CaseFlow is a college project: patient case taking software for general-medicine clinics.",
};

const initials = (name: string) =>
  name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

export default function AboutPage() {
  return (
    <>
      <section
        aria-labelledby="about-title"
        className="relative isolate overflow-hidden pt-32 pb-16 md:pt-40 md:pb-24"
      >
        <LightLines className="-z-10" columns={10} />
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Badge className="animate-word-in">About the project</Badge>
          <WordStagger
            id="about-title"
            text="A clinic notebook, rebuilt for how doctors take a history."
            italic={["history."]}
            className="mt-5 max-w-4xl font-display text-[2.5rem] leading-[1.04] tracking-tight text-balance sm:text-6xl"
          />
          <p
            className="mt-6 max-w-2xl animate-word-in text-lg text-ink-body"
            style={{ animationDelay: "0.6s" }}
          >
            CaseFlow is patient case taking software for general-medicine clinics: structured history taking,
            visits and follow-ups, prescriptions, appointments and a patient portal.
          </p>
        </div>
      </section>

      <Section id="project" tone="mist">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <SectionHeading
            id="project"
            eyebrow="The project"
            title="Why we built it"
            lede="Paper case sheets get lost, are hard to read and can't be searched. Generic clinic software often skips the history entirely."
          />
          <ul className="space-y-4 self-end text-ink-body">
            {[
              "Guide the doctor through a complete, ordered history instead of a blank text box.",
              "Keep every visit, vitals reading and prescription for a patient in one place.",
              "Give reception, doctors, patients and admins exactly the access they need, checked on the server.",
              "Show Django clearly: models, a REST API and the admin site do the real work.",
            ].map((goal) => (
              <li
                key={goal}
                className="flex gap-3 rounded-md border border-line bg-card p-4 shadow-highlight"
              >
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-sage" />
                {goal}
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section id="team">
        <SectionHeading id="team" eyebrow="Team" title="The people behind it" />
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TEAM.map((member) => (
            <MouseFollowCard as="li" key={member.name} className="p-6">
              <Avatar size="lg">
                <AvatarFallback>{initials(member.name)}</AvatarFallback>
              </Avatar>
              <h3 className="mt-5 font-display text-2xl">{member.name}</h3>
              <p className="text-sm font-medium text-ink-heading">{member.role}</p>
              <p className="mt-2 text-sm text-ink-muted">{member.focus}</p>
            </MouseFollowCard>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-4 rounded-lg border border-line bg-card p-6 shadow-highlight">
          <span className="grid size-11 place-items-center rounded-md bg-accent-soft text-accent-text">
            <GraduationCapIcon aria-hidden className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-2xl">{COLLEGE.name}</h3>
            <p className="text-sm text-ink-muted">
              {COLLEGE.department} · {COLLEGE.course} · {COLLEGE.year}
            </p>
          </div>
          <p className="text-sm text-ink-body">Guided by {COLLEGE.guide}</p>
        </div>
      </Section>

      <Section id="stack" tone="mist">
        <SectionHeading
          id="stack"
          eyebrow="Tech stack"
          title="Django at the core"
          lede="The backend owns the data and every permission; the frontend is a fast, accessible window onto it."
        />
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {STACK.map((group, i) => {
            const Icon = [ServerIcon, MonitorIcon, DatabaseIcon][i] ?? ServerIcon;
            return (
              <div key={group.title} className="rounded-lg border border-line bg-card p-6 shadow-highlight">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-md bg-accent-soft text-accent-text">
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <h3 className="font-display text-2xl">{group.title}</h3>
                </div>
                <ul className="mt-5 space-y-2 text-sm text-ink-body">
                  {group.items.map((item) => (
                    <li key={item} className="flex gap-2.5">
                      <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-sage" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        <div className="mt-6 rounded-lg border border-line bg-card p-6 shadow-highlight">
          <h3 className="font-sans text-sm font-semibold text-ink-heading">Live system check</h3>
          <div className="mt-2">
            <Suspense fallback={<p className="text-sm text-ink-muted">Checking backend…</p>}>
              <BackendStatus />
            </Suspense>
          </div>
        </div>
      </Section>

      <FinalCta
        title="See it working"
        body="Log in with a demo account, or go back and scroll through the features."
        secondary={{ href: "/", label: "Back to the home page" }}
      />
    </>
  );
}
