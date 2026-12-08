import type { Metadata } from "next";

import { Crowd } from "../_lab/crowd";
import { Housekeeping } from "../_lab/housekeeping";

export const metadata: Metadata = { title: "Lab: one crowd" };

export default function CrowdLabPage() {
  return (
    <>
      <Crowd />
      <Housekeeping />
    </>
  );
}
