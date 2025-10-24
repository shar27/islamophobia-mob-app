
import { Router } from "express";
import { Issuer, generators } from "openid-client";


const router = Router();

const {
  EXTERNALID_METADATA,
  EXTERNALID_CLIENT_ID,
  EXTERNALID_CLIENT_SECRET,
  EXTERNALID_REDIRECT_URI,
  EXTERNALID_POST_LOGOUT_REDIRECT_URI,
} = process.env;

let clientPromise: Promise<any> | null = null;
function getClient() {
  if (!clientPromise) {
    clientPromise = (async () => {
      const issuer = await Issuer.discover(EXTERNALID_METADATA!);
      return new issuer.Client({
        client_id: EXTERNALID_CLIENT_ID!,
        client_secret: EXTERNALID_CLIENT_SECRET!,
        redirect_uris: [EXTERNALID_REDIRECT_URI!],
        response_types: ["code"],
      });
    })();
  }
  return clientPromise;
}

// Start login
router.get("/login", async (req: any, res) => {
  const client = await getClient();
  const code_verifier = generators.codeVerifier();
  const code_challenge = generators.codeChallenge(code_verifier);
  req.session.code_verifier = code_verifier;

  const url = client.authorizationUrl({
    scope: "openid profile email offline_access",
    code_challenge,
    code_challenge_method: "S256",
  });
  res.redirect(url);
});

// Handle callback
router.get("/callback", async (req: any, res) => {
  try {
    const client = await getClient();
    const params = client.callbackParams(req);
    const tokenSet = await client.callback(
      EXTERNALID_REDIRECT_URI!,
      params,
      { code_verifier: req.session.code_verifier }
    );

const claims = tokenSet.claims();
console.log("🔐 Azure claims:", claims);

// --- Use roles from Azure AD token ---
let roles: string[] = [];

// First, try to get roles from the token claims (Azure AD App Roles)
if (claims.roles && Array.isArray(claims.roles)) {
  roles = claims.roles;
  console.log("✅ Roles assigned from Azure AD:", roles);
}

// Fallback: If no roles in token, assign based on email domain
if (roles.length === 0 && claims.email) {
  const domain = claims.email.split("@")[1]?.toLowerCase() || "";
  console.log("📧 Extracted domain:", domain);

  switch (domain) {
    case "swiftukproperties.co.uk":
      roles = ["SuperAdmin"];
      break;
    case "highwycombeelectrician.co.uk":
      roles = ["Partner_HighWycombe"];
      break;
    case "manchesterbuilder.co.uk":
      roles = ["Partner_Manchester"];
      break;
    default:
      roles = [];
  }
  
  if (roles.length > 0) {
    console.log("✅ Roles assigned from email domain:", roles);
  }
}

req.session.isAuthenticated = true;
req.session.user = {
  sub: claims.sub,
  name: claims.name,
  email: claims.email,
  roles,
};
console.log("✅ Session user created:", req.session.user);

    res.redirect("/admin");
  } catch (err) {
    console.error("Auth callback error:", err);
    res.status(401).send("Login failed");
  }
});


// Session check
router.get("/me", (req: any, res) => {
  res.json({
    isAuthenticated: !!req.session?.isAuthenticated,
    user: req.session?.user ?? null,
  });
});

// Logout
router.post("/logout", (req: any, res) => {
  req.session.destroy(() => {
    res.redirect(EXTERNALID_POST_LOGOUT_REDIRECT_URI!);
  });
});

export default router;
