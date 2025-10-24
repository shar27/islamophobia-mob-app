import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function partnerIdFromRoles(roles: string[]): string | null {
  const role = roles.find(r => r.startsWith("Partner_"));
  if (!role) return null;

  const mapping: Record<string, string> = {
    Partner_HighWycombe: "highwycombe-electrician",
    Partner_Manchester: "manchester-builder",
    // Add more mappings here
  };

  

  return mapping[role] ?? null;
}

