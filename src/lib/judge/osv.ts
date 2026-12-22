/** OSV 스키마 중 판정과 표시에 쓰는 부분. https://ossf.github.io/osv-schema/ */

export type OsvEvent = { introduced?: string; fixed?: string; last_affected?: string; limit?: string };

export type OsvRange = { type: string; events: OsvEvent[] };

export type OsvAffected = {
	package?: { name: string; ecosystem: string };
	ranges?: OsvRange[];
	versions?: string[];
	database_specific?: { last_known_affected_version_range?: string };
};

export type OsvVulnerability = {
	id: string;
	summary?: string;
	details?: string;
	aliases?: string[];
	published?: string;
	modified?: string;
	withdrawn?: string;
	severity?: { type: string; score: string }[];
	affected?: OsvAffected[];
	database_specific?: { severity?: string; cwe_ids?: string[] };
	references?: { type: string; url: string }[];
};
