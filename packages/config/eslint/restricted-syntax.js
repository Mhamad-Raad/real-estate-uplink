// ESLint replaces a rule's options instead of merging them, so every config that sets
// no-restricted-syntax must repeat NO_DOUBLE_CAST.
export const NO_DOUBLE_CAST = {
  selector: 'TSAsExpression > TSAsExpression > TSUnknownKeyword',
  message: 'Do not cast through unknown. Parse or narrow the value instead.',
};

export const NO_DYNAMIC_IMPORT = {
  selector: 'ImportExpression',
  message: 'Use a static import here, so the layer rules can check it.',
};
