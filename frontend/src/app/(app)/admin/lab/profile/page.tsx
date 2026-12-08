import type { Metadata } from "next";

import { ProfileLab } from "../_lab/profile";

export const metadata: Metadata = { title: "Lab: profile" };

export default function ProfileLabPage() {
  return <ProfileLab />;
}
