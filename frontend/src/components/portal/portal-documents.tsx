"use client";

/** The patient's documents: their own uploads and the clinic's reports. They can delete only their own. */
import {
  DocumentLibrary,
  type DocumentItem,
  type DocumentSource,
} from "@/components/documents/documents-tab";
import { api } from "@/lib/api";

import { PortalPage } from "./portal-page";
import type { PortalDocument } from "./use-portal";

const source: DocumentSource = {
  upload: { path: "/api/portal/documents/", fields: {}, queryKey: ["portal", "documents"] },
  list: async () => {
    const items = await api.get<PortalDocument[]>("/api/portal/documents/");
    return { items, total: items.length };
  },
  thumbnail: (doc) => (doc as DocumentItem & PortalDocument).thumbnail_url,
  canDelete: (doc) => (doc as DocumentItem & PortalDocument).can_delete,
  remove: (doc) => api.delete(`/api/portal/documents/${doc.id}/`),
};

export function PortalDocuments() {
  return (
    <PortalPage
      title="Documents"
      intro="Reports from the clinic, and anything you upload for your doctor to see."
    >
      <DocumentLibrary
        source={source}
        emptyText="Upload an old report or scan, and your doctor can see it at your next visit."
      />
    </PortalPage>
  );
}
