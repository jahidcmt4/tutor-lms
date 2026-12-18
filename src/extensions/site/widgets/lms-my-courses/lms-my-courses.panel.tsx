/**
 * LMS My Courses settings panel (Editor side panel, SITE-04): design (Classic / List / Dashboard), columns, accent colour, corner radius and
 * the Courses / Course / Learn page links (SP-2 fallback). Values are saved as strings with
 * `widget.setProp('<kebab-name>', value)`; the widget parses them with `src/site/ui/props.ts`.
 *
 * Docs: https://dev.wix.com/docs/sdk/host-modules/editor/widget/get-prop
 *       https://dev.wix.com/docs/sdk/host-modules/editor/widget/set-prop
 *       https://dev.wix.com/docs/sdk/host-modules/editor/inputs/select-color
 *       skill wix-app references/custom-element-widget/SETTINGS_PANEL.md (colour picker pattern)
 */
import { useEffect, useState, type FC } from 'react';
import { inputs, widget } from '@wix/editor';
import { FillPreview, FormField, Input, SegmentedToggle, SidePanel, Slider, WixDesignSystemProvider } from '@wix/design-system';
import '@wix/design-system/styles.global.css';
import { PAGE_SLUGS } from '../../../../lib/page-urls.ts';
import { designProp } from '../../../../site/ui/design.ts';
import { DesignPicker } from '../../../../site/ui/DesignPicker.tsx';
import { colorProp, intProp, pathProp } from '../../../../site/ui/props.ts';
import {
  attr,
  COLUMNS_MAX,
  COLUMNS_MIN,
  MY_COURSES_DEFAULTS,
  MY_COURSES_DESIGN_CHOICES,
  MY_COURSES_DESIGNS,
  RADIUS_MAX,
  type MyCoursesDesign,
  type MyCoursesProp,
} from './lms-my-courses.config.ts';
import { MY_COURSES_PANEL } from './lms-my-courses.strings.ts';

interface Values {
  design: MyCoursesDesign;
  columns: number;
  accentColor: string;
  cornerRadius: number;
  coursesPageUrl: string;
  coursePageUrl: string;
  learnPageUrl: string;
}

type PathKey = 'coursesPageUrl' | 'coursePageUrl' | 'learnPageUrl';
const PATHS: readonly { key: PathKey; label: string; slug: string }[] = [
  { key: 'coursesPageUrl', label: MY_COURSES_PANEL.coursesPage, slug: PAGE_SLUGS.courses },
  { key: 'coursePageUrl', label: MY_COURSES_PANEL.coursePage, slug: PAGE_SLUGS.course },
  { key: 'learnPageUrl', label: MY_COURSES_PANEL.learnPage, slug: PAGE_SLUGS.learn },
];
const COLUMN_CHOICES = ['1', '2', '3', '4'] as const;

async function read(prop: MyCoursesProp): Promise<string | undefined> {
  try {
    const value: unknown = await widget.getProp(attr(prop));
    return typeof value === 'string' ? value : undefined;
  } catch (error) {
    console.error('[lms] panel getProp', prop, error);
    return undefined;
  }
}

function save(prop: MyCoursesProp, value: string): void {
  widget.setProp(attr(prop), value).catch((error: unknown) => console.error('[lms] panel setProp', prop, error));
}

/** One page-link field: typed text is saved on blur / Enter when it is a valid same-site path. */
const PathField: FC<{ label: string; slug: string; value: string; onCommit: (clean: string) => void }> = ({ label, slug, value, onCommit }) => {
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
    <FormField label={label} statusMessage={valid ? MY_COURSES_PANEL.pathHint(slug) : MY_COURSES_PANEL.pathInvalid} status={valid ? undefined : 'error'}>
      <Input value={text} placeholder={`/${slug}`} status={valid ? undefined : 'error'} onChange={(e) => setText(e.target.value)} onBlur={commit} onEnterPressed={commit} />
    </FormField>
  );
};

const Panel: FC = () => {
  const [values, setValues] = useState<Values>({ ...MY_COURSES_DEFAULTS });

  useEffect(() => {
    let live = true;
    void (async () => {
      const [design, columns, accentColor, cornerRadius, coursesPageUrl, coursePageUrl, learnPageUrl] = await Promise.all([
        read('design'),
        read('columns'),
        read('accentColor'),
        read('cornerRadius'),
        read('coursesPageUrl'),
        read('coursePageUrl'),
        read('learnPageUrl'),
      ]);
      if (!live) return;
      setValues({
        design: designProp(design, MY_COURSES_DESIGNS),
        columns: intProp(columns, COLUMNS_MIN, COLUMNS_MAX, MY_COURSES_DEFAULTS.columns),
        accentColor: colorProp(accentColor, MY_COURSES_DEFAULTS.accentColor),
        cornerRadius: intProp(cornerRadius, 0, RADIUS_MAX, MY_COURSES_DEFAULTS.cornerRadius),
        coursesPageUrl: pathProp(coursesPageUrl),
        coursePageUrl: pathProp(coursePageUrl),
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
          <SidePanel.Section title={MY_COURSES_PANEL.designs}>
            <SidePanel.Field>
              <DesignPicker choices={MY_COURSES_DESIGN_CHOICES} value={values.design} onChange={(id) => update('design', id)} />
            </SidePanel.Field>
          </SidePanel.Section>
          <SidePanel.Section title={MY_COURSES_PANEL.layout}>
            <SidePanel.Field>
              <FormField label={MY_COURSES_PANEL.columns} infoContent={MY_COURSES_PANEL.columnsHint}>
                <SegmentedToggle
                  selected={String(values.columns)}
                  onClick={(_event, value) => update('columns', intProp(value, COLUMNS_MIN, COLUMNS_MAX, MY_COURSES_DEFAULTS.columns))}
                >
                  {COLUMN_CHOICES.map((c) => (
                    <SegmentedToggle.Button key={c} value={c}>
                      {c}
                    </SegmentedToggle.Button>
                  ))}
                </SegmentedToggle>
              </FormField>
            </SidePanel.Field>
          </SidePanel.Section>
          <SidePanel.Section title={MY_COURSES_PANEL.design}>
            <SidePanel.Field>
              <FormField label={MY_COURSES_PANEL.accent} labelPlacement="left" stretchContent={false}>
                <FillPreview
                  fill={values.accentColor}
                  aria-label={MY_COURSES_PANEL.accent}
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
              <FormField label={MY_COURSES_PANEL.radius}>
                <Slider min={0} max={RADIUS_MAX} step={1} value={values.cornerRadius} displayMarks={false} onChange={(value) => update('cornerRadius', Number(value))} />
              </FormField>
            </SidePanel.Field>
          </SidePanel.Section>
          <SidePanel.Section title={MY_COURSES_PANEL.links}>
            {PATHS.map(({ key, label, slug }) => (
              <SidePanel.Field key={key}>
                <PathField label={label} slug={slug} value={values[key]} onCommit={(clean) => update(key, clean)} />
              </SidePanel.Field>
            ))}
          </SidePanel.Section>
        </SidePanel.Content>
      </SidePanel>
    </WixDesignSystemProvider>
  );
};

export default Panel;
