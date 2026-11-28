import { FeaturesBento } from "@/components/landing/features-bento";
import { FinalCta } from "@/components/landing/final-cta";
import { Faq } from "@/components/landing/faq";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { PortalGrid } from "@/components/landing/portals";
import { ProductPreview } from "@/components/landing/product-preview";
import { Section, SectionHeading } from "@/components/landing/section";
import { StatsStrip } from "@/components/landing/stats-strip";
import { TechStrip } from "@/components/landing/tech-strip";

export default function LandingPage() {
  return (
    <>
      <Hero />
      <StatsStrip />
      <HowItWorks />

      <Section id="features" tone="mist">
        <SectionHeading
          id="features"
          eyebrow="Features"
          title="Everything a consultation needs, nothing it doesn't"
          lede="Press any tile for the details."
        />
        <div className="mt-12">
          <FeaturesBento />
        </div>
      </Section>

      <Section id="portals">
        <SectionHeading
          id="portals"
          eyebrow="Portals"
          title="Four portals, one record"
          lede="Each role sees only what it needs. The rules are enforced by Django on every request; the interface only hides what you can't use."
        />
        <div className="mt-12">
          <PortalGrid />
        </div>
      </Section>

      <Section id="preview" tone="mist">
        <SectionHeading
          id="preview"
          eyebrow="Product preview"
          title="A case wizard that stays out of the way"
          lede="Steps on the left, one calm form on the right, the allergy always in view."
          align="center"
        />
        <ProductPreview />
      </Section>

      <TechStrip />
      <Faq />
      <FinalCta />
    </>
  );
}
