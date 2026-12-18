/**
 * LMS Certificate widget (SITE-05, CRT-02, CRT-03, architecture §7 page `certificate`): reads `?code=` and
 * shows the certificate from `GET /site/certificate` (public: anyone with the link can verify it).
 * - Valid: a landscape certificate card (border ornament, "Certificate of completion", member name, course,
 *   date, site name, signature and logo from Settings > Certificates, code + verify link) and a
 *   "Print / Save as PDF" button. The PDF comes from the browser print dialog (`SERVER_PDF_AVAILABLE = false`,
 *   LMS-ADR-14); the print stylesheet prints only the certificate on one landscape page.
 * - Unknown code: "Certificate not found". No code on the live site: "No certificate selected".
 * - Editor: a sample certificate.
 */
import { useEffect, useState, type FC } from 'react';
import type { Certificate, CertificateLook, CertificateResponse } from '../../../../lib/types.ts';
import { CERT_CODE_PATTERN } from '../../../../lib/ids.ts';
import { isAbort, siteErrorMessage, siteRequest } from '../../../../site/api.ts';
import { queryParam, viewMode } from '../../../../site/location.ts';
import { COMMON } from '../../../../site/strings.ts';
import { Button, ErrorState, Spinner, StateMessage } from '../../../../site/ui/parts.tsx';
import { boolProp, colorProp, DEFAULT_ACCENT } from '../../../../site/ui/props.ts';
import { defineWidget, type StringProps } from '../../../../site/ui/widget.ts';
import { WidgetRoot } from '../../../../site/ui/WidgetRoot.tsx';
import { CERTIFICATE, CERTIFICATE_DEFAULTS, CERTIFICATE_PROPS, type CertificateProp } from './lms-certificate.config.ts';
import styles from './lms-certificate.module.css';

type Props = StringProps<CertificateProp>;

type State =
  | { kind: 'loading' }
  | { kind: 'editor' }
  | { kind: 'noCode' }
  | { kind: 'notFound' }
  | { kind: 'error'; message: string }
  | { kind: 'valid'; certificate: Certificate; look: CertificateLook | null; owner: boolean };

/** Code from the page address: case and spaces forgiven, like the server. '' when not a code. */
function codeFromUrl(): string {
  const code = queryParam('code').replace(/[\s-]/g, '').toUpperCase();
  return CERT_CODE_PATTERN.test(code) ? code : '';
}

/** This page's address with only `?code=` (the public verify link). */
function verifyUrl(code: string): string {
  if (typeof window === 'undefined') return `?code=${code}`;
  const { origin, pathname } = window.location;
  return `${origin}${pathname}?code=${encodeURIComponent(code)}`;
}

function dateText(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

const SealIcon: FC = () => (
  <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false" className={styles.seal}>
    <circle cx="32" cy="28" r="18" fill="currentColor" opacity="0.12" />
    <circle cx="32" cy="28" r="18" fill="none" stroke="currentColor" strokeWidth="2" />
    <circle cx="32" cy="28" r="13" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 3" />
    <path d="M25 28l5 5 9-10" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M22 43l-4 15 8-4 5 6 3-14M42 43l4 15-8-4-5 6-3-14" fill="currentColor" opacity="0.35" />
  </svg>
);

const CheckBadge: FC = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="9" />
    <path d="M8 12.5l2.5 2.5L16 9.5" />
  </svg>
);

const PrintIcon: FC = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 9V3h12v6" />
    <rect x="3" y="9" width="18" height="8" rx="2" />
    <path d="M6 14h12v7H6z" />
  </svg>
);

/** The printable certificate card. */
const CertificateCard: FC<{ certificate: Certificate; look: CertificateLook | null; sample?: boolean }> = ({ certificate, look, sample }) => {
  const logo = look?.logoUrl && /^https:\/\//i.test(look.logoUrl) ? look.logoUrl : '';
  const url = verifyUrl(certificate.code);
  return (
    <article className={styles.sheet} data-lms-certificate aria-label={CERTIFICATE.title}>
      <div className={styles.frame}>
        <span className={`${styles.corner} ${styles.tl}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.tr}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.bl}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.br}`} aria-hidden="true" />
        <div className={styles.inner}>
          <header className={styles.top}>
            {logo ? <img className={styles.logo} src={logo} alt="" /> : null}
            {certificate.siteName && <p className={styles.site}>{certificate.siteName}</p>}
          </header>
          <h2 className={styles.title}>{CERTIFICATE.title}</h2>
          <span className={styles.rule} aria-hidden="true" />
          <p className={styles.lead}>{CERTIFICATE.presented}</p>
          <p className={styles.name}>{certificate.name}</p>
          <p className={styles.lead}>{CERTIFICATE.completed}</p>
          <p className={styles.course}>{certificate.courseTitle}</p>
          <footer className={styles.bottom}>
            <div className={styles.cell}>
              <span className={styles.value}>{dateText(certificate.issuedAt)}</span>
              <span className={styles.line} aria-hidden="true" />
              <span className={styles.label}>{CERTIFICATE.issuedOn}</span>
            </div>
            <SealIcon />
            <div className={styles.cell}>
              <span className={styles.value}>{look?.signatureName || ' '}</span>
              <span className={styles.line} aria-hidden="true" />
              <span className={styles.label}>{look?.signatureTitle || ' '}</span>
            </div>
          </footer>
          <p className={styles.code}>
            {CERTIFICATE.code}: <span className={styles.mono}>{certificate.code}</span>
            {!sample && (
              <>
                <br />
                {CERTIFICATE.verify(url)}
              </>
            )}
          </p>
        </div>
      </div>
    </article>
  );
};

function sampleCertificate(): Certificate {
  return { ...CERTIFICATE.sample, issuedAt: new Date().toISOString() };
}

const CertificateWidget: FC<Props> = (props) => {
  const propAccent = colorProp(props.accentColor, CERTIFICATE_DEFAULTS.accentColor);
  const showPrint = boolProp(props.showPrint, CERTIFICATE_DEFAULTS.showPrint);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    void (async () => {
      const mode = await viewMode();
      if (!live) return;
      if (mode === 'Editor') return setState({ kind: 'editor' });
      const code = codeFromUrl();
      if (!code) return setState(queryParam('code') ? { kind: 'notFound' } : { kind: 'noCode' });
      setState({ kind: 'loading' });
      try {
        const res = await siteRequest<CertificateResponse>('site/certificate', { query: { code }, signal: controller.signal });
        if (!live) return;
        if (res?.valid && res.certificate) setState({ kind: 'valid', certificate: res.certificate, look: res.look, owner: res.owner === true });
        else setState({ kind: 'notFound' });
      } catch (error) {
        if (!live || isAbort(error, controller.signal)) return;
        setState({ kind: 'error', message: siteErrorMessage(error) });
      }
    })();
    return () => {
      live = false;
      controller.abort();
    };
  }, [reloadKey]);

  const look = state.kind === 'valid' ? state.look : null;
  const accent = propAccent || colorProp(look?.accent, '') || DEFAULT_ACCENT;

  let content;
  if (state.kind === 'loading') {
    content = <Spinner label={COMMON.loading} />;
  } else if (state.kind === 'noCode') {
    content = <StateMessage title={CERTIFICATE.noCodeTitle} text={CERTIFICATE.noCodeText} />;
  } else if (state.kind === 'notFound') {
    content = <StateMessage error title={CERTIFICATE.notFoundTitle} text={CERTIFICATE.notFoundText} />;
  } else if (state.kind === 'error') {
    content = <ErrorState message={state.message} onRetry={() => setReloadKey((k) => k + 1)} />;
  } else {
    const sample = state.kind === 'editor';
    const certificate = state.kind === 'valid' ? state.certificate : sampleCertificate();
    content = (
      <>
        {sample ? (
          <p className={styles.note}>{CERTIFICATE.editorNote}</p>
        ) : (
          <div className={styles.status} data-lms-no-print>
            <span className={styles.valid}>
              <CheckBadge />
              {CERTIFICATE.valid}
            </span>
            {state.kind === 'valid' && state.owner && <span className={styles.yours}>{CERTIFICATE.yours}</span>}
          </div>
        )}
        <CertificateCard certificate={certificate} look={look} sample={sample} />
        {showPrint && (
          <div className={styles.actions} data-lms-no-print>
            <Button onClick={() => (sample ? undefined : window.print())} aria-disabled={sample || undefined}>
              <PrintIcon />
              {CERTIFICATE.print}
            </Button>
            <span className={styles.hint}>{CERTIFICATE.printHint}</span>
          </div>
        )}
      </>
    );
  }

  return (
    <WidgetRoot label={CERTIFICATE.regionLabel} accent={accent} radius={12} className={styles.root}>
      {content}
    </WidgetRoot>
  );
};

export default defineWidget(CertificateWidget, CERTIFICATE_PROPS);
