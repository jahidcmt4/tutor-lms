/**
 * Turns a React widget into the custom element class Wix registers (skill wix-app
 * CUSTOM_ELEMENT_WIDGET.md, "React function component alternative"). Wix calls `customElements.define()`
 * with the builder's `tagName`; the widget file only `export default`s the class this returns.
 *
 * Props are declared camelCase (`showPrice`) and arrive from the kebab-case attributes the panel sets
 * (`show-price`). All props are declared as strings and parsed with `props.ts`, so the panel and the
 * widget agree on one format ('true'/'false', '3', '#3b5bdb', '/course').
 * No shadow DOM: the widget inherits the site's fonts and colours; `theme.css` scopes our styles.
 */
import React, { type ComponentType } from 'react';
import * as ReactDOMClient from 'react-dom/client';
import reactToWebComponent from 'react-to-webcomponent';

export type StringProps<K extends string> = Partial<Record<K, string>>;

export function defineWidget<K extends string>(component: ComponentType<StringProps<K>>, propNames: readonly K[]): CustomElementConstructor {
  const props = Object.fromEntries(propNames.map((name) => [name, 'string'])) as Record<K, 'string'>;
  return reactToWebComponent(component, React, ReactDOMClient, { props });
}
