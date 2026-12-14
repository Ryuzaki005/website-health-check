// STEP 1 — Clean the address the visitor typed, or refuse it.
//
//   "example.com"            -> "https://example.com/"
//   "  HTTP://Example.com  " -> "http://example.com/"
//   "ftp://example.com"      -> InvalidUrlError (only http and https)
//   "not a url"              -> InvalidUrlError

// BLOCK A — Our own error type, so the API route can tell
// "the visitor typed a bad address" apart from a real bug.
export class InvalidUrlError extends Error {}

// BLOCK B — Does the text already start with a protocol ("https:", "ftp:", "javascript:")?
const HAS_PROTOCOL = /^[a-z][a-z0-9+.-]*:/i;

export function normalizeUrl(input: string): string {
  // BLOCK C — Clean the text and refuse an empty field.
  const text = input.trim();
  if (text === "") {
    throw new InvalidUrlError("Please type a website address.");
  }

  // BLOCK D — No protocol? Assume https, like a browser does.
  const withProtocol = HAS_PROTOCOL.test(text) ? text : `https://${text}`;

  // BLOCK E — Let the built-in URL parser decide if it is a real address.
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    throw new InvalidUrlError("This is not a valid website address.");
  }

  // BLOCK F — Security rules: only web pages, and no hidden login in the address.
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new InvalidUrlError("Only http:// and https:// addresses can be checked.");
  }
  if (url.username !== "" || url.password !== "") {
    throw new InvalidUrlError("Addresses with a username or password are not allowed.");
  }

  // BLOCK G — Return the clean, normalized address (lowercase host, trailing slash).
  return url.toString();
}
