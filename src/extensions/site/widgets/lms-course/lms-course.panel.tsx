/**
 * LMS Course settings panel (Editor side panel, SITE-02): the page design (Classic free; Sidebar, Banner Pro), what to show, accent colour, corner radius and
 * the Courses / player page links (SP-2 fallback). Values are saved as strings with
 * `widget.setProp('<kebab-name>', value)`; the widget parses them with `src/site/ui/props.ts`.
 *
 * Docs: https://dev.wix.com/docs/sdk/host-modules/editor/widget/get-prop
 *       https://dev.wix.com/docs/sdk/host-modules/editor/widget/set-prop
 *       https://dev.wix.com/docs/sdk/host-modules/editor/inputs/select-color
 *       skill wix-app references/custom-element-widget/SETTINGS_PANEL.md (colour picker pattern)
 */
import { useEffect, useState, type FC } from 'react';
import { inputs, widget } from '@wix/editor';
import { FillPreview, FormField, Input, SidePanel, Slider, ToggleSwitch, WixDesignSystemProvider } from '@wix/design-system';
import '@wix/design-system/styles.global.css';
import { designProp } from '../../../../site/ui/design.ts';
import { DesignPicker } from '../../../../site/ui/DesignPicker.tsx';
import { boolProp, colorProp, intProp, pathProp } from '../../../../site/ui/props.ts';
import { attr, COURSE_DEFAULTS, COURSE_DESIGN_CHOICES, COURSE_DESIGNS, RADIUS_MAX, type CourseDesign, type CourseProp } from './lms-course.config.ts';
import { COURSE_PANEL } from './lms-course.strings.ts';

interface Values {
  design: CourseDesign;
  showOutline: boolean;
  showInfo: boolean;
  accentColor: string;
  cornerRadius: number;
  coursesPageUrl: string;
  learnPageUrl: string;
}

type ToggleKey = 'showOutline' | 'showInfo';
const TOGGLES: readonly { key: ToggleKey; label: string }[] = [
  { key: 'showOutline', label: COURSE_PANEL.showOutline },
  { key: 'showInfo', label: COURSE_PANEL.showInfo },
];

type PathKey = 'coursesPageUrl' | 'learnPageUrl';
const PATHS: readonly { key: PathKey; label: string; hint: string; placeholder: string }[] = [
  { key: 'coursesPageUrl', label: COURSE_PANEL.coursesPage, hint: COURSE_PANEL.coursesPageHint, placeholder: '/courses' },
  { key: 'learnPageUrl', label: COURSE_PANEL.learnPage, hint: COURSE_PANEL.learnPageHint, placeholder: '/learn' },
];

async function read(prop: CourseProp): Promise<string | undefined> {
  try {
    const value: unknown = await widget.getProp(attr(prop));
    return typeof value === 'string' ? value : undefined;
  } catch (error) {
    console.error('[lms] panel getProp', prop, error);
    return undefined;
  }
}

function save(prop: CourseProp, value: string): void {
  widget.setProp(attr(prop), value).catch((error: unknown) => console.error('[lms] panel setProp', prop, error));
}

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
    <FormField label={label} statusMessage={valid ? hint : COURSE_PANEL.pathInvalid} status={valid ? undefined : 'error'}>
      <Input value={text} placeholder={placeholder} status={valid ? undefined : 'error'} onChange={(e) => setText(e.target.value)} onBlur={commit} onEnterPressed={commit} />
    </FormField>
  );
};

const Panel: FC = () => {
  const [values, setValues] = useState<Values>({ ...COURSE_DEFAULTS });

  useEffect(() => {
    let live = true;
    void (async () => {
      const [design, showOutline, showInfo, accentColor, cornerRadius, coursesPageUrl, learnPageUrl] = await Promise.all([
        read('design'),
        read('showOutline'),
        read('showInfo'),
        read('accentColor'),
        read('cornerRadius'),
        read('coursesPageUrl'),
        read('learnPageUrl'),
      ]);
      if (!live) return;
      setValues({
        design: designProp(design, COURSE_DESIGNS),
        showOutline: boolProp(showOutline, COURSE_DEFAULTS.showOutline),
        showInfo: boolProp(showInfo, COURSE_DEFAULTS.showInfo),
        accentColor: colorProp(accentColor, COURSE_DEFAULTS.accentColor),
        cornerRadius: intProp(cornerRadius, 0, RADIUS_MAX, COURSE_DEFAULTS.cornerRadius),
        coursesPageUrl: pathProp(coursesPageUrl),
        learnPageUrl: pathProp(learnPageUrl),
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
          <SidePanel.Section title={COURSE_PANEL.design}>
            <SidePanel.Field>
              <DesignPicker choices={COURSE_DESIGN_CHOICES} value={values.design} onChange={(id) => update('design', id)} />
            </SidePanel.Field>
          </SidePanel.Section>
          <SidePanel.Section title={COURSE_PANEL.show}>
            {TOGGLES.map(({ key, label }) => (
              <SidePanel.Field key={key}>
                <FormField label={label} labelPlacement="left" stretchContent={false}>
                  <ToggleSwitch checked={values[key]} onChange={(e) => update(key, e.target.checked)} />
                </FormField>
              </SidePanel.Field>
            ))}
          </SidePanel.Section>
          <SidePanel.Section title={COURSE_PANEL.style}>
            <SidePanel.Field>
              <FormField label={COURSE_PANEL.accent} labelPlacement="left" stretchContent={false}>
                <FillPreview
                  fill={values.accentColor}
                  aria-label={COURSE_PANEL.accent}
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
              <FormField label={COURSE_PANEL.radius}>
                <Slider min={0} max={RADIUS_MAX} step={1} value={values.cornerRadius} displayMarks={false} onChange={(value) => update('cornerRadius', Number(value))} />
              </FormField>
            </SidePanel.Field>
          </SidePanel.Section>
          <SidePanel.Section title={COURSE_PANEL.links}>
            {PATHS.map(({ key, label, hint, placeholder }) => (
              <SidePanel.Field key={key}>
                <PathField label={label} hint={hint} placeholder={placeholder} value={values[key]} onCommit={(clean) => update(key, clean)} />
              </SidePanel.Field>
            ))}
          </SidePanel.Section>
        </SidePanel.Content>
      </SidePanel>
    </WixDesignSystemProvider>
  );
};

export default Panel;
