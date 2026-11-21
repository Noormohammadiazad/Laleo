import type { ApiHandleRules, ApiUsername } from '../../api/types';

// The backend's rules for plain handles (`global.capabilities.handles`), kept in step with the global state by
// `src/global/init.ts`. Until the backend declares them, handles are checked against a permissive fallback.
const FALLBACK_RULES: ApiHandleRules = { pattern: '[a-z][\\w.-]*', minLength: 1, maxLength: 64 };
// `name@domain.tld` or `domain.tld`, as domain handles are written; `_@domain` stands for the domain itself
const DOMAIN_HANDLE_REGEX = /^(?:[\w.+-]+@)?(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z]{2,}$/i;
const DOMAIN_ROOT_PREFIX = '_@';

let rules = FALLBACK_RULES;
let ruleRegex = buildRuleRegex(FALLBACK_RULES);

export function setHandleRules(value?: ApiHandleRules) {
  if (value === rules || (!value && rules === FALLBACK_RULES)) return;

  rules = value ?? FALLBACK_RULES;
  ruleRegex = buildRuleRegex(rules);
}

export function getHandleRules() {
  return rules;
}

export function getMinEditableUsernameLength() {
  return rules.minEditableLength ?? rules.minLength;
}

// Whether `username` can be a plain handle; `isUpdating` applies the shortest length the user may pick
export function isUsernameValid(username: string, isUpdating?: boolean) {
  const minLength = isUpdating ? getMinEditableUsernameLength() : rules.minLength;
  return username.length >= minLength && username.length <= rules.maxLength && ruleRegex.test(username);
}

export function isUsernamePatternValid(username: string) {
  return ruleRegex.test(username);
}

// Whether a link or a mention can name a peer by `value`, with a plain handle or a domain one
export function isHandleValid(value: string) {
  return isUsernameValid(value) || Boolean(rules.hasDomainHandles && DOMAIN_HANDLE_REGEX.test(value));
}

// A plain handle reads `@name`; a domain handle reads as written, the domain alone for `_@domain`
export function formatHandle({ username, kind }: Pick<ApiUsername, 'username' | 'kind'>) {
  if (kind !== 'domain') return `@${username}`;

  return username.startsWith(DOMAIN_ROOT_PREFIX) ? username.slice(DOMAIN_ROOT_PREFIX.length) : username;
}

function buildRuleRegex({ pattern }: ApiHandleRules) {
  return new RegExp(`^(?:${pattern})$`, 'i');
}
