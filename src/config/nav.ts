/** One name per page. Menus, page titles, the footer and links all use these. */
export const PAGES = {
  app: "At a glance",
  treasury: "Your treasury",
  agent: "Agent payments",
  key: "Post-quantum key",
  tool: "Withdrawal tool",
  evidence: "Evidence",
  token: "Token",
  code: "Pay from code",
  activity: "History",
  sigtest: "Signature test",
  roadmap: "Roadmap",
  security: "Keys & risks",
  documentation: "Handbook",
  settings: "Network & storage",
} as const;

/** The button that opens the app pages. */
export const OPEN_APP = "Open KASSTRA";

/** Header of the home page. */
export const HEADER_NAV = [
  { href: "/#infrastructure", label: "How it works" },
  { href: "/treasury", label: PAGES.treasury },
  { href: "/security", label: PAGES.security },
  { href: "/#developers", label: "For builders" },
];
/** Home page menu on phones. */
export const HOME_MENU = [...HEADER_NAV, { href: "/documentation", label: PAGES.documentation }, { href: "/app", label: OPEN_APP }];

/** Header of the app pages. */
export const APP_HEADER = [
  { href: "/app", label: PAGES.app },
  { href: "/security", label: PAGES.security },
];

/** Sidebar of the app pages. The first group works with a treasury; the second explains it. */
export const APP_HOME = { href: "/app", label: PAGES.app };
export const APP_NAV = [
  { href: "/treasury", label: PAGES.treasury },
  { href: "/agent", label: PAGES.agent },
  { href: "/key", label: PAGES.key },
  { href: "/evidence", label: PAGES.evidence },
  { href: "/token", label: PAGES.token },
  { href: "/documentation#agents", label: PAGES.code },
  { href: "/activity", label: PAGES.activity },
];
export const APP_RESOURCES = [
  { href: "/key#withdraw-tool", label: PAGES.tool },
  { href: "/evidence#signature-test", label: PAGES.sigtest },
  { href: "/roadmap", label: PAGES.roadmap },
  { href: "/security", label: PAGES.security },
  { href: "/documentation", label: PAGES.documentation },
  { href: "/settings", label: PAGES.settings },
];
