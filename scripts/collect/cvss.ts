import cvssCalculator from 'ae-cvss-calculator';

const { Cvss3P0, Cvss3P1, Cvss4P0 } = cvssCalculator;

const CALCULATORS = [
	{ prefix: 'CVSS:4.0/', version: '4.0', Calculator: Cvss4P0 },
	{ prefix: 'CVSS:3.1/', version: '3.1', Calculator: Cvss3P1 },
	{ prefix: 'CVSS:3.0/', version: '3.0', Calculator: Cvss3P0 }
] as const;

export type CvssScore = { score: number; version: string; vector: string };

/** 벡터 문자열로 점수를 계산한다. 4.0과 3.x가 함께 있으면 4.0을 쓴다. */
export function scoreVectors(vectors: readonly string[]): CvssScore | undefined {
	for (const { prefix, version, Calculator } of CALCULATORS) {
		const vector = vectors.find((candidate) => candidate.startsWith(prefix));
		if (!vector) continue;
		const score = new Calculator(vector).calculateScores().overall;
		if (typeof score === 'number' && Number.isFinite(score)) return { score, version, vector };
	}
	return undefined;
}
