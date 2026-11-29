import type { Metadata } from "next";

import { QueueBoard } from "@/components/queue/queue-board";

export const metadata: Metadata = { title: "Queue" };

export default function Page() {
  return <QueueBoard />;
}
