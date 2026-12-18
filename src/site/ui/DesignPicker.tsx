/**
 * Editor panel control: pick one of a widget's 3 designs. The first is Free; the other two show a PRO
 * badge. The panel cannot be sure of the plan, so it always shows the badge and a hint; the widget
 * itself decides (`useDesign`) and shows a note in the Editor when the site is on Free.
 * WDS: RadioGroup + Badge (https://www.wix.com/design-system/?path=/story/components-form--radiogroup).
 */
import type { FC } from 'react';
import { Badge, Box, FormField, RadioGroup, Text } from '@wix/design-system';

export interface DesignChoice<T extends string> {
  id: T;
  label: string;
  /** One short line under the label. */
  hint: string;
}

export const DESIGN_PANEL = {
  label: 'Design',
  pro: 'PRO',
  proHint: 'Pro designs show on sites with the Pro plan. On Free, visitors see Classic.',
} as const;

interface Props<T extends string> {
  choices: readonly DesignChoice<T>[];
  value: T;
  onChange: (id: T) => void;
}

export function DesignPicker<T extends string>({ choices, value, onChange }: Props<T>): ReturnType<FC> {
  const free = choices[0]?.id;
  return (
    <FormField label={DESIGN_PANEL.label} infoContent={DESIGN_PANEL.proHint}>
      <RadioGroup value={value} onChange={(id) => onChange(id as T)} spacing="12px">
        {choices.map((c) => (
          <RadioGroup.Radio key={c.id} value={c.id}>
            <Box direction="vertical" gap="2px">
              <Box gap="6px" verticalAlign="middle">
                <Text size="small" weight="normal">{c.label}</Text>
                {c.id !== free && (
                  <Badge size="tiny" skin="premium">{DESIGN_PANEL.pro}</Badge>
                )}
              </Box>
              <Text size="tiny" secondary>{c.hint}</Text>
            </Box>
          </RadioGroup.Radio>
        ))}
      </RadioGroup>
    </FormField>
  );
}
