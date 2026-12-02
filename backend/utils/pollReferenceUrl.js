const MAX_REFERENCE_URL_LENGTH = 2048;
const VALID_DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const VALID_TOP_LEVEL_DOMAIN = /^(?:[a-z]{2,}|xn--[a-z0-9-]{2,})$/;

/**
 * Validates and canonicalizes an optional public HTTP(S) reference URL.
 * @param {unknown} value - User-supplied reference link.
 * @returns {{url?: string, error?: string}} The canonical URL or validation error.
 */
const normalizePollReferenceUrl = (value) => {
  if (typeof value !== 'string') {
    return { error: 'Enter a valid external http or https URL.' };
  }

  const trimmed = value.trim();
  if (!trimmed) return { url: '' };
  if (trimmed.length > MAX_REFERENCE_URL_LENGTH || /\s/.test(trimmed)) {
    return { error: 'Enter a valid external http or https URL.' };
  }

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    return { error: 'Enter a valid external http or https URL.' };
  }

  const labels = url.hostname.toLowerCase().split('.');
  const topLevelDomain = labels.at(-1) ?? '';
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    labels.length < 2 ||
    labels.some((label) => !VALID_DOMAIN_LABEL.test(label)) ||
    !VALID_TOP_LEVEL_DOMAIN.test(topLevelDomain)
  ) {
    return { error: 'Enter a valid external http or https URL.' };
  }

  return { url: url.toString() };
};

module.exports = { normalizePollReferenceUrl };
