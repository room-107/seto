import type { Messages } from './ko.ts';

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

export const en: Messages = {
	site: {
		title: 'SETO: Vulnerabilities by version',
		description:
			'The vulnerabilities (CVEs), severity and safe version for each version of a popular tech stack.',
		language: 'Display language',
		ogImageAlt: 'SETO logo: a box with a green top'
	},
	common: {
		close: 'Close',
		open: 'Open',
		all: 'All',
		reset: 'Clear search and filters',
		noKnown: 'No known vulnerabilities',
		scrollable: (label) => `${label}, scrolls horizontally`,
		count: (count) => String(count),
		share: 'Share',
		copied: 'Link copied.',
		epssBelow: '< 0.1%'
	},
	severity: {
		critical: 'Critical',
		high: 'High',
		moderate: 'Moderate',
		low: 'Low',
		unknown: 'Unrated',
		none: 'None'
	},
	roles: {
		frontend: 'Frontend',
		backend: 'Backend',
		common: 'General',
		server: 'Databases & servers'
	},
	home: {
		heading: 'Vulnerabilities by version',
		lead: 'Vulnerabilities for each version of a popular tech stack.',
		search: 'Package name or CVE ID',
		role: 'Role',
		allRoles: 'All roles',
		language: 'Language',
		allLanguages: 'All languages',
		packages: 'Packages',
		tableLabel: 'Package list',
		columns: {
			package: 'Package',
			latest: 'Latest stable',
			released: 'Released',
			status: 'Latest version status',
			recentDate: 'Latest vulnerability published',
			recent: 'Latest vulnerability',
			total: 'Vulnerabilities'
		},
		latestAffected: 'Has vulnerabilities',
		empty: 'No packages or vulnerabilities match.',
		moreIds: (count) => `and ${count} more`
	},
	package: {
		title: (name) => `${name} vulnerabilities by version · SETO`,
		description: (name) =>
			`Vulnerabilities (CVEs), severity, CVSS, EPSS and the safe version for each version of ${name}.`,
		latest: 'Latest stable',
		latestAffected: (severity, count) => `${count} including ${severity}`,
		total: 'Vulnerabilities on record',
		viewOn: (registry) => `View on ${registry}`,
		vendorAdvisories: 'vendor security advisories',
		status: { label: 'Known vulnerabilities', affected: 'Affected', clean: 'Clean' },
		relatedNotice: (packages, vulnerabilities) =>
			`${packages} related ${plural(packages, 'package has', 'packages have')} ${vulnerabilities} ${plural(vulnerabilities, 'vulnerability', 'vulnerabilities')} of their own.`,
		viewRelated: 'View related packages',
		versions: 'Versions',
		search: 'Version or CVE ID',
		major: 'Major version',
		allMajors: 'All majors',
		prerelease: 'Pre-releases',
		loading: 'Loading versions.',
		loadFailed: 'Could not load versions.',
		retry: 'Try again',
		empty: 'No versions match.',
		hints: {
			cvss: 'Severity score (0–10)',
			epss: 'Chance of exploitation within 30 days'
		},
		relatedColumn: 'Related',
		relatedList: (name, version) => `${name} ${version} related packages`,
		relatedOpen: (version, count) =>
			`View ${count} ${plural(count, 'vulnerability', 'vulnerabilities')} in related packages of ${version}`,
		tableLabel: (name) => `Vulnerabilities by version of ${name}`,
		columns: {
			version: 'Version',
			released: 'Released',
			severity: 'Highest severity',
			total: 'Total',
			cvss: 'Highest CVSS',
			epss: 'Highest EPSS',
			safe: 'Safe version'
		},
		openVersion: (version, count) =>
			`View ${count} ${plural(count, 'vulnerability', 'vulnerabilities')} in ${version}`,
		noSafeInLine: 'None in this major',
		saferLine: 'Next major',
		related: {
			title: 'Related packages',
			lead: 'Packages published separately by the same project. Check them too if you install them directly or through the framework.',
			package: 'Package',
			status: 'Latest version status',
			total: 'On record',
			latestAffected: (count) => `${count} affecting`,
			open: (name, count) =>
				`View ${count} ${plural(count, 'vulnerability', 'vulnerabilities')} in ${name}`
		}
	},
	dialog: {
		translation: { note: 'Machine translation', showOriginal: 'Show original', showTranslated: 'Show translation' },
		listOf: (name) => `${name} list`,
		known: (count) => `${count} known ${plural(count, 'vulnerability', 'vulnerabilities')}`,
		registered: (count) => `${count} ${plural(count, 'vulnerability', 'vulnerabilities')} on record`,
		safe: 'Safe version',
		noSafeInLine: 'No safe version in this major',
		saferLine: 'Next major',
		latestAffected: (version, count) => `${count} affecting the latest version ${version}`,
		latestClean: (version) => `No known vulnerabilities in the latest version ${version}`,
		listLabel: 'Vulnerabilities',
		severity: 'Severity',
		published: 'Published',
		noScore: 'No score',
		topPercent: (percent) => `Top ${percent}%`,
		affectedVersions: (name) => `Affected versions of ${name}`,
		currentHere: (version) => `${version} falls in this range`,
		patch: 'Patched in',
		noPatch: 'No patch',
		sources: 'Sources',
		links: {
			osv: 'OSV',
			ghsa: 'GitHub Advisory',
			nvd: 'NVD',
			nvdRanges: 'NVD (source of version ranges)',
			cve: 'CVE',
			vendor: 'Vendor advisory'
		},
		modified: (date) => `Updated ${date}`,
		kev: {
			title: 'Exploited in the wild',
			body: (date) =>
				`Added on ${date} to the CISA catalog of vulnerabilities confirmed to be exploited (KEV).`,
			ransomware: 'Known to be used in ransomware campaigns.',
			tag: 'Exploited'
		},
		facts: {
			attack: 'Attack conditions',
			impact: 'Impact',
			weakness: 'Weakness type',
			aliases: 'Other IDs'
		},
		cvss: {
			vector: {
				network: 'Remotely over the network',
				adjacent: 'From the same network',
				local: 'Needs local access',
				physical: 'Needs physical access'
			},
			complexity: { low: 'Easy to exploit', high: 'Hard to exploit' },
			requirements: { none: 'No special setup', present: 'Only in specific setups' },
			privileges: { none: 'No privileges needed', low: 'User privileges needed', high: 'Admin privileges needed' },
			interaction: {
				none: 'No user interaction',
				required: 'User interaction needed',
				passive: 'User interaction needed',
				active: 'Active user interaction needed'
			},
			impact: { confidentiality: 'Confidentiality', integrity: 'Integrity', availability: 'Availability' },
			level: { high: 'high', low: 'low', none: 'none' },
			basis: (version) => `From the CVSS ${version} vector`
		},
		references: {
			title: 'References',
			kinds: {
				fix: 'Fix',
				release: 'Release notes',
				advisory: 'Advisory',
				report: 'Report',
				article: 'Article',
				other: 'Link'
			}
		}
	},
	range: {
		from: (version) => `${version} or later`,
		before: (version) => `before ${version}`,
		upTo: (version) => `up to ${version}`,
		join: (from, to) => `${from}, ${to}`,
		all: 'All versions',
		more: (count) => `and ${count} more`
	},
	footer: {
		credits: 'Data sources',
		cveRecords: 'CVE records'
	},
	error: {
		notFound: { title: 'Page not found', message: 'The address has changed or the page does not exist.' },
		failed: { title: 'Something went wrong', message: 'Please try again in a moment.' },
		home: 'Back to the tech stack list'
	},
	root: {
		choose: 'Choose a language'
	}
};
