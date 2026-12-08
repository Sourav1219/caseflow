import type { Metadata } from "next";

import { Housekeeping } from "../_lab/housekeeping";
import { Story } from "../_lab/story";

export const metadata: Metadata = { title: "Lab: read the month" };

export default function StoryLabPage() {
  return (
    <>
      <Story />
      <Housekeeping />
    </>
  );
}
