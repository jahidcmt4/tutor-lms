/**
 * LMS Certificate settings shared by the widget and its Editor panel (no React, no DOM), plus all widget copy.
 * Props are camelCase in the widget, kebab-case attributes in the panel.
 */
export const CERTIFICATE_PROPS = ['accentColor', 'showPrint'] as const;
export type CertificateProp = (typeof CERTIFICATE_PROPS)[number];

/** Attribute name the panel writes for a prop: `accentColor` → `accent-color`. */
export const attr = (prop: CertificateProp): string => prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export const CERTIFICATE_DEFAULTS = {
  /** '' = use the accent colour from the app's Settings > Certificates. */
  accentColor: '',
  showPrint: true,
} as const;

export const CERTIFICATE = {
  regionLabel: 'Certificate',
  title: 'Certificate of completion',
  presented: 'This certifies that',
  completed: 'has successfully completed the course',
  issuedOn: 'Issued on',
  code: 'Certificate code',
  verify: (url: string) => `Verify this certificate at ${url}`,
  valid: 'Valid certificate',
  yours: 'This is your certificate',
  print: 'Print / Save as PDF',
  printHint: 'Choose "Save as PDF" in the print dialog to download it.',
  notFoundTitle: 'Certificate not found',
  notFoundText: 'Check the code in the link. Certificates are issued when a course is completed.',
  noCodeTitle: 'No certificate selected',
  noCodeText: 'Open this page from a "View certificate" link, or add ?code= with a certificate code to the address.',
  editorNote: 'Sample certificate. Visitors see the certificate from the link they open (?code=…).',
  sample: {
    code: 'SAMPLE2345AB',
    name: 'Alex Morgan',
    courseTitle: 'Introduction to Web Design',
    siteName: 'Your site name',
  },
} as const;

export const CERTIFICATE_PANEL = {
  design: 'Design',
  accent: 'Accent colour',
  accentHint: 'Leave as is to use the colour from the app Settings > Certificates.',
  resetAccent: 'Use the app colour',
  showPrint: 'Show "Print / Save as PDF" button',
  help: 'Signature, logo and default colour are set in the app dashboard: Settings > Certificates.',
} as const;
