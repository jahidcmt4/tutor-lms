/**
 * LMS Catalog settings panel (Editor side panel, SITE-01): design (Classic free; List and Spotlight Pro), columns, what each card shows, accent colour,
 * corner radius and the Course page link (SP-2 fallback). Values are saved as strings with
 * `widget.setProp('<kebab-name>', value)`; the widget parses them with `src/site/ui/props.ts`.
 *
 * Docs: https://dev.wix.com/docs/sdk/host-modules/editor/widget/get-prop
 *       https://dev.wix.com/docs/sdk/host-modules/editor/widget/set-prop
 *       https://dev.wix.com/docs/sdk/host-modules/editor/inputs/select-color
 *       skill wix-app references/custom-element-widget/SETTINGS_PANEL.md (colour picker pattern)
 */
import { useEffect, useState, type FC } from 'react';
import { inputs, widget } from '@wix/editor';
import { FillPreview, FormField, Input, SegmentedToggle, SidePanel, Slider, ToggleSwitch, WixDesignSystemProvider } from '@wix/design-system';
import '@wix/design-system/styles.global.css';
import { CATALOG_PANEL } from '../../../../site/strings.ts';
import { designProp } from '../../../../site/ui/design.ts';
import { DesignPicker } from '../../../../site/ui/DesignPicker.tsx';
import { boolProp, colorProp, intProp, pathProp } from '../../../../site/ui/props.ts';
import {
  attr,
  CATALOG_DEFAULTS,
  CATALOG_DESIGN_CHOICES,
  CATALOG_DESIGNS,
  COLUMNS_MAX,
  COLUMNS_MIN,
  RADIUS_MAX,
  type CatalogDesign,
  type CatalogProp,
} from './lms-catalog.config.ts';
import { CATALOG_PANEL_EXTRA } from './lms-catalog.design-strings.ts';

interface Values {
  design: CatalogDesign;
  columns: number;
  showPrice: boolean;
  showLevel: boolean;
  showDuration: boolean;
  showSummary: boolean;
  accentColor: string;
  cornerRadius: number;
  coursePageUrl: string;
}

type ToggleKey = 'showPrice' | 'showLevel' | 'showDuration' | 'showSummary';
const TOGGLES: readonly { key: ToggleKey; label: string }[] = [
  { key: 'showPrice', label: CATALOG_PANEL.showPrice },
  { key: 'showLevel', label: CATALOG_PANEL.showLevel },
  { key: 'showDuration', label: CATALOG_PANEL.showDuration },
  { key: 'showSummary', label: CATALOG_PANEL.showSummary },
];
const COLUMN_CHOICES = ['1', '2', '3', '4'] as const;

async function read(prop: CatalogProp): Promise<string | undefined> {
  try {
    const value: unknown = await widget.getProp(attr(prop));
    return typeof value === 'string' ? value : undefined;
  } catch (error) {
    console.error('[lms] panel getProp', prop, error);
    return undefined;
  }
}

function save(prop: CatalogProp, value: string): void {
  widget.setProp(attr(prop), value).catch((error: unknown) => console.error('[lms] panel setProp', prop, error));
}

const Panel: FC = () => {
  const [values, setValues] = useState<Values>({ ...CATALOG_DEFAULTS });
  const [pathText, setPathText] = useState('');

  useEffect(() => {
    let live = true;
    void (async () => {
      const [design, columns, showPrice, showLevel, showDuration, showSummary, accentColor, cornerRadius, coursePageUrl] = await Promise.all([
        read('design'),
        read('columns'),
        read('showPrice'),
        read('showLevel'),
        read('showDuration'),
        read('showSummary'),
        read('accentColor'),
        read('cornerRadius'),
        read('coursePageUrl'),
      ]);
      if (!live) return;
      const page = pathProp(coursePageUrl);
      setValues({
        design: designProp(design, CATALOG_DESIGNS),
        columns: intProp(columns, COLUMNS_MIN, COLUMNS_MAX, CATALOG_DEFAULTS.columns),
        showPrice: boolProp(showPrice, CATALOG_DEFAULTS.showPrice),
        showLevel: boolProp(showLevel, CATALOG_DEFAULTS.showLevel),
        showDuration: boolProp(showDuration, CATALOG_DEFAULTS.showDuration),
        showSummary: boolProp(showSummary, CATALOG_DEFAULTS.showSummary),
        accentColor: colorProp(accentColor, CATALOG_DEFAULTS.accentColor),
        cornerRadius: intProp(cornerRadius, 0, RADIUS_MAX, CATALOG_DEFAULTS.cornerRadius),
        coursePageUrl: page,
      });
      setPathText(page);
    })();
    return () => {
      live = false;
    };
  }, []);

  const update = <K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((old) => ({ ...old, [key]: value }));
    save(key, String(value));
  };

  const trimmedPath = pathText.trim();
  const pathValid = trimmedPath === '' || pathProp(trimmedPath) !== '';
  const commitPath = () => {
    if (!pathValid) return;
    const clean = trimmedPath === '' ? '' : pathProp(trimmedPath);
    setPathText(clean);
    if (clean !== values.coursePageUrl) update('coursePageUrl', clean);
  };

  return (
    <WixDesignSystemProvider>
      <SidePanel width="300" height="100vh">
        <SidePanel.Content noPadding stretchVertically>
          <SidePanel.Field>
            <DesignPicker choices={CATALOG_DESIGN_CHOICES} value={values.design} onChange={(id) => update('design', id)} />
          </SidePanel.Field>
          <SidePanel.Section title={CATALOG_PANEL.layout}>
            <SidePanel.Field>
              <FormField label={CATALOG_PANEL.columns} infoContent={CATALOG_PANEL.columnsHint}>
                <SegmentedToggle
                  selected={String(values.columns)}
                  onClick={(_event, value) => update('columns', intProp(value, COLUMNS_MIN, COLUMNS_MAX, CATALOG_DEFAULTS.columns))}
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
          <SidePanel.Section title={CATALOG_PANEL.show}>
            {TOGGLES.map(({ key, label }) => (
              <SidePanel.Field key={key}>
                <FormField label={label} labelPlacement="left" stretchContent={false}>
                  <ToggleSwitch checked={values[key]} onChange={(e) => update(key, e.target.checked)} />
                </FormField>
              </SidePanel.Field>
            ))}
          </SidePanel.Section>
          <SidePanel.Section title={CATALOG_PANEL_EXTRA.colors}>
            <SidePanel.Field>
              <FormField label={CATALOG_PANEL.accent} labelPlacement="left" stretchContent={false}>
                <FillPreview
                  fill={values.accentColor}
                  aria-label={CATALOG_PANEL.accent}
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
              <FormField label={CATALOG_PANEL.radius}>
                <Slider min={0} max={RADIUS_MAX} step={1} value={values.cornerRadius} displayMarks={false} onChange={(value) => update('cornerRadius', Number(value))} />
              </FormField>
            </SidePanel.Field>
          </SidePanel.Section>
          <SidePanel.Section title={CATALOG_PANEL.links}>
            <SidePanel.Field>
              <FormField
                label={CATALOG_PANEL.coursePage}
                statusMessage={pathValid ? CATALOG_PANEL.coursePageHint : CATALOG_PANEL.coursePageInvalid}
                status={pathValid ? undefined : 'error'}
              >
                <Input
                  value={pathText}
                  placeholder="/course"
                  status={pathValid ? undefined : 'error'}
                  onChange={(e) => setPathText(e.target.value)}
                  onBlur={commitPath}
                  onEnterPressed={commitPath}
                />
              </FormField>
            </SidePanel.Field>
          </SidePanel.Section>
        </SidePanel.Content>
      </SidePanel>
    </WixDesignSystemProvider>
  );
};

export default Panel;
