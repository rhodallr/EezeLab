/**
 * Permissions granted to uploaded prototypes. Used both for the <iframe sandbox>
 * attribute and the CSP `sandbox` response header.
 *
 * `allow-same-origin` is deliberately NOT included: prototypes run in an opaque
 * origin so untrusted HTML can never read EezeLab cookies, storage or APIs.
 */
export const SANDBOX_DIRECTIVES =
  'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-pointer-lock allow-downloads';
