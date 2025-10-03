import "dotenv/config";
import { Router, Request, Response } from "express";
import { ConfidentialClientApplication, CryptoProvider } from "@azure/msal-node";
import jwt from "jsonwebtoken";
import jwksClient from "jwks-rsa";

const router = Router();

/** ==== AZURE AD B2C CONFIG ==== */
const B2C_TENANT = process.env.EXTERNALID_TENANT!;
const B2C_POLICY = process.env.EXTERNALID_POLICY!;
const B2C_CLIENT_ID = process.env.EXTERNALID_CLIENT_ID!;
const B2C_CLIENT_SECRET = process.env.EXTERNALID_CLIENT_SECRET!;
const B2C_REDIRECT_URI = process.env.EXTERNALID_REDIRECT_URI!;
const B2C_POST_LOGOUT_REDIRECT_URI = process.env.EXTERNALID_POST_LOGOUT_REDIRECT_URI!;

const AUTHORITY = `https://${B2C_TENANT.split('.')[0]}.b2clogin.com/${B2C_TENANT}/${B2C_POLICY}`;
const METADATA_ENDPOINT = process.env.EXTERNALID_METADATA!;

/** ==== MSAL Configuration ==== */
const msalConfig = {
  auth: {
    clientId: B2C_CLIENT_ID,
    authority: AUTHORITY,
    clientSecret: B2C_CLIENT_SECRET,
    knownAuthorities: [`${B2C_TENANT.split('.')[0]}.b2clogin.com`],
  },
  system: {
    loggerOptions: {
      loggerCallback: (level: any, message: string) => {
        if (level <= 2) console.log(message); // Only errors and warnings
      },
    },
  },
};

const pca = new ConfidentialClientApplication(msalConfig);
const cryptoProvider = new CryptoProvider();

/** ==== JWKS Client for Token Validation ==== */
const jwksUri = METADATA_ENDPOINT.replace("/.well-known/openid-configuration", "/discovery/v2.0/keys");
const client = jwksClient({ jwksUri });

function getKey(header: any, callback: any) {
  client.getSigningKey(header.kid, (err, key) => {
    if (err) return callback(err);
    const signingKey = key?.getPublicKey();
    callback(null, signingKey);
  });
}

/** ==== SESSION STORAGE (In-Memory) ==== */
const adminSessions = new Map<string, { email: string; name: string; expiresAt: number }>();

/** ==== ROUTES ==== */

/**
 * GET /api/b2c-auth/login
 * Redirects to Azure AD B2C login page with MFA
 */
router.get("/login", async (req: Request, res: Response) => {
  try {
    const state = cryptoProvider.base64Encode(
      JSON.stringify({ timestamp: Date.now(), redirectTo: req.query.returnUrl || "/admin" })
    );
    const nonce = cryptoProvider.createNewGuid();

    const authCodeUrlParameters = {
      scopes: ["openid", "profile", "email"],
      redirectUri: B2C_REDIRECT_URI,
      state,
      nonce,
      prompt: "login", // Force login every time
    };

    const authUrl = await pca.getAuthCodeUrl(authCodeUrlParameters);
    console.log(`[B2C] Redirecting to: ${authUrl}`);
    res.redirect(authUrl);
  } catch (error: any) {
    console.error("[B2C] Login error:", error.message);
    res.status(500).json({ error: "Failed to initiate login" });
  }
});

/**
 * GET /api/b2c-auth/callback
 * Handles OAuth callback from Azure AD B2C
 */
router.get("/callback", async (req: Request, res: Response) => {
  try {
    const { code, state, error, error_description } = req.query;

    if (error) {
      console.error(`[B2C] Auth error: ${error_description}`);
      return res.redirect(`/admin?error=${encodeURIComponent(error_description as string)}`);
    }

    if (!code) {
      return res.redirect("/admin?error=No authorization code received");
    }

    // Exchange code for tokens
    const tokenRequest = {
      code: code as string,
      scopes: ["openid", "profile", "email"],
      redirectUri: B2C_REDIRECT_URI,
    };

    const response = await pca.acquireTokenByCode(tokenRequest);
    if (!response || !response.idToken) {
      throw new Error("No ID token received");
    }

    // Validate JWT token
    const decoded: any = await new Promise((resolve, reject) => {
      jwt.verify(response.idToken, getKey, { algorithms: ["RS256"] }, (err, decoded) => {
        if (err) return reject(err);
        resolve(decoded);
      });
    });

    console.log("[B2C] Token validated:", {
      email: decoded.emails?.[0] || decoded.email,
      name: decoded.name,
      amr: decoded.amr, // Authentication methods (includes MFA if used)
    });

    // Create session
    const sessionId = cryptoProvider.createNewGuid();
    const expiresAt = Date.now() + 8 * 60 * 60 * 1000; // 8 hours

    adminSessions.set(sessionId, {
      email: decoded.emails?.[0] || decoded.email,
      name: decoded.name,
      expiresAt,
    });

    // Clean up expired sessions
    for (const [id, session] of adminSessions.entries()) {
      if (session.expiresAt < Date.now()) {
        adminSessions.delete(id);
      }
    }

    // Set secure HTTP-only cookie
    res.cookie("admin_session", sessionId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 8 * 60 * 60 * 1000,
    });

    // Parse state to get redirect URL
    const stateData = state ? JSON.parse(cryptoProvider.base64Decode(state as string)) : {};
    const redirectTo = stateData.redirectTo || "/admin";

    res.redirect(redirectTo);
  } catch (error: any) {
    console.error("[B2C] Callback error:", error.message);
    res.redirect(`/admin?error=${encodeURIComponent("Authentication failed")}`);
  }
});

/**
 * GET /api/b2c-auth/session
 * Check if user has valid session
 */
router.get("/session", (req: Request, res: Response) => {
  const sessionId = req.cookies?.admin_session;

  if (!sessionId) {
    return res.json({ authenticated: false });
  }

  const session = adminSessions.get(sessionId);

  if (!session || session.expiresAt < Date.now()) {
    adminSessions.delete(sessionId);
    res.clearCookie("admin_session");
    return res.json({ authenticated: false });
  }

  res.json({
    authenticated: true,
    user: {
      email: session.email,
      name: session.name,
    },
  });
});

/**
 * POST /api/b2c-auth/logout
 * Logout user and redirect to B2C logout
 */
router.post("/logout", (req: Request, res: Response) => {
  const sessionId = req.cookies?.admin_session;

  if (sessionId) {
    adminSessions.delete(sessionId);
  }

  res.clearCookie("admin_session");

  const logoutUrl = `${AUTHORITY}/oauth2/v2.0/logout?post_logout_redirect_uri=${encodeURIComponent(
    B2C_POST_LOGOUT_REDIRECT_URI
  )}`;

  res.json({ logoutUrl });
});

/**
 * Middleware to protect admin routes
 */
export function requireAuth(req: Request, res: Response, next: any) {
  const sessionId = req.cookies?.admin_session;

  if (!sessionId) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const session = adminSessions.get(sessionId);

  if (!session || session.expiresAt < Date.now()) {
    adminSessions.delete(sessionId);
    res.clearCookie("admin_session");
    return res.status(401).json({ error: "Session expired" });
  }

  // Attach user to request
  (req as any).user = session;
  next();
}

export default router;
