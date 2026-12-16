type CreationOptions = CredentialCreationOptions & {
  readonly mediation?: CredentialMediationRequirement;
};

const SECURITY_KEY_TRANSPORTS: ReadonlySet<unknown> = new Set(["usb", "nfc", "ble", "smart-card"]);
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_TIMEOUT_MS = 10 * 60 * 1000;

const wantsSecurityKey = (publicKey: object) =>
  "hints" in publicKey && Array.isArray(publicKey.hints) && publicKey.hints[0] === "security-key";

const securityKeyCanSignIn = (publicKey: PublicKeyCredentialRequestOptions) =>
  wantsSecurityKey(publicKey) ||
  (Array.isArray(publicKey.allowCredentials) &&
    publicKey.allowCredentials.some(
      ({ transports }) =>
        // A site that names no transports may still be asking for a security key.
        !Array.isArray(transports) ||
        transports.length === 0 ||
        transports.some((transport) => SECURITY_KEY_TRANSPORTS.has(transport)),
    ));

const securityKeyCanRegister = (publicKey: PublicKeyCredentialCreationOptions) => {
  const selection = publicKey.authenticatorSelection;
  if (wantsSecurityKey(publicKey) || selection?.authenticatorAttachment === "cross-platform") {
    return true;
  }
  return (
    selection?.authenticatorAttachment !== "platform" &&
    selection?.residentKey !== "required" &&
    selection?.requireResidentKey !== true
  );
};

/**
 * Where this build has no system passkey sheet, Chromium leaves passkey requests pending for ever
 * and ignores the page's timeout, so the page never offers another way to sign in. Refuse what only
 * a passkey can answer, and give a request a security key can answer its deadline back.
 */
export function installPasskeyFallback(onUnavailable: () => void) {
  if (typeof CredentialsContainer === "undefined" || typeof PublicKeyCredential === "undefined") {
    return;
  }
  const notAllowed = () =>
    new DOMException("Passkeys are not available in this browser.", "NotAllowedError");
  const run = async <Options extends CredentialCreationOptions | CredentialRequestOptions>(
    native: (options: Options) => Promise<Credential | null>,
    options: Options,
    securityKeyCanAnswer: boolean,
  ) => {
    options.signal?.throwIfAborted();
    if (!securityKeyCanAnswer) {
      onUnavailable();
      throw notAllowed();
    }
    const timeout = options.publicKey?.timeout;
    const deadline = AbortSignal.timeout(
      typeof timeout === "number" && timeout > 0
        ? Math.min(timeout, MAX_TIMEOUT_MS)
        : DEFAULT_TIMEOUT_MS,
    );
    const signal = options.signal ? AbortSignal.any([options.signal, deadline]) : deadline;
    try {
      return await native({ ...options, signal });
    } catch (error) {
      throw deadline.aborted && !options.signal?.aborted ? notAllowed() : error;
    }
  };

  const container = CredentialsContainer.prototype;
  const nativeCreate = container.create;
  const nativeGet = container.get;
  const define = (target: object, key: string, value: unknown) =>
    Object.defineProperty(target, key, { value, configurable: true, writable: true });

  // Conditional requests wait silently for autofill by design, so they stay native.
  define(
    container,
    "create",
    function create(this: CredentialsContainer, options?: CreationOptions) {
      return options?.publicKey && options.mediation !== "conditional"
        ? run(
            (next) => Reflect.apply(nativeCreate, this, [next]),
            options,
            securityKeyCanRegister(options.publicKey),
          )
        : Reflect.apply(nativeCreate, this, [options]);
    },
  );
  define(
    container,
    "get",
    function get(this: CredentialsContainer, options?: CredentialRequestOptions) {
      return options?.publicKey && options.mediation !== "conditional"
        ? run(
            (next) => Reflect.apply(nativeGet, this, [next]),
            options,
            securityKeyCanSignIn(options.publicKey),
          )
        : Reflect.apply(nativeGet, this, [options]);
    },
  );

  define(PublicKeyCredential, "isConditionalMediationAvailable", async () => false);
  const nativeCapabilities = PublicKeyCredential.getClientCapabilities;
  if (typeof nativeCapabilities === "function") {
    define(PublicKeyCredential, "getClientCapabilities", async () => ({
      ...(await Reflect.apply(nativeCapabilities, PublicKeyCredential, [])),
      conditionalCreate: false,
      conditionalGet: false,
      hybridTransport: false,
      immediateGet: false,
      passkeyPlatformAuthenticator: false,
      userVerifyingPlatformAuthenticator: false,
    }));
  }
}
