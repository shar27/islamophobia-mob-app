import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function partnerIdFromRoles(roles: string[]): string | null {
  // SuperAdmin gets full access (shouldn't reach here, but safety check)
  if (roles.includes("SuperAdmin")) {
    return null;
  }
  
  // Ignore generic/system roles
  const systemRoles = ["Guest", "User", "partner", "SuperAdmin"];
  
  // For partners, use their first non-system role as partnerId
  // e.g., "highwycombe-electrician", "manchester-builder", etc.
  const partnerRole = roles.find(role => !systemRoles.includes(role));
  
  return partnerRole || null;
}

