import type { Metadata } from "next";

import { DayZoom } from "../_lab/day-zoom";
import { Housekeeping } from "../_lab/housekeeping";

export const metadata: Metadata = { title: "Lab: the clinic day" };

export default function DayLabPage() {
  return (
    <>
      <DayZoom />
      <Housekeeping />
    </>
  );
}
