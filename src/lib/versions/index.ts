import type { EcosystemId } from '#lib/data/types.ts';
import { composerScheme } from './composer.ts';
import { dottedScheme } from './dotted.ts';
import { gemScheme } from './gem.ts';
import { mavenScheme } from './maven.ts';
import { npmScheme } from './npm.ts';
import { nugetScheme } from './nuget.ts';
import { pep440Scheme } from './pep440.ts';
import type { VersionScheme } from './scheme.ts';

export const SCHEMES: Partial<Record<EcosystemId, VersionScheme>> = {
	npm: npmScheme,
	maven: mavenScheme,
	pypi: pep440Scheme,
	db: dottedScheme(),
	packagist: composerScheme,
	rubygems: gemScheme,
	go: npmScheme,
	crates: npmScheme,
	nuget: nugetScheme
};
