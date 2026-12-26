const MAX_FAILURE_MESSAGE_LENGTH = 500;

export function errorMessage(error: unknown): string {
  const raw = renderErrorMessage(error);
  return raw.length > MAX_FAILURE_MESSAGE_LENGTH
    ? `${raw.slice(0, MAX_FAILURE_MESSAGE_LENGTH)}… (truncated)`
    : raw;
}

function renderErrorMessage(error: unknown, depth = 0): string {
  if (error instanceof Error) {
    return error.cause === undefined || depth >= 3
      ? error.message
      : `${error.message} (cause: ${renderErrorMessage(error.cause, depth + 1)})`;
  }
  if (typeof error === 'object' && error !== null) {
    try {
      const json = JSON.stringify(error);
      if (json !== undefined) return json;
    } catch {}
  }
  return String(error);
}
