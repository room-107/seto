import type { EcosystemId } from '#lib/data/types.ts';
import type { Ecosystem } from '../ecosystem.ts';
import { crates } from './crates.ts';
import { db } from './db.ts';
import { go } from './go.ts';
import { maven } from './maven.ts';
import { npm } from './npm.ts';
import { nuget } from './nuget.ts';
import { packagist } from './packagist.ts';
import { pypi } from './pypi.ts';
import { rubygems } from './rubygems.ts';

export const ECOSYSTEMS: Partial<Record<EcosystemId, Ecosystem>> = {
	npm,
	maven,
	pypi,
	db,
	packagist,
	rubygems,
	go,
	crates,
	nuget
};
