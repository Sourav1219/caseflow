import type { Metadata } from "next";

import { BannerLab } from "@/app/ui/lab/banner/banner-lab";

export const metadata: Metadata = { title: "Lab: banner art" };

/** Same lab as /ui/lab/banner (open to every role in development), inside the admin lab's switcher. */
export default function BannerLabPage() {
  return <BannerLab />;
}
