import { ESLint, type Linter } from 'eslint';
import { fileURLToPath } from 'node:url';

/** Lints code as if it were saved at `file` inside a fixture app; returns the rule ids reported. */
export const createLinter = (fixture: string, config: Linter.Config[]) => {
  const cwd = fileURLToPath(new URL(`./fixtures/${fixture}`, import.meta.url));
  const eslint = new ESLint({ cwd, overrideConfigFile: true, baseConfig: config });
  return async (file: string, code: string) => {
    const results = await eslint.lintText(code, { filePath: `${cwd}/${file}` });
    return results.flatMap(({ messages }) => messages.map((m) => m.ruleId ?? m.message));
  };
};
