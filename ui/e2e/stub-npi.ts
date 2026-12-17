import { createServer, type Server } from 'node:http';

// A stand-in for the NPPES registry (https://npiregistry.cms.hhs.gov/api/) that the provider-search spec starts
// itself: the harness's API reaches it through NPI_REGISTRY_URL (scripts/smoke-contract.sh's SMOKE_ENV), which the
// API accepts only on a loopback host. Its records are fictional, as legacy ui/e2e/stub-api.ts's were: every NPI starts
// with 9, which no issued NPI does, and passes the check digit; CASEY QUILLBY gets mail in WA but practises in OR.

/** The registry's port: NPI_REGISTRY_URL's in scripts/smoke-contract.sh. */
export const NPI_REGISTRY_PORT = 13050;

// npi.Valid: ten digits, the last the Luhn check digit of 80840 and the first nine.
function npiValid(s: string): boolean {
	if (!/^[0-9]{10}$/.test(s)) return false;
	let sum = 0;
	[...`80840${s}`].reverse().forEach((c, i) => {
		const d = Number(c) * (i % 2 === 1 ? 2 : 1);
		sum += d > 9 ? d - 9 : d;
	});
	return sum % 10 === 0;
}
const withCheckDigit = (nine: string) =>
	[...'0123456789'].map((d) => nine + d).find(npiValid) as string;

type Address = {
	address_purpose: 'LOCATION' | 'MAILING';
	address_1: string;
	address_2?: string;
	city: string;
	state: string;
	postal_code: string;
	telephone_number?: string;
};
type RegistryRecord = {
	number: string;
	enumeration_type: 'NPI-1' | 'NPI-2';
	basic: {
		first_name?: string;
		last_name?: string;
		organization_name?: string;
		credential?: string;
		status: 'A';
	};
	addresses: Address[];
	taxonomies: { desc: string; primary: boolean }[];
};

const at = (
	purpose: Address['address_purpose'],
	city: string,
	state: string,
	postal: string,
	line1: string,
	phone?: string
): Address => ({
	address_purpose: purpose,
	address_1: line1,
	city,
	state,
	postal_code: postal,
	...(phone ? { telephone_number: phone } : {})
});
const person = (
	nine: string,
	first: string,
	last: string,
	taxonomy: string,
	location: Address,
	mailing: Address,
	credential?: string
): RegistryRecord => ({
	number: withCheckDigit(nine),
	enumeration_type: 'NPI-1',
	basic: { first_name: first, last_name: last, status: 'A', ...(credential ? { credential } : {}) },
	addresses: [location, mailing],
	taxonomies: [{ desc: taxonomy, primary: true }]
});
const organization = (
	nine: string,
	name: string,
	location: Address,
	mailing: Address
): RegistryRecord => ({
	number: withCheckDigit(nine),
	enumeration_type: 'NPI-2',
	basic: { organization_name: name, status: 'A' },
	addresses: [location, mailing],
	taxonomies: [{ desc: 'Clinic/Center', primary: true }]
});

const LIMIT = 20;
const RECORDS: RegistryRecord[] = [
	person(
		'900000001',
		'AVERY',
		'QUILL',
		'Pediatrics',
		{
			...at('LOCATION', 'SEATTLE', 'WA', '981012756', '12 PINE ST', '206-555-0100'),
			address_2: 'SUITE 4'
		},
		at('MAILING', 'SEATTLE', 'WA', '98101', 'PO BOX 12'),
		'MD'
	),
	person(
		'900000002',
		'BLAIR',
		'QUILLAN',
		'Family Medicine',
		at('LOCATION', 'TACOMA', 'WA', '98402', '300 CEDAR AVE'),
		at('MAILING', 'TACOMA', 'WA', '98402', '300 CEDAR AVE')
	),
	person(
		'900000003',
		'CASEY',
		'QUILLBY',
		'Pediatrics',
		at('LOCATION', 'PORTLAND', 'OR', '97201', '77 RIVER RD', '503-555-0177'),
		at('MAILING', 'SEATTLE', 'WA', '98101', '9 HARBOR WAY'),
		'MD'
	),
	organization(
		'900000004',
		'QUILLFEATHER PEDIATRICS',
		at('LOCATION', 'SEATTLE', 'WA', '98101', '40 ELM AVE'),
		at('MAILING', 'SEATTLE', 'WA', '98101', '40 ELM AVE')
	),
	organization(
		'900000005',
		'QUILL & SONS CLINIC 2',
		at('LOCATION', 'SALEM', 'OR', '97301', '5 OAK ST', '503-555-0105'),
		at('MAILING', 'SALEM', 'OR', '97301', '5 OAK ST')
	),
	// A full registry page, so the search says there may be more.
	...Array.from({ length: LIMIT }, (_, i) =>
		person(
			`91000${String(i).padStart(4, '0')}`,
			`ROBIN${'ABCDEFGHIJKLMNOPQRST'[i]}`,
			'LARK',
			'Pediatrics',
			at('LOCATION', 'SPOKANE', 'WA', '99201', `${i + 1} BIRD LN`),
			at('MAILING', 'SPOKANE', 'WA', '99201', `${i + 1} BIRD LN`)
		)
	)
];

// The registry's trailing-wildcard match on the name, and its state on any of a record's addresses: the API keeps
// only the records practising there (npi.go location).
function search(params: URLSearchParams) {
	const term = (k: string) => (params.get(k) ?? '').replace(/\*$/, '').toUpperCase();
	const starts = (value: string | undefined, t: string) =>
		(value ?? '').toUpperCase().startsWith(t);
	const state = (params.get('state') ?? '').toUpperCase();
	return RECORDS.filter(
		(r) =>
			r.enumeration_type === params.get('enumeration_type') &&
			(r.enumeration_type === 'NPI-1'
				? starts(r.basic.last_name, term('last_name')) &&
					starts(r.basic.first_name, term('first_name'))
				: starts(r.basic.organization_name, term('organization_name'))) &&
			r.addresses.some((a) => a.state === state)
	).slice(0, Number(params.get('limit') ?? LIMIT));
}

/** What the registry answers: its records, or a failure (legacy scenario npi_unavailable). */
export type Scenario = 'on' | 'unavailable';

export type Registry = { scenario: Scenario; close: () => Promise<void> };

export async function startRegistry(port = NPI_REGISTRY_PORT): Promise<Registry> {
	const registry = { scenario: 'on' as Scenario };
	const server: Server = createServer((req, res) => {
		const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
		if (req.method !== 'GET' || url.pathname !== '/api/') {
			res.writeHead(404).end();
			return;
		}
		if (registry.scenario === 'unavailable') {
			res.writeHead(503, { 'content-type': 'text/plain' }).end('unavailable');
			return;
		}
		const results = search(url.searchParams);
		res
			.writeHead(200, { 'content-type': 'application/json' })
			.end(JSON.stringify({ result_count: results.length, results }));
	});
	await new Promise<void>((resolve, reject) => {
		server.once('error', reject);
		server.listen(port, '127.0.0.1', () => resolve());
	});
	return Object.assign(registry, {
		close: () => new Promise<void>((resolve) => server.close(() => resolve()))
	});
}
