// server/types/express.d.ts
import "express";
import "express-session";

declare module "express-serve-static-core" {
  interface Request {
    user?: {
      sub: string;
      email: string;
      name: string;
      roles: string[];
    };
  }
}

declare module "express-session" {
  interface SessionData {
    isAuthenticated?: boolean;
    user?: {
      sub: string;
      name: string;
      email: string;
      roles: string[];
    };
    code_verifier?: string;
  }
}