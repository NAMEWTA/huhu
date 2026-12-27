import gherkinGrammar from 'highlight.js/lib/languages/gherkin';
import { common, createLowlight } from 'lowlight';

export function createAppLowlight() {
  const instance = createLowlight(common);
  instance.register('gherkin', gherkinGrammar);
  return instance;
}

let instance: ReturnType<typeof createAppLowlight> | undefined;
export function appGrammars() {
  return instance ??= createAppLowlight();
}
