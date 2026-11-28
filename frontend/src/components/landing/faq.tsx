import Link from "next/link";

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

import { FAQS } from "./content";
import { Section, SectionHeading } from "./section";

export function Faq() {
  return (
    <Section id="faq" tone="mist">
      <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div>
          <SectionHeading
            id="faq"
            eyebrow="FAQ"
            title="Questions about privacy and data"
            lede="Short answers about who sees what, where records live and how PDFs are made."
          />
          <p className="mt-6 text-sm text-ink-body">
            More about the project on the{" "}
            <Link href="/about" className="text-clay-text underline underline-offset-4">
              about page
            </Link>
            .
          </p>
        </div>
        <div className="rounded-lg border border-line bg-card px-6 py-2 shadow-highlight">
          <Accordion type="single" collapsible>
            {FAQS.map((faq, i) => (
              <AccordionItem key={faq.question} value={`faq-${i}`}>
                <AccordionTrigger className="text-base">{faq.question}</AccordionTrigger>
                <AccordionContent className="pb-4 text-[15px] leading-relaxed text-ink-body">
                  <p>{faq.answer}</p>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </Section>
  );
}
