// A minimal OIDC issuer for scripts/smoke-sso.sh only: code flow, PKCE S256, client_secret_basic, RS256 ID tokens.
// The smoke picks the signed-in subject with an extra smoke_sub query parameter on the authorization URL.
import { createHash, generateKeyPairSync, randomBytes, sign, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';

const e = process.env;
const ISSUER = e.ISSUER;
const CLIENT_ID = e.CLIENT_ID;
const CLIENT_SECRET = e.CLIENT_SECRET;
const REDIRECT_URI = e.REDIRECT_URI;
const PORT = Number(new URL(ISSUER).port);

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const KID = randomBytes(8).toString('hex');
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: KID, use: 'sig', alg: 'RS256' };
const codes = new Map();

const b64u = (b) => Buffer.from(b).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);

function idToken(claims) {
	const head = b64u(JSON.stringify({ alg: 'RS256', kid: KID, typ: 'JWT' }));
	const body = b64u(JSON.stringify(claims));
	const sig = sign('sha256', Buffer.from(`${head}.${body}`), privateKey);
	return `${head}.${body}.${b64u(sig)}`;
}

function json(res, status, value) {
	res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
	res.end(JSON.stringify(value));
}

function same(a, b) {
	const x = Buffer.from(String(a));
	const y = Buffer.from(String(b));
	return x.length === y.length && timingSafeEqual(x, y);
}

function authorize(url, res) {
	const q = url.searchParams;
	if (q.get('client_id') !== CLIENT_ID || q.get('redirect_uri') !== REDIRECT_URI) return json(res, 400, { error: 'invalid_request' });
	if (q.get('response_type') !== 'code' || q.get('code_challenge_method') !== 'S256' || !q.get('code_challenge')) {
		return json(res, 400, { error: 'invalid_request' });
	}
	const back = new URL(REDIRECT_URI);
	back.searchParams.set('state', q.get('state') ?? '');
	back.searchParams.set('iss', ISSUER);
	if (q.get('smoke_deny') === '1') {
		back.searchParams.set('error', 'access_denied');
	} else {
		const sub = q.get('smoke_sub');
		if (!sub) return json(res, 400, { error: 'invalid_request' });
		const code = randomBytes(24).toString('base64url');
		codes.set(code, { sub, nonce: q.get('nonce'), challenge: q.get('code_challenge'), authTime: now() });
		back.searchParams.set('code', code);
	}
	res.writeHead(302, { location: back.href });
	res.end();
}

function token(req, body, res) {
	const basic = (req.headers.authorization ?? '').replace(/^Basic /, '');
	const [id, secret] = Buffer.from(basic, 'base64').toString().split(':').map(decodeURIComponent);
	if (id !== CLIENT_ID || !same(secret ?? '', CLIENT_SECRET)) return json(res, 401, { error: 'invalid_client' });
	const p = new URLSearchParams(body);
	const grant = codes.get(p.get('code') ?? '');
	codes.delete(p.get('code') ?? '');
	if (!grant || p.get('grant_type') !== 'authorization_code' || p.get('redirect_uri') !== REDIRECT_URI) {
		return json(res, 400, { error: 'invalid_grant' });
	}
	const verifier = createHash('sha256').update(p.get('code_verifier') ?? '').digest('base64url');
	if (verifier !== grant.challenge) return json(res, 400, { error: 'invalid_grant' });
	const t = now();
	json(res, 200, {
		access_token: randomBytes(24).toString('base64url'),
		token_type: 'Bearer',
		expires_in: 3600,
		id_token: idToken({
			iss: ISSUER, sub: grant.sub, aud: CLIENT_ID, iat: t, exp: t + 300, nonce: grant.nonce,
			auth_time: grant.authTime, preferred_username: `smoke-${grant.sub}`
		})
	});
}

const server = createServer({ key: readFileSync(e.TLS_KEY), cert: readFileSync(e.TLS_CERT) }, (req, res) => {
	const url = new URL(req.url, ISSUER);
	let body = '';
	req.on('data', (c) => (body += c));
	req.on('end', () => {
		if (req.method === 'GET' && url.pathname === '/.well-known/openid-configuration') {
			return json(res, 200, {
				issuer: ISSUER,
				authorization_endpoint: `${ISSUER}/authorize`,
				token_endpoint: `${ISSUER}/token`,
				jwks_uri: `${ISSUER}/jwks.json`,
				response_types_supported: ['code'],
				subject_types_supported: ['public'],
				id_token_signing_alg_values_supported: ['RS256'],
				code_challenge_methods_supported: ['S256'],
				token_endpoint_auth_methods_supported: ['client_secret_basic'],
				authorization_response_iss_parameter_supported: true
			});
		}
		if (req.method === 'GET' && url.pathname === '/jwks.json') return json(res, 200, { keys: [jwk] });
		if (req.method === 'GET' && url.pathname === '/authorize') return authorize(url, res);
		if (req.method === 'POST' && url.pathname === '/token') return token(req, body, res);
		json(res, 404, { error: 'not_found' });
	});
});
server.listen(PORT, '0.0.0.0', () => console.log(JSON.stringify({ msg: 'smoke issuer ready' })));
