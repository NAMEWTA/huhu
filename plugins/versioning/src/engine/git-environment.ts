export function scrubEnvironment(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.keys(process.env)
      .filter((key) =>
        /^(?:GIT_TRACE|GIT_CURL_VERBOSE$|GIT_ASKPASS$|GIT_CONFIG_(?:COUNT$|KEY_|VALUE_|PARAMETERS$)|GIT_SSL_NO_VERIFY$|NODE_OPTIONS$|(?:HTTPS?|ALL|NO)_PROXY$|HUHU_GIT_)/i.test(
          key,
        ),
      )
      .map((key) => [key, undefined]),
  );
}
