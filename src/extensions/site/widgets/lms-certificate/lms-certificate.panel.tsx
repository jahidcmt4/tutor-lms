/**
 * LMS Certificate settings panel (Editor side panel, SITE-05): accent colour (empty = the colour from the app's
 * Settings > Certificates) and the "Print / Save as PDF" button on/off. Values are saved as strings with
 * `widget.setProp('<kebab-name>', value)`; the widget parses them with `src/site/ui/props.ts`.
 *
 * Docs: https://dev.wix.com/docs/sdk/host-modules/editor/widget/get-prop
 *       https://dev.wix.com/docs/sdk/host-modules/editor/widget/set-prop
 *       https://dev.wix.com/docs/sdk/host-modules/editor/inputs/select-color
 */
import { useEffect, useState, type FC } from 'react';
import { inputs, widget } from '@wix/editor';
import { FillPreview, FormField, SectionHelper, SidePanel, TextButton, ToggleSwitch, WixDesignSystemProvider } from '@wix/design-system';
import '@wix/design-system/styles.global.css';
import { boolProp, colorProp, DEFAULT_ACCENT } from '../../../../site/ui/props.ts';
import { attr, CERTIFICATE_DEFAULTS, CERTIFICATE_PANEL, type CertificateProp } from './lms-certificate.config.ts';

interface Values {
  accentColor: string;
  showPrint: boolean;
}

async function read(prop: CertificateProp): Promise<string | undefined> {
  try {
    const value: unknown = await widget.getProp(attr(prop));
    return typeof value === 'string' ? value : undefined;
  } catch (error) {
    console.error('[lms] panel getProp', prop, error);
    return undefined;
  }
}

function save(prop: CertificateProp, value: string): void {
  widget.setProp(attr(prop), value).catch((error: unknown) => console.error('[lms] panel setProp', prop, error));
}

const Panel: FC = () => {
  const [values, setValues] = useState<Values>({ ...CERTIFICATE_DEFAULTS });

  useEffect(() => {
    let live = true;
    void Promise.all([read('accentColor'), read('showPrint')]).then(([accentColor, showPrint]) => {
      if (!live) return;
      setValues({ accentColor: colorProp(accentColor, ''), showPrint: boolProp(showPrint, CERTIFICATE_DEFAULTS.showPrint) });
    });
    return () => {
      live = false;
    };
  }, []);

  const update = <K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((old) => ({ ...old, [key]: value }));
    save(key, String(value));
  };

  return (
    <WixDesignSystemProvider>
      <SidePanel width="300" height="100vh">
        <SidePanel.Content noPadding stretchVertically>
          <SidePanel.Section title={CERTIFICATE_PANEL.design}>
            <SidePanel.Field>
              <FormField label={CERTIFICATE_PANEL.accent} infoContent={CERTIFICATE_PANEL.accentHint} labelPlacement="left" stretchContent={false}>
                <FillPreview
                  fill={values.accentColor || DEFAULT_ACCENT}
                  aria-label={CERTIFICATE_PANEL.accent}
                  onClick={() =>
                    inputs.selectColor(values.accentColor || DEFAULT_ACCENT, {
                      onChange: (value) => {
                        const next = colorProp(value, '');
                        if (next) update('accentColor', next);
                      },
                    })
                  }
                />
              </FormField>
            </SidePanel.Field>
            {values.accentColor && (
              <SidePanel.Field>
                <TextButton size="small" onClick={() => update('accentColor', '')}>
                  {CERTIFICATE_PANEL.resetAccent}
                </TextButton>
              </SidePanel.Field>
            )}
            <SidePanel.Field>
              <FormField label={CERTIFICATE_PANEL.showPrint} labelPlacement="left" stretchContent={false}>
                <ToggleSwitch checked={values.showPrint} onChange={(e) => update('showPrint', e.target.checked)} />
              </FormField>
            </SidePanel.Field>
          </SidePanel.Section>
        </SidePanel.Content>
        <SidePanel.Footer noPadding>
          <SectionHelper fullWidth appearance="standard" border="topBottom">
            {CERTIFICATE_PANEL.help}
          </SectionHelper>
        </SidePanel.Footer>
      </SidePanel>
    </WixDesignSystemProvider>
  );
};

export default Panel;
