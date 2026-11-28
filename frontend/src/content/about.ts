/**
 * About-page details. PLACEHOLDERS: replace the team and college entries with the real ones.
 */
export interface TeamMember {
  name: string;
  role: string;
  focus: string;
}

export const TEAM: TeamMember[] = [
  { name: "Team member 1", role: "Your role", focus: "What you built (e.g. Django API and data model)" },
  { name: "Team member 2", role: "Your role", focus: "What you built (e.g. case wizard frontend)" },
  { name: "Team member 3", role: "Your role", focus: "What you built (e.g. PDF prescriptions)" },
  { name: "Team member 4", role: "Your role", focus: "What you built (e.g. testing and docs)" },
];

export const COLLEGE = {
  name: "Your college name",
  department: "Department name",
  course: "Course and semester",
  guide: "Project guide's name",
  year: "Academic year",
} as const;

export interface StackGroup {
  title: string;
  items: string[];
}

export const STACK: StackGroup[] = [
  {
    title: "Backend",
    items: [
      "Python 3.13 and Django 6",
      "Django REST Framework",
      "JWT in httpOnly cookies (simplejwt)",
      "Swagger docs (drf-spectacular)",
      "WeasyPrint for PDFs",
      "Django admin (Unfold theme)",
    ],
  },
  {
    title: "Frontend",
    items: [
      "Next.js 16 (App Router) and React 19",
      "TypeScript, strict mode",
      "Tailwind CSS v4 and shadcn/ui",
      "TanStack Query and React Hook Form with Zod",
      "Motion, GSAP and Lenis on public pages",
      "React Three Fiber for the hero",
    ],
  },
  {
    title: "Data and quality",
    items: [
      "PostgreSQL 16",
      "Role checks on every API request",
      "Audit log of views and changes",
      "Automated backend tests",
      "ESLint, Prettier and type checks",
    ],
  },
];
