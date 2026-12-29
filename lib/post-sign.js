// What the poster's wallet signs when a job is sent (post.js). Pure: the page and the tests share it.
//
// bchatx.com can't see who is signed in here, so the wallet signs the post itself: the ordinary sign-in text for this site
// (the only text bWalletX signs for a site under this protocol), with a nonce that is the hash of the exact post, the time
// and the wallet's key. Good for this one post, from this site, for ten minutes. The registry builds the same text.
export const SIGN_PROTOCOL = [2, 'bwallet sign in'];
export const PROOF_MS = 10 * 60_000;
const utf8 = (s) => new TextEncoder().encode(s);

export async function postSignIn({ origin, identityKey, at, post }) {
  const hash = await crypto.subtle.digest('SHA-256', utf8(`bJobsX post v1\n${identityKey}\n${at}\n${post}`));
  const nonce = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const message = [
    `Sign in to ${new URL(origin).host} with bWallet`,
    '',
    'This proves you hold this wallet. It does not spend anything.',
    '',
    `Origin: ${origin}`,
    `Nonce: ${nonce}`,
    `Expires: ${new Date(Date.parse(at) + PROOF_MS).toISOString()}`,
  ].join('\n');
  return { nonce, message };
}

/** The key of the account that's open in the wallet now. */
export const openAccount = async (wallet) => String((await wallet.getPublicKey({ identityKey: true })).publicKey).toLowerCase();

/** The signed request for one post. `wallet` is the BRC-100 wallet the person is signed in with. */
export async function signPost({ wallet, origin, post, now = Date.now() }) {
  const identityKey = await openAccount(wallet);
  const at = new Date(now).toISOString();
  const { nonce, message } = await postSignIn({ origin, identityKey, at, post });
  const { signature } = await wallet.createSignature({ data: [...utf8(message)], protocolID: SIGN_PROTOCOL, keyID: nonce, counterparty: 'anyone' });
  return { post, identity_key: identityKey, at, signature: [...signature] };
}
