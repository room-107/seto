import type { BrandIcon } from '../components/PackageLogo.svelte';
import type { SeverityLevel } from '#lib/severity.ts';

/** 스토리에서만 쓰는 표본. 승인된 시안의 next 데이터에서 옮겼다. */

export type VersionRow = {
	version: string;
	released: string;
	prerelease: boolean;
	top: SeverityLevel;
	total: number;
	critical: number;
	high: number;
	moderate: number;
	low: number;
	cvss?: number;
	epss?: number;
	safe?: string;
	nextMajor?: string;
};

export type PackageRow = {
	name: string;
	category: string;
	latest: string;
	released: string;
	latestTop: SeverityLevel;
	latestCount: number;
	total: number;
};

export type CveRow = {
	id: string;
	title: string;
	severity: SeverityLevel;
	cvss?: number;
	epss?: number;
};

export const versionRows: VersionRow[] = [
	{
		"version": "16.6.0-canary.28",
		"released": "2026-12-20",
		"prerelease": true,
		"top": "none",
		"total": 0,
		"critical": 0,
		"high": 0,
		"moderate": 0,
		"low": 0
	},
	{
		"version": "16.5.3",
		"released": "2026-12-17",
		"prerelease": false,
		"top": "none",
		"total": 0,
		"critical": 0,
		"high": 0,
		"moderate": 0,
		"low": 0
	},
	{
		"version": "16.4.4",
		"released": "2026-11-02",
		"prerelease": false,
		"top": "moderate",
		"total": 7,
		"critical": 0,
		"high": 0,
		"moderate": 7,
		"low": 0,
		"cvss": 6.9,
		"epss": 0.00479,
		"safe": "16.4.5"
	},
	{
		"version": "16.4.0-canary.63",
		"released": "2026-10-06",
		"prerelease": true,
		"top": "critical",
		"total": 9,
		"critical": 2,
		"high": 1,
		"moderate": 6,
		"low": 0,
		"cvss": 9.5,
		"epss": 0.00544,
		"safe": "16.4.5"
	},
	{
		"version": "16.0.0",
		"released": "2025-10-22",
		"prerelease": false,
		"top": "critical",
		"total": 45,
		"critical": 5,
		"high": 16,
		"moderate": 21,
		"low": 3,
		"cvss": 10,
		"epss": 0.35539,
		"safe": "16.4.5"
	},
	{
		"version": "15.5.31",
		"released": "2026-12-15",
		"prerelease": false,
		"top": "none",
		"total": 0,
		"critical": 0,
		"high": 0,
		"moderate": 0,
		"low": 0
	},
	{
		"version": "15.5.28",
		"released": "2026-10-14",
		"prerelease": false,
		"top": "moderate",
		"total": 3,
		"critical": 0,
		"high": 0,
		"moderate": 3,
		"low": 0,
		"cvss": 6.9,
		"epss": 0.00479,
		"safe": "15.5.29"
	},
	{
		"version": "15.0.0",
		"released": "2024-10-21",
		"prerelease": false,
		"top": "critical",
		"total": 41,
		"critical": 5,
		"high": 11,
		"moderate": 21,
		"low": 4,
		"cvss": 10,
		"epss": 0.99705,
		"safe": "15.5.29"
	},
	{
		"version": "14.2.35",
		"released": "2025-12-11",
		"prerelease": false,
		"top": "critical",
		"total": 26,
		"critical": 3,
		"high": 9,
		"moderate": 12,
		"low": 2,
		"cvss": 9.5,
		"epss": 0.35539,
		"nextMajor": "15.5.29"
	},
	{
		"version": "14.1.0",
		"released": "2024-01-18",
		"prerelease": false,
		"top": "critical",
		"total": 37,
		"critical": 4,
		"high": 13,
		"moderate": 16,
		"low": 4,
		"cvss": 9.5,
		"epss": 0.99705,
		"nextMajor": "15.5.29"
	},
	{
		"version": "13.5.11",
		"released": "2025-03-27",
		"prerelease": false,
		"top": "critical",
		"total": 34,
		"critical": 3,
		"high": 12,
		"moderate": 15,
		"low": 4,
		"cvss": 9.5,
		"epss": 0.35539,
		"nextMajor": "15.5.29"
	},
	{
		"version": "13.4.0",
		"released": "2023-05-04",
		"prerelease": false,
		"top": "critical",
		"total": 37,
		"critical": 4,
		"high": 13,
		"moderate": 16,
		"low": 4,
		"cvss": 9.5,
		"epss": 0.99705,
		"nextMajor": "15.5.29"
	},
	{
		"version": "12.3.7",
		"released": "2025-03-28",
		"prerelease": false,
		"top": "critical",
		"total": 17,
		"critical": 2,
		"high": 3,
		"moderate": 9,
		"low": 3,
		"cvss": 9.5,
		"epss": 0.03995,
		"nextMajor": "15.5.29"
	}
];

export const packageRows: PackageRow[] = [
	{
		"name": "next",
		"category": "프론트",
		"latest": "16.5.3",
		"released": "2026-12-17",
		"latestTop": "none",
		"latestCount": 0,
		"total": 84
	},
	{
		"name": "vue",
		"category": "프론트",
		"latest": "3.5.48",
		"released": "2026-12-18",
		"latestTop": "none",
		"latestCount": 0,
		"total": 1
	},
	{
		"name": "@nestjs/core",
		"category": "백엔드",
		"latest": "12.7.4",
		"released": "2026-12-21",
		"latestTop": "none",
		"latestCount": 0,
		"total": 2
	},
	{
		"name": "axios",
		"category": "공용",
		"latest": "1.22.0",
		"released": "2026-12-02",
		"latestTop": "none",
		"latestCount": 0,
		"total": 55
	}
];

export const cveRows: CveRow[] = [
	{
		"id": "GHSA-673q-mjm6-r5xr",
		"title": "Next.js: Unauthenticated Remote Code Execution in `use cache` functions returning typed arrays",
		"severity": "critical",
		"cvss": 9.5
	},
	{
		"id": "GHSA-2464-fhr4-w9xw",
		"title": "Next.js: Unauthenticated Remote Code Execution in Image Optimization API when SVG files are used",
		"severity": "critical",
		"cvss": 9.5
	},
	{
		"id": "CVE-2026-94482",
		"title": "Next.js: Denial of Service in App Router using Server Actions",
		"severity": "high",
		"cvss": 8.2,
		"epss": 0.00544
	},
	{
		"id": "CVE-2026-119346",
		"title": "Next.js: HttpOnly cookie exposure through internal response header on Next.js Edge runtime routes",
		"severity": "moderate",
		"cvss": 6,
		"epss": 0.00409
	},
	{
		"id": "CVE-2026-119347",
		"title": "Next.js: SVG rejection bypass in the image optimization",
		"severity": "moderate",
		"cvss": 6.9,
		"epss": 0.00444
	},
	{
		"id": "CVE-2026-119348",
		"title": "Next.js: Cross-client response injection and disclosure in self-hosted Next.js applications forwarding fetched responses",
		"severity": "moderate",
		"cvss": 6.3,
		"epss": 0.00479
	},
	{
		"id": "CVE-2026-119349",
		"title": "Next.js: Cross-user cache disclosure and poisoning in Next.js use cache with binary arguments",
		"severity": "moderate",
		"cvss": 6.3,
		"epss": 0.00414
	},
	{
		"id": "CVE-2026-119351",
		"title": "Next.js: Cache leak across root param values in nested 'use cache' functions via delayed inner stream metadata",
		"severity": "moderate",
		"cvss": 6.3,
		"epss": 0.00318
	},
	{
		"id": "CVE-2026-119790",
		"title": "Next.js: Information disclosure across root params when a 'use cache' function is called through unstable_cache()",
		"severity": "moderate",
		"cvss": 6.3,
		"epss": 0.00362
	}
];

export const brandIcons: Record<string, BrandIcon> = {
	"next": {
		"hex": "000000",
		"path": "M18.665 21.978C16.758 23.255 14.465 24 12 24 5.377 24 0 18.623 0 12S5.377 0 12 0s12 5.377 12 12c0 3.583-1.574 6.801-4.067 9.001L9.219 7.2H7.2v9.596h1.615V9.251l9.85 12.727Zm-3.332-8.533 1.6 2.061V7.2h-1.6v6.245Z"
	},
	"vue": {
		"hex": "4FC08D",
		"path": "M24,1.61H14.06L12,5.16,9.94,1.61H0L12,22.39ZM12,14.08,5.16,2.23H9.59L12,6.41l2.41-4.18h4.43Z",
		"darkGlyph": true
	},
	"axios": {
		"hex": "5A29E4",
		"path": "M11.0683 2.89968V22.2973l-2.11399 1.70265V7.8638H4.975l6.0933-4.96412zM14.93426 0v15.76724H19.025l-6.20044 5.08865V1.4689L14.93426 0z"
	}
};
