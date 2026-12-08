// This module replaces the dashboard's Django client only in the local demo bundle.
import { demoData, type StaffRole } from "./fixtures";

export class ApiError extends Error {
  constructor(
    public status: number,
    public detail: string,
  ) {
    super(detail);
  }
}

export const isApiError = (error: unknown) => error instanceof ApiError;
let role: StaffRole = "ADMIN";
export function setDemoRole(next: StaffRole) {
  role = next;
}

export const api = {
  async get<T>(path: string, options?: { params?: Record<string, unknown> }): Promise<T> {
    return demoData(role, path, options?.params) as T;
  },
};
