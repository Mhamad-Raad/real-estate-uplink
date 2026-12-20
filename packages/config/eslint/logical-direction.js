import { defineConfig } from 'eslint/config';

/**
 * The parts of a syntax node this rule reads. ESLint's own types do not cover JSX.
 * @typedef {{ type: string, name?: unknown, value?: unknown, property?: Node, callee?: Node, parent?: Node }} Node
 */

const VALUE = String.raw`-(?:\d|\[|\(|px|auto|full)`;
const PHYSICAL_CLASS = new RegExp(
  [
    `^(?:scroll-)?[mp][lr]${VALUE}`,
    `^(?:left|right)${VALUE}`,
    '^(?:border|rounded)-(?:l|r|tl|tr|bl|br)(?:-|$)',
    '^(?:text|float|clear)-(?:left|right)$',
  ].join('|'),
);
const PHYSICAL_KEY =
  /^(?:(?:margin|padding)(?:Left|Right)|border(?:Left|Right)\w*|border(?:Top|Bottom)(?:Left|Right)Radius)$/;
const STYLE_CALLS = new Set(['create', 'createStyles', 'useAnimatedStyle']);

/** Removes variants ("md:hover:"), the important mark and the minus sign. */
const bareClass = (/** @type {string} */ token) =>
  token.replace(/^(?:[^\s[\]:]+(?:\[[^\]]*\])?:|\[[^\]]*\]:)*/, '').replace(/^!?-?/, '');

/** True when the object is a style: a style prop, StyleSheet.create, createStyles or useAnimatedStyle. */
const isInsideStyle = (/** @type {Node} */ node) => {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.type === 'JSXAttribute') {
      return /style$/i.test(String(/** @type {Node} */ (parent.name).name));
    }
    if (parent.type === 'CallExpression') {
      const callee = parent.callee?.property ?? parent.callee;
      if (STYLE_CALLS.has(String(callee?.name))) return true;
    }
  }
  return false;
};

/** @type {import('eslint').Rule.RuleModule} */
const rule = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      physical: '"{{name}}" does not flip in right-to-left. Use the start/end version.',
    },
  },
  create(context) {
    const checkClasses = (
      /** @type {import('eslint').Rule.Node} */ node,
      /** @type {unknown} */ text,
    ) => {
      if (typeof text !== 'string') return;
      for (const name of text.split(/\s+/)) {
        if (PHYSICAL_CLASS.test(bareClass(name))) {
          context.report({ node, messageId: 'physical', data: { name } });
        }
      }
    };
    return {
      Literal: (node) => checkClasses(node, node.value),
      TemplateElement: (node) => checkClasses(node, node.value.cooked),
      Property(node) {
        const key = /** @type {Node} */ (node.key);
        const name = String(key.name ?? key.value);
        const isPosition = name === 'left' || name === 'right';
        if (PHYSICAL_KEY.test(name) || (isPosition && isInsideStyle(/** @type {Node} */ (node)))) {
          context.report({ node: node.key, messageId: 'physical', data: { name } });
        }
      },
    };
  },
};

/** Rejects left/right styling in class names and style objects, so every screen works in RTL. */
export const logicalDirection = defineConfig({
  files: ['**/*.{ts,tsx}'],
  plugins: { uplink: { rules: { 'logical-direction': rule } } },
  rules: { 'uplink/logical-direction': 'error' },
});
