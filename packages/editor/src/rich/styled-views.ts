import { withViewStyles } from "@huhu/ui/view-styles";

// Vite records failed stylesheet URLs too. Views using the same sheet need
// one pending request and one retry, but each owns its own renderer code.
export function styledViews(
  shared: Pick<ReturnType<typeof withViewStyles>,"load">,
  failure: string,
  loadExtra?: () => Promise<unknown>,
) {
  const extra = loadExtra && withViewStyles(loadExtra, failure);
  return function view<M>(load: () => Promise<M>) {
    const owner = withViewStyles(load, failure);
    return async () => {
      const [, , component] = await Promise.all([shared.load(), extra?.load(), owner.load()]);
      return component;
    };
  };
}
