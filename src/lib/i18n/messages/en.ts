import type { Messages } from './ko.ts';

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

export const en: Messages = {
	site: {
		title: 'SETO: Vulnerabilities by version',
		description:
			'The vulnerabilities (CVEs), severity and recommended version for each version of a popular tech stack.',
		language: 'Display language',
		theme: 'Color theme',
		themes: { system: 'System', light: 'Light', dark: 'Dark' },
		ogImageAlt: 'SETO logo: a box with a green top'
	},
	common: {
		close: 'Close',
		open: 'Open',
		all: 'All',
		reset: 'Clear search and filters',
		noKnown: 'No known vulnerabilities',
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
		database: 'Databases',
		infra: 'Infrastructure',
		runtime: 'Languages & runtimes',
		mobile: 'Mobile',
		desktop: 'Desktop'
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
			released: 'Latest release\ndate',
			status: 'Latest version status',
			recentDate: 'Latest vulnerability\npublished',
			recent: 'Latest vulnerability',
			total: 'Vulnerabilities'
		},
		latestAffected: 'Has vulnerabilities',
		empty: 'No packages or vulnerabilities match.',
		moreIds: (count) => `and ${count} more`
	},
	package: {
		title: (name) => `${name} vulnerabilities (CVEs) by version · SETO`,
		description: ({ name, latest, status, total, baseOnly, recent }) => {
			const scope = baseOnly ? ', base setup' : '';
			const vulnerabilities = total === 1 ? 'vulnerability' : 'vulnerabilities';
			const registered = `${vulnerabilities} on record${baseOnly ? ' for the base setup' : ''}`;
			return [
				`${name} ${latest} (latest stable${scope}): ${status}.`,
				total
					? `Severity by version, CVSS, EPSS and the recommended version for ${total} ${registered}.`
					: `No ${registered}.`,
				recent && `Most recently published: ${recent.id} (${recent.published}).`
			]
				.filter(Boolean)
				.join(' ');
		},
		recent: 'Recently published vulnerabilities',
		nearby: 'Similar packages',
		latest: 'Latest stable',
		latestAffected: (severity, count) => `${count} including ${severity}`,
		total: 'Vulnerabilities on record',
		viewOn: (registry) => `View on ${registry}`,
		vendorAdvisories: 'vendor security advisories',
		advisoryScope: {
			'mysql-server': 'Covers MySQL Server itself, excluding bundled third-party libraries and separate products.',
			'redis-server': 'Covers Redis Server, excluding optional modules such as RedisBloom and RedisTimeSeries.',
			'mariadb-server': 'Uses the MariaDB Community Server list and counts earlier versions only in release lines with a published fix.',
			'oracle-database': 'Shows Oracle Database RUs with verified release dates. Covers Database Server advisories from the last three calendar years.',
			'kafka-server': 'Covers the Kafka server and Kafka Connect, excluding vulnerabilities that affect only clients or Kafka Streams.',
			'rabbitmq-server': 'Covers the RabbitMQ server. Fixes released only to paying customers are not shown as patches.'
		},
		status: { label: 'Known vulnerabilities', affected: 'Affected', clean: 'Clean' },
		viewRelated: 'View related packages',
		scope: {
			label: 'Coverage',
			base: 'Base setup',
			baseStatus: 'Known vulnerabilities in the base setup',
			baseTotal: 'Vulnerabilities on record for the base setup',
			optional: 'Optional modules',
			view: 'View coverage',
			baseHelp: 'Included in the base setup count in the version table.',
			optionalHelp: 'Released under the same version numbers, but counted separately from the base setup.',
			more: (names, remaining) => `${names} and ${remaining} more`,
			moduleCount: (name, count) => `${name} (${count})`
		},
		versions: 'Versions',
		search: 'Version or CVE ID',
		major: 'Major version',
		allMajors: 'All majors',
		show: 'Show',
		prerelease: 'Pre-releases',
		eol: {
			label: 'End of life',
			show: (count: number) =>
				count === 1 ? 'Show 1 end-of-life version' : `Show ${count} end-of-life versions`
		},
		loading: 'Loading versions.',
		loadFailed: 'Could not load versions.',
		retry: 'Try again',
		empty: 'No versions match.',
		hints: {
			cvss: 'Severity score (0–10)',
			epss: 'Chance of exploitation within 30 days',
			safe: {
				major: () => 'Newest stable version in the same major with no known vulnerabilities',
				line: (line) =>
					`Newest stable version in the same release line (such as ${line}) with no known vulnerabilities`
			}
		},
		relatedList: (name, version) => `${name} ${version} optional modules`,
		relatedOpen: (version, count) =>
			`View ${count} ${plural(count, 'vulnerability', 'vulnerabilities')} in optional modules of ${version}`,
		tableLabel: (name) => `Vulnerabilities by version of ${name}`,
		columns: {
			version: 'Version',
			released: 'Released',
			severity: 'Highest severity',
			total: 'Total',
			cvss: 'Highest CVSS',
			epss: 'Highest EPSS',
			safe: 'Recommended version'
		},
		openVersion: (version, count) =>
			`View ${count} ${plural(count, 'vulnerability', 'vulnerabilities')} in ${version}`,
		noSafeInLine: { major: 'None in this major', line: 'None in this release line' },
		saferLine: { major: 'Higher major', line: 'Higher release line' },
		modulesLeft: (count) => `${count} in optional modules`,
		withModules: (version, count) => `${version} (${count} in optional modules)`,
		related: {
			title: 'Related packages',
			lead: 'These packages have their own versions. Check the version of the package you installed.',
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
		loading: 'Loading the vulnerability.',
		loadFailed: 'Could not load the vulnerability.',
		known: (count) => `${count} known ${plural(count, 'vulnerability', 'vulnerabilities')}`,
		registered: (count) => `${count} ${plural(count, 'vulnerability', 'vulnerabilities')} on record`,
		safe: 'Recommended version',
		noSafeInLine: {
			major: 'No recommended version in this major',
			line: 'No recommended version in this release line'
		},
		eol: (date) =>
			`This release line reached end of life on ${date}. Vulnerabilities disclosed after that may not be listed here.`,
		eolUndated:
			'This release line has reached end of life. Vulnerabilities disclosed after that may not be listed here.',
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
		unreviewed: {
			title: 'Not yet reviewed by the source',
			body: 'The vulnerability is public, but the source has not yet confirmed and recorded it for this package. The affected range is as written in the CVE record or the vendor advisory.',
			tag: 'Unreviewed'
		},
		widened: {
			title: 'Vendor range added',
			body: 'The vendor advisory lists more affected versions than the source, so those versions are included.'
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
	compare: {
		open: 'Compare versions',
		pageTitle: (name, from, to) => `${name} ${from} → ${to} comparison · SETO`,
		back: 'All versions',
		from: 'Current version',
		to: 'Target version',
		placeholder: 'Type a version',
		noMatch: 'No matching version.',
		moreOptions: 'Type a version to find more.',
		unknown: 'This version is not on the list.',
		useRecommended: (version) => `Use recommended version ${version}`,
		pick: 'Pick two versions to see which vulnerabilities the move fixes.',
		noRecommended: 'There is no recommended version. Pick a target version yourself.',
		currentClean: 'The current version has no known vulnerabilities. Pick a target version yourself.',
		same: 'Both versions are the same. Pick a different one.',
		single: 'There is only one version, so there is nothing to compare.',
		downgrade: 'The target version is older than the current version.',
		swap: 'Swap versions',
		prerelease: 'The target version is a prerelease, not a stable release.',
		verdict: {
			fixed: (fixed) =>
				fixed === 1 ? 'Fixes 1 known vulnerability' : `Fixes ${fixed} known vulnerabilities`,
			mixed: (fixed, added) => `Fixes ${fixed} known vulnerabilities and adds ${added}`,
			worse: (added) =>
				added === 1 ? 'Adds 1 known vulnerability' : `Adds ${added} known vulnerabilities`,
			unchanged: (remaining) =>
				remaining === 1
					? 'Fixes nothing: 1 known vulnerability remains'
					: `Fixes nothing: ${remaining} known vulnerabilities remain`,
			clean: 'Neither version has known vulnerabilities',
			targetUnassessed: 'The target version is end of life, so fixes cannot be confirmed',
			currentUnassessed: 'The current version is end of life, so the number of fixes is unknown'
		},
		exploitedFixed: (count) =>
			count === 1
				? '1 of the fixed vulnerabilities has been exploited in real attacks.'
				: `${count} of the fixed vulnerabilities have been exploited in real attacks.`,
		exploitedLeft: (count) =>
			count === 1
				? '1 vulnerability exploited in real attacks affects the target version.'
				: `${count} vulnerabilities exploited in real attacks affect the target version.`,
		eol: (version, detail) => `${version}: ${detail}`,
		counts: 'Vulnerability counts',
		exploited: 'Exploited',
		groups: {
			fixed: 'Fixed',
			missing: 'Not recorded for target',
			remaining: 'Remaining',
			added: 'Only in target'
		},
		optionalLead: 'Check only the modules you use. They are not included in the base setup count.',
		incomparable: (names) => `Not compared because only one of the versions ships them: ${names}`
	},
	dependencies: {
		open: 'Dependencies',
		pageTitle: (name, version) => `${name} ${version} dependencies · SETO`,
		title: 'Dependency versions',
		hint: 'These versions apply only to dependencies your project uses.',
		tableLabel: (name, version) => `Vulnerabilities by ${name} ${version} dependency`,
		loading: 'Loading dependencies.',
		loadFailed: 'Could not load the dependencies.',
		missing: 'There is no dependency information for this version.',
		empty: 'No dependencies match.'
	},
	check: {
		open: 'Check my stack',
		title: 'Check my stack · SETO',
		description:
			'Check the databases, servers and libraries you run for known vulnerabilities and recommended versions, all at once, from a public GitHub repository or files such as docker-compose.yml, Dockerfile and package.json.',
		lead: 'Check everything you run for known vulnerabilities at once.',
		repository: 'Public GitHub repository URL',
		submit: 'Check',
		addDirectly: 'Add manually',
		drop: {
			title: 'Or drop files here',
			titleNarrow: 'Or choose files',
			over: 'Drop to check',
			overResult: 'Drop to add to your stack',
			files: (names) => `${names} and more`,
			allFiles: 'See all supported files',
			choose: 'Choose files',
			paste: 'Paste'
		},
		paste: {
			label: 'File contents',
			placeholder: 'Paste the contents of a file',
			cancel: 'Cancel',
			source: 'Pasted text'
		},
		loading: { label: 'Checking', lead: 'Reading files.', checking: 'Checking for vulnerabilities.' },
		errors: {
			emptyAddress: 'Enter a repository URL.',
			invalidAddress: 'This is not a GitHub repository URL.',
			missing: 'Repository not found. The URL is wrong or the repository is private.',
			empty: 'The repository has no files SETO can read.',
			limit: (time) =>
				`The GitHub request limit has been reached. Try again ${time ? `after ${time}` : 'later'} or add files instead.`,
			network: 'Could not connect to GitHub. Try again later or add files instead.',
			noFiles: 'There are no files SETO can read. See the list of supported files.',
			noStack: 'The files do not list anything to check.',
			same: 'This file has already been added.',
			lockOnly:
				'A lock file alone does not show which libraries you installed directly. Add a file such as package.json as well.',
			broken: (files) => `Could not read because the format is invalid: ${files}`,
			unknownText: 'SETO cannot tell which file this is from. Try adding the file itself.',
			data: 'Could not load SETO data. Try again later.',
			link: 'This link cannot be read. The URL was cut off or changed.'
		},
		notes: {
			skippedRepository: (count) =>
				`${count} ${plural(count, 'file was', 'files were')} not read. For a large repository, use the URL of a subfolder to check it in parts.`,
			skippedFiles: (count) =>
				`${count} ${plural(count, 'file was', 'files were')} over the limit and not read.`,
			truncated: 'There are too many files, so only part of the file list was checked.',
			mixedNames:
				'Some files share the same name, so lock files were not used. Drop the whole folder to include them.',
			unreadable: (files) => `Could not read: ${files}`,
			dropped: (count) =>
				`There are too many items, so ${count} ${plural(count, 'was', 'were')} left out.`,
			unavailable: 'Vulnerability data could not be loaded for some items.',
			incomplete: 'The link was cut off or changed, so some items could not be read.'
		},
		result: {
			mine: 'My stack',
			shared: 'Shared result',
			sharedLead: 'Checked again with the latest data.',
			units: (count) => String(count),
			directOnly: 'Counts only the libraries you installed directly.',
			filesRead: 'Files read',
			moreFiles: (count) => `and ${count} more`,
			again: 'New check'
		},
		kinds: {
			label: 'Type',
			all: 'All types',
			server: 'Databases & servers',
			library: 'Libraries'
		},
		status: { affected: 'Has vulnerabilities', clean: 'No known vulnerabilities' },
		add: 'Add',
		remove: 'Remove',
		removeItem: (name, version) => `Remove ${name} ${version}`,
		stack: 'Stack',
		tableLabel: 'Vulnerabilities in your stack',
		columns: {
			version: 'In use',
			written: 'Written version',
			reason: 'Reason',
			files: 'Found in'
		},
		order: 'Ordered by real attacks, severity and count.',
		addedByHand: 'Added manually',
		moduleCount: (count) => `${count} in optional modules`,
		openVulnerabilities: (name, version, count) =>
			`View ${count} ${plural(count, 'vulnerability', 'vulnerabilities')} in ${name} ${version}`,
		openModules: (name, version, count) =>
			`View ${count} ${plural(count, 'vulnerability', 'vulnerabilities')} in optional modules of ${name} ${version}`,
		floor: 'Lowest in range',
		affectedInRange: 'Affected in other versions',
		allVersions: (name) => `All versions of ${name}`,
		safe: {
			shortSafe: (version) => `Use ${version}`,
			shortUpper: (version) => `Higher ${version}`,
			shortNone: 'No upgrade'
		},
		picker: {
			label: (name) => `${name} version`,
			choose: 'Pick a version',
			unknown: 'Not sure'
		},
		empty: 'Nothing has been added.',
		nothingChecked: 'Nothing could be checked for vulnerabilities.',
		noMatch: 'Nothing matches.',
		clearFilters: 'Clear filters',
		unknown: {
			title: 'Could not check',
			count: (count) => `Could not check ${count}`,
			lead: 'Not included in the counts above.',
			leadPick: 'Pick the version you use to add it to the table above.',
			tableLabel: 'Items that could not be checked',
			sources: { docker: 'Docker image', runtime: 'Version file' },
			reasons: {
				range: () => 'Only a range is written, so the exact version is unknown',
				series: (head) => (head ? `Could be any ${head}.x version` : 'The exact version is unknown'),
				floating: (tag = 'latest') => `${tag} is not a fixed version`,
				missing: () => 'No version is written',
				managed: () => 'The version is set in a parent POM or BOM',
				variable: (name) =>
					name ? `The value of ${name} is unknown` : 'The value of a variable is unknown',
				digest: () => 'Only a digest is written, so the version is unknown',
				registry: () => 'Not an image from a public registry',
				direct: () => 'Installed straight from a repository or URL, so the version is unknown',
				ambiguous: () => 'The lock file has several versions, so the one in use is unknown',
				derived: () => 'The image tag is not the version of this product',
				unlisted: () => 'Not in SETO’s version list',
				unavailable: () => 'Vulnerability data could not be loaded'
			}
		},
		unregistered: {
			title: 'Stacks not listed yet',
			count: (count) => `${count} ${plural(count, 'stack', 'stacks')} not listed yet`,
			lead: 'SETO does not list these yet, so they were not checked for vulnerabilities or included in the counts.',
			reasons: {
				notLibrary: 'Not a library, so it cannot be checked',
				waiting: 'Not checked yet',
				unpublished: 'Could not confirm that this version is public',
				failed: 'The request failed'
			}
		},
		osv: {
			source: (registry) => `${registry} · Checked with OSV`,
			ask: 'Check with OSV',
			consent: (count, places) =>
				`This sends the ${plural(count, 'name and version', 'names and versions')} of ${count} ${plural(count, 'library', 'libraries')} to ${places}.`,
			pending: (count) => `Checking ${count} ${plural(count, 'library', 'libraries')} with OSV`,
			done: (count) => `Checked ${count} ${plural(count, 'library', 'libraries')} with OSV.`,
			failed: (count) =>
				`${count} ${plural(count, 'library', 'libraries')} could not be checked with OSV.`,
			listLead: 'Checked directly with OSV. EPSS and known exploitation were not checked.'
		},
		notices: {
			files: (count) => `Added ${count} ${plural(count, 'file', 'files')}.`,
			moved: (name, version) => `${name} ${version} has been added to the table above.`,
			returned: (name) => `${name} has been moved to “Could not check”.`,
			changed: (name, version, verdict) => `${name} ${version}: ${verdict}`
		},
		verdict: {
			affected: (count) => `${count} ${plural(count, 'vulnerability', 'vulnerabilities')}`,
			modules: (count) =>
				`${count} ${plural(count, 'vulnerability', 'vulnerabilities')} in optional modules`
		},
		adding: {
			product: 'Name',
			productPlaceholder: 'Type a name',
			noProduct: 'No match.',
			moreProducts: 'Type a name to find more.',
			version: 'Version',
			latest: 'Latest',
			listed: 'On the list',
			fills: (written) =>
				`Written as ${written} under “Could not check”. Pick the matching version to fill in that row.`,
			another: (versions) =>
				`${versions} ${versions.includes(',') ? 'are' : 'is'} already on the list. Another version is added separately.`,
			needProduct: 'Pick a name.',
			needVersion: 'Pick a version.',
			duplicate: 'This version is already on the list.',
			added: 'Added',
			none: 'Nothing yet.',
			done: 'View result',
			submit: 'Add',
			announce: (name, version, verdict) => `Added ${name} ${version}: ${verdict}`
		},
		sharing: {
			lead: 'Anyone with the link can see this stack and its versions.',
			copy: 'Copy link'
		}
	},
	feed: {
		subscribe: 'Subscribe',
		title: (name) => `New ${name} vulnerabilities · SETO`,
		description: (name) => `Newly recorded vulnerabilities in ${name}.`,
		baseOnly: 'Vulnerabilities in optional modules and related packages are not included.',
		heading: (name) => `Subscribe to new ${name} vulnerabilities`,
		lead: 'Get new vulnerabilities by RSS as they are recorded.',
		address: 'Address for your RSS reader',
		slack: 'Command to paste into a Slack channel',
		copy: 'Copy',
		copied: 'Copied'
	},
	range: {
		from: (version) => `${version} or later`,
		before: (version) => `before ${version}`,
		upTo: (version) => `up to ${version}`,
		join: (from, to) => `${from}, ${to}`,
		all: 'All versions',
		more: (count) => `and ${count} more`
	},
	notice: {
		open: 'About',
		title: 'About',
		about: {
			heading: 'What this site does',
			body: 'It shows, in one table per package, how many known vulnerabilities affect each version of common libraries, frameworks, languages and databases. Select a version to see the vulnerabilities that affect it and a version you can move to.'
		},
		limits: {
			heading: 'Things to know',
			items: [
				{
					lead: 'It is not real time.',
					body: 'The data is refreshed once a day. A vulnerability published today appears after the next refresh.'
				},
				{
					lead: 'Vulnerabilities the sources have not reviewed yet are shown only in part.',
					body: 'After a vulnerability is published, it can take days or weeks for a source to confirm the package and versions and record it. Until then, it is shown with an “Unreviewed” tag only when the CVE record names the package and the version range exactly.'
				},
				{
					lead: '“No known vulnerabilities” does not mean safe.',
					body: 'It means nothing is recorded in public data.'
				},
				{
					lead: 'The recommended version is the newest stable version with no known vulnerabilities.',
					body: 'It comes from the same major, or from the same release line for products that support each line separately, such as PHP 8.4. If there is none, a nearby higher version is shown. Versions withdrawn by their publisher and versions past end of life are never picked, but end-of-life dates are checked only for languages, databases and servers. If optional modules still have vulnerabilities, the count is shown next to it.'
				},
				{
					lead: 'Only vulnerabilities recorded against the package itself are counted.',
					body: 'Vulnerabilities in the other packages it depends on are not included.'
				},
				{
					lead: 'Vendors do not assess unsupported versions for new vulnerabilities.',
					body: 'A version can be affected even if the table does not list it.'
				},
				{
					lead: 'Titles and summaries in other languages are machine translated.',
					body: 'Newly recorded vulnerabilities stay in the original text until they are translated. Check the source links on the detail screen for the exact wording.'
				}
			]
		},
		data: {
			heading: 'Data',
			body: 'From OSV, GitHub Advisory Database, NVD, FIRST EPSS, CISA KEV and the CVE List. The time of the last refresh is at the bottom of the page.'
		},
		contact: {
			heading: 'Contact',
			body: 'Report wrong data or missing targets on the repository.',
			link: 'GitHub repository'
		}
	},
	footer: {
		updated: (time: string) => `Last updated ${time}`,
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
