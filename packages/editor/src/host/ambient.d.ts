declare module "*.po" {
  export const messages: Record<string, unknown>;
}

declare module "*.po?lingui" {
  export const messages: Record<string, unknown>;
}
