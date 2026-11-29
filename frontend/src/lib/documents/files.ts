/** Patient documents: categories, and the same file checks the server makes (type, size, content). */
import type { components } from "@/types/api";

export type PatientDocument = components["schemas"]["PatientDocument"];
export type DocumentCategory = components["schemas"]["CategoryEnum"];

export const CATEGORIES = [
  { value: "LAB", label: "Lab report" },
  { value: "IMAGING", label: "Imaging" },
  { value: "PRESCRIPTION", label: "Prescription" },
  { value: "OTHER", label: "Other" },
] as const;

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp";

const SIGNATURES: Record<string, number[]> = {
  pdf: [0x25, 0x50, 0x44, 0x46, 0x2d], // %PDF-
  jpg: [0xff, 0xd8, 0xff],
  jpeg: [0xff, 0xd8, 0xff],
  png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  webp: [0x52, 0x49, 0x46, 0x46], // RIFF, with "WEBP" at offset 8
};

export const extensionOf = (name: string) => name.slice(name.lastIndexOf(".") + 1).toLowerCase();
export const isPdf = (name: string) => extensionOf(name) === "pdf";

/** Why this file can't be uploaded, or null if it can. The server checks again. */
export async function fileProblem(file: File): Promise<string | null> {
  const extension = extensionOf(file.name);
  const signature = file.name.includes(".") ? SIGNATURES[extension] : undefined;
  if (!signature) return "Only PDF, JPG, JPEG, PNG and WEBP files are allowed.";
  if (file.size > MAX_FILE_BYTES) return "File is too large (max 10 MB).";
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const matches =
    signature.every((byte, i) => head[i] === byte) &&
    (extension !== "webp" || String.fromCharCode(...head.slice(8, 12)) === "WEBP");
  return matches ? null : "File content does not match its extension.";
}

export function fileSize(bytes: number | null | undefined): string {
  if (bytes == null) return "";
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
