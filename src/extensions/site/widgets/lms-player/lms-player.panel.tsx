/**
 * LMS Player settings panel (Editor side panel, SITE-03): design (Classic Free; Focus, Cinema Pro), accent colour, corner radius and the page links
 * the player uses (Course, Courses, Certificate; SP-2 fallback). Values are saved as strings with
 * `widget.setProp('<kebab-name>', value)`; the widget parses them with `src/site/ui/props.ts`.
 *
 * Docs: https://dev.wix.com/docs/sdk/host-modules/editor/widget/get-prop
 *       https://dev.wix.com/docs/sdk/host-modules/editor/widget/set-prop
 *       https://dev.wix.com/docs/sdk/host-modules/editor/inputs/select-color
 *       skill wix-app references/custom-element-widget/SETTINGS_PANEL.md (colour picker pattern)
 */
import { useEffect, useState, type FC } from 'react';
import { inputs, widget } from '@wix/editor';
import { FillPreview, FormField, Input, SidePanel, Slider, WixDesignSystemProvider } from '@wix/design-system';
import '@wix/design-system/styles.global.css';
import { DesignPicker } from '../../../../site/ui/DesignPicker.tsx';
import { designProp } from '../../../../site/ui/design.ts';
import { colorProp, intProp, pathProp } from '../../../../site/ui/props.ts';
import { attr, PLAYER_DEFAULTS, PLAYER_DESIGN_CHOICES, PLAYER_DESIGNS, RADIUS_MAX, type PlayerDesign, type PlayerProp } from './lms-player.config.ts';
import { PLAYER_PANEL } from './lms-player.strings.ts';

type PathKey = 'coursePageUrl' | 'coursesPageUrl' | 'certificatePageUrl';

interface Values {
  design: PlayerDesign;
  accentColor: string;
  cornerRadius: number;
  coursePageUrl: string;
  coursesPageUrl: string;
  certificatePageUrl: string;
}

const PATHS: readonly { key: PathKey; label: string; hint: string; placeholder: string }[] = [
  { key: 'coursePageUrl', label: PLAYER_PANEL.coursePage, hint: PLAYER_PANEL.coursePageHint, placeholder: '/course' },
  { key: 'coursesPageUrl', label: PLAYER_PANEL.coursesPage, hint: PLAYER_PANEL.coursesPageHint, placeholder: '/courses' },
  { key: 'certificatePageUrl', label: PLAYER_PANEL.certificatePage, hint: PLAYER_PANEL.certificatePageHint, placeholder: '/certificate' },
];

async function read(prop: PlayerProp): Promise<string | undefined> {
  try {
    const value: unknown = await widget.getProp(attr(prop));
    return typeof value === 'string' ? value : undefined;
  } catch (error) {
    console.error('[lms] panel getProp', prop, error);
    return undefined;
  }
}

function save(prop: PlayerProp, value: string): void {
  widget.setProp(attr(prop), value).catch((error: unknown) => console.error('[lms] panel setProp', prop, error));
}

/** One page-link input: saved on blur / Enter when valid (same-site path or empty). */
const PathField: FC<{ label: string; hint: string; placeholder: string; value: string; onCommit: (clean: string) => void }> = ({
  label,
  hint,
  placeholder,
  value,
  onCommit,
}) => {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const trimmed = text.trim();
  const valid = trimmed === '' || pathProp(trimmed) !== '';
  const commit = () => {
    if (!valid) return;
    const clean = trimmed === '' ? '' : pathProp(trimmed);
    setText(clean);
    if (clean !== value) onCommit(clean);
  };
  return (
    <FormField label={label} statusMessage={valid ? hint : PLAYER_PANEL.pathInvalid} status={valid ? undefined : 'error'}>
      <Input
        value={text}
        placeholder={placeholder}
        status={valid ? undefined : 'error'}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onEnterPressed={commit}
      />
    </FormField>
  );
};

const Panel: FC = () => {
  const [values, setValues] = useState<Values>({ ...PLAYER_DEFAULTS });

  useEffect(() => {
    let live = true;
    void (async () => {
      const [design, accentColor, cornerRadius, coursePageUrl, coursesPageUrl, certificatePageUrl] = await Promise.all([
        read('design'),
        read('accentColor'),
        read('cornerRadius'),
        read('coursePageUrl'),
        read('coursesPageUrl'),
        read('certificatePageUrl'),
      ]);
      if (!live) return;
      setValues({
        design: designProp(design, PLAYER_DESIGNS),
        accentColor: colorProp(accentColor, PLAYER_DEFAULTS.accentColor),
        cornerRadius: intProp(cornerRadius, 0, RADIUS_MAX, PLAYER_DEFAULTS.cornerRadius),
        coursePageUrl: pathProp(coursePageUrl),
        coursesPageUrl: pathProp(coursesPageUrl),
        certificatePageUrl: pathProp(certificatePageUrl),
      });
    })();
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
          <SidePanel.Section title={PLAYER_PANEL.design}>
            <SidePanel.Field>
              <DesignPicker choices={PLAYER_DESIGN_CHOICES} value={values.design} onChange={(id) => update('design', id)} />
            </SidePanel.Field>
          </SidePanel.Section>
          <SidePanel.Section title={PLAYER_PANEL.style}>
            <SidePanel.Field>
              <FormField label={PLAYER_PANEL.accent} labelPlacement="left" stretchContent={false}>
                <FillPreview
                  fill={values.accentColor}
                  aria-label={PLAYER_PANEL.accent}
                  onClick={() =>
                    inputs.selectColor(values.accentColor, {
                      onChange: (value) => {
                        const next = colorProp(value, '');
                        if (next) update('accentColor', next);
                      },
                    })
                  }
                />
              </FormField>
            </SidePanel.Field>
            <SidePanel.Field>
              <FormField label={PLAYER_PANEL.radius}>
                <Slider min={0} max={RADIUS_MAX} step={1} value={values.cornerRadius} displayMarks={false} onChange={(value) => update('cornerRadius', Number(value))} />
              </FormField>
            </SidePanel.Field>
          </SidePanel.Section>
          <SidePanel.Section title={PLAYER_PANEL.links}>
            {PATHS.map((p) => (
              <SidePanel.Field key={p.key}>
                <PathField label={p.label} hint={p.hint} placeholder={p.placeholder} value={values[p.key]} onCommit={(clean) => update(p.key, clean)} />
              </SidePanel.Field>
            ))}
          </SidePanel.Section>
        </SidePanel.Content>
      </SidePanel>
    </WixDesignSystemProvider>
  );
};

export default Panel;
