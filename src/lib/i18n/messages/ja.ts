import type { Messages } from './ko.ts';

export const ja: Messages = {
	site: {
		title: 'SETO: バージョン別の脆弱性',
		description:
			'よく使う技術スタックの各バージョンに該当する脆弱性(CVE)と深刻度、推奨バージョンを表で確認できます。',
		language: '表示言語',
		theme: '表示テーマ',
		themes: { system: 'システム設定', light: 'ライト', dark: 'ダーク' },
		ogImageAlt: 'SETO のロゴ: 上面が緑の箱'
	},
	common: {
		close: '閉じる',
		open: '開く',
		all: 'すべて',
		reset: '検索とフィルターをクリア',
		noKnown: '既知の脆弱性なし',
		count: (count) => `${count}件`,
		share: '共有',
		copied: 'リンクをコピーしました。',
		epssBelow: '0.1%未満'
	},
	severity: {
		critical: 'Critical',
		high: 'High',
		moderate: 'Moderate',
		low: 'Low',
		unknown: '未分類',
		none: 'なし'
	},
	roles: {
		frontend: 'フロントエンド',
		backend: 'バックエンド',
		common: '共通',
		database: 'データベース',
		infra: 'インフラ',
		runtime: '言語・ランタイム',
		mobile: 'モバイル',
		desktop: 'デスクトップ'
	},
	home: {
		heading: 'バージョン別の脆弱性',
		lead: 'よく使う技術スタックのバージョン別脆弱性一覧です。',
		search: 'パッケージ名または CVE 番号',
		role: '役割',
		allRoles: 'すべての役割',
		language: '言語',
		allLanguages: 'すべての言語',
		packages: 'パッケージ',
		tableLabel: 'パッケージ一覧',
		columns: {
			package: 'パッケージ',
			latest: '最新安定版',
			released: '最新版のリリース日',
			status: '最新版の状態',
			recentDate: '最新の脆弱性の公開日',
			recent: '最新の脆弱性',
			total: '登録済みの脆弱性'
		},
		latestAffected: '脆弱性あり',
		empty: '条件に合うパッケージや脆弱性がありません。',
		moreIds: (count) => `ほか${count}件`
	},
	package: {
		title: (name) => `${name} バージョン別の脆弱性(CVE) · SETO`,
		description: ({ name, latest, status, total, baseOnly, recent }) => {
			const scope = baseOnly ? '、基本構成' : '';
			const registered = baseOnly ? '基本構成に登録済みの脆弱性' : '登録済みの脆弱性';
			return [
				`${name} ${latest}(最新安定版${scope}): ${status}。`,
				total
					? `${registered}${total}件のバージョン別の深刻度、CVSS、EPSSと推奨バージョン。`
					: `${registered}はありません。`,
				recent && `最新の公開: ${recent.id}(${recent.published})。`
			]
				.filter(Boolean)
				.join('');
		},
		recent: '最近公開された脆弱性',
		nearby: '同じ分野のパッケージ',
		latest: '最新安定版',
		latestAffected: (severity, count) => `${severity} を含む${count}件`,
		total: '登録済みの脆弱性 合計',
		viewOn: (registry) => `${registry}で見る`,
		vendorAdvisories: 'ベンダーのセキュリティ情報',
		advisoryScope: {
			'mysql-server': 'MySQL Server 本体のみを集計します。同梱のサードパーティライブラリや別製品は含みません。',
			'redis-server': 'Redis サーバーのみを集計します。RedisBloom や RedisTimeSeries などのオプションモジュールは含みません。',
			'mariadb-server': 'MariaDB Community Server の公式一覧に基づき、修正版が明記された系列のそれ以前のバージョンを集計します。',
			'oracle-database': 'リリース日を確認できた Oracle Database RU のみを表示します。直近3暦年の Database Server のセキュリティ情報を集計します。',
			'kafka-server': 'Kafka サーバーと Kafka Connect を集計します。クライアントまたは Kafka Streams のみに影響する脆弱性は含みません。',
			'rabbitmq-server': 'RabbitMQ サーバーを集計します。有償顧客のみに提供された修正版はパッチとして表示しません。'
		},
		status: { label: '既知の脆弱性', affected: 'あり', clean: 'なし' },
		viewRelated: '関連パッケージを見る',
		scope: {
			label: '集計範囲',
			base: '基本構成',
			baseStatus: '基本構成の既知の脆弱性',
			baseTotal: '基本構成に登録済みの脆弱性',
			optional: 'オプションモジュール',
			view: '集計範囲を見る',
			baseHelp: 'バージョン表の基本構成の件数に含まれます。',
			optionalHelp: '同じバージョン番号で配布されますが、基本構成とは別に集計します。',
			more: (names, remaining) => `${names} ほか${remaining}個`,
			moduleCount: (name, count) => `${name}（${count}件）`
		},
		versions: 'バージョン',
		search: 'バージョンまたは CVE 番号',
		major: 'メジャーバージョン',
		allMajors: 'すべてのメジャー',
		show: '表示',
		prerelease: 'プレリリース',
		eol: {
			label: 'サポート終了',
			show: (count: number) => `サポート終了バージョンを${count}件表示`
		},
		loading: 'バージョン一覧を読み込んでいます。',
		loadFailed: 'バージョン一覧を読み込めませんでした。',
		retry: '再試行',
		empty: '条件に合うバージョンがありません。',
		hints: {
			cvss: '深刻度スコア(0〜10)',
			epss: '30日以内に攻撃に使われる確率',
			safe: {
				major: () => '同じメジャーで既知の脆弱性がない最も新しい正式版',
				line: (line) => `同じ系列（例: ${line}）で既知の脆弱性がない最も新しい正式版`
			}
		},
		relatedList: (name, version) => `${name} ${version} のオプションモジュール`,
		relatedOpen: (version, count) => `${version} のオプションモジュールの脆弱性${count}件を見る`,
		tableLabel: (name) => `${name} のバージョン別脆弱性`,
		columns: {
			version: 'バージョン',
			released: 'リリース日',
			severity: '最高深刻度',
			total: '合計',
			cvss: '最高 CVSS',
			epss: '最高 EPSS',
			safe: '推奨バージョン'
		},
		openVersion: (version, count) => `${version} の脆弱性${count}件を見る`,
		noSafeInLine: { major: '同じメジャーにはなし', line: '同じ系列にはなし' },
		saferLine: { major: '上位メジャー', line: '上位の系列' },
		modulesLeft: (count) => `オプションモジュールの脆弱性${count}件`,
		withModules: (version, count) => `${version}（オプションモジュールの脆弱性${count}件）`,
		related: {
			title: '関連パッケージ',
			lead: '独自のバージョンで配布されるパッケージです。インストールしたパッケージのバージョンを確認してください。',
			package: 'パッケージ',
			status: '最新版の状態',
			total: '登録済み 合計',
			latestAffected: (count) => `${count}件が該当`,
			open: (name, count) => `${name} の脆弱性${count}件を見る`
		}
	},
	dialog: {
		translation: { note: '機械翻訳', showOriginal: '原文を表示', showTranslated: '翻訳を表示' },
		listOf: (name) => `${name} の一覧`,
		loading: '脆弱性を読み込んでいます。',
		loadFailed: '脆弱性を読み込めませんでした。',
		known: (count) => `既知の脆弱性${count}件`,
		registered: (count) => `これまでに登録された脆弱性${count}件`,
		safe: '推奨バージョン',
		noSafeInLine: {
			major: '同じメジャーに推奨バージョンなし',
			line: '同じ系列に推奨バージョンなし'
		},
		eol: (date) =>
			`この系列は ${date} にサポートが終了しました。それ以降に公開された脆弱性はここにない場合があります。`,
		eolUndated:
			'この系列はサポートが終了しています。それ以降に公開された脆弱性はここにない場合があります。',
		latestAffected: (version, count) => `最新版 ${version} に${count}件が該当`,
		latestClean: (version) => `最新版 ${version} に既知の脆弱性なし`,
		listLabel: '脆弱性一覧',
		severity: '深刻度',
		published: '公開日',
		noScore: 'スコアなし',
		topPercent: (percent) => `上位${percent}%`,
		affectedVersions: (name) => `${name} で影響を受けるバージョン`,
		currentHere: (version) => `${version} はこの範囲に該当します`,
		patch: '修正',
		noPatch: '修正なし',
		sources: '原文',
		links: {
			osv: 'OSV',
			ghsa: 'GitHub Advisory',
			nvd: 'NVD',
			nvdRanges: 'NVD (バージョン範囲の出典)',
			cve: 'CVE',
			vendor: 'ベンダー情報'
		},
		modified: (date) => `更新 ${date}`,
		kev: {
			title: '実際の攻撃に使われた脆弱性',
			body: (date) =>
				`米国 CISA が実際の攻撃での悪用を確認した一覧(KEV)に ${date} に追加されました。`,
			ransomware: 'ランサムウェア攻撃に使われたことが知られています。',
			tag: '悪用あり'
		},
		unreviewed: {
			title: '出典の審査前',
			body: '脆弱性は公開されていますが、出典がまだこのパッケージの脆弱性として確認・登録していません。影響範囲は CVE レコードまたはベンダー公表の記載どおりです。',
			tag: '審査前'
		},
		widened: {
			title: 'ベンダー公表の範囲を追加',
			body: 'ベンダーの公表が出典より多くのバージョンを影響ありとしているため、その範囲を加えています。'
		},
		facts: {
			attack: '攻撃条件',
			impact: '影響',
			weakness: '脆弱性の種類',
			aliases: '別の番号'
		},
		cvss: {
			vector: {
				network: 'ネットワーク経由で遠隔から',
				adjacent: '同じネットワークから',
				local: '端末へのアクセスが必要',
				physical: '物理的なアクセスが必要'
			},
			complexity: { low: '攻撃が容易', high: '攻撃条件が厳しい' },
			requirements: { none: '特別な環境は不要', present: '特定の環境でのみ攻撃可能' },
			privileges: { none: '権限は不要', low: '一般ユーザー権限が必要', high: '管理者権限が必要' },
			interaction: {
				none: 'ユーザー操作は不要',
				required: 'ユーザー操作が必要',
				passive: 'ユーザー操作が必要',
				active: 'ユーザーの能動的な操作が必要'
			},
			impact: { confidentiality: '機密性', integrity: '完全性', availability: '可用性' },
			level: { high: '高', low: '低', none: 'なし' },
			basis: (version) => `CVSS ${version} ベクトルに基づく`
		},
		references: {
			title: '参考資料',
			kinds: {
				fix: '修正',
				release: 'リリースノート',
				advisory: 'セキュリティ情報',
				report: '報告',
				article: '記事',
				other: '参考'
			}
		}
	},
	compare: {
		open: 'バージョン比較',
		pageTitle: (name, from, to) => `${name} ${from} → ${to} 比較 · SETO`,
		back: 'バージョン一覧',
		from: '現在のバージョン',
		to: '移行先のバージョン',
		placeholder: 'バージョンを入力',
		noMatch: '一致するバージョンがありません。',
		moreOptions: 'バージョンを入力するとさらに探せます。',
		unknown: '一覧にないバージョンです。',
		useRecommended: (version) => `推奨バージョン ${version} を選ぶ`,
		pick: '2つのバージョンを選ぶと、移行で解消される脆弱性を表示します。',
		noRecommended: '推奨バージョンがありません。移行先のバージョンを選んでください。',
		currentClean: '現在のバージョンに既知の脆弱性はありません。移行先のバージョンを選んでください。',
		same: '2つのバージョンが同じです。別のバージョンを選んでください。',
		single: 'バージョンが1つだけなので比較できません。',
		downgrade: '移行先のバージョンが現在のバージョンより古いものです。',
		swap: 'バージョンを入れ替える',
		prerelease: '移行先のバージョンは正式版ではなくプレリリースです。',
		verdict: {
			fixed: (fixed) => `既知の脆弱性${fixed}件が解消されます`,
			mixed: (fixed, added) => `既知の脆弱性${fixed}件が解消され、${added}件が新たに該当します`,
			worse: (added) => `既知の脆弱性${added}件が新たに該当します`,
			unchanged: (remaining) => `解消される脆弱性はなく、${remaining}件がそのまま残ります`,
			clean: 'どちらのバージョンにも既知の脆弱性はありません',
			targetUnassessed: '移行先のバージョンはサポートが終了しており、解消されるか判断できません',
			currentUnassessed: '現在のバージョンはサポートが終了しており、解消される件数は分かりません'
		},
		exploitedFixed: (count) => `解消される脆弱性のうち${count}件は実際の攻撃に使われました。`,
		exploitedLeft: (count) => `移行先には、実際の攻撃に使われた脆弱性${count}件が該当します。`,
		eol: (version, detail) => `${version}: ${detail}`,
		counts: '脆弱性の件数',
		exploited: '悪用あり',
		groups: {
			fixed: '解消',
			missing: '移行先には記録なし',
			remaining: 'そのまま残る',
			added: '移行先のみ'
		},
		optionalLead: '使用しているモジュールだけ確認してください。基本構成の件数には含めていません。',
		incomparable: (names) => `片方のバージョンにしか配布されていないため比較していないモジュール: ${names}`
	},
	dependencies: {
		open: '依存関係',
		pageTitle: (name, version) => `${name} ${version} の依存関係 · SETO`,
		title: '依存関係のバージョン',
		hint: 'プロジェクトで使う依存関係にだけ適用されるバージョンです。',
		tableLabel: (name, version) => `${name} ${version} の依存関係別の脆弱性`,
		loading: '依存関係を読み込んでいます。',
		loadFailed: '依存関係を読み込めませんでした。',
		missing: 'このバージョンの依存関係の情報がありません。',
		empty: '条件に合う依存関係がありません。'
	},
	check: {
		open: '自分のスタックを点検',
		title: '自分のスタックを点検 · SETO',
		description:
			'公開 GitHub リポジトリの URL や docker-compose.yml、Dockerfile、package.json などのファイルから、使っているデータベース・サーバー・ライブラリの既知の脆弱性と推奨バージョンをまとめて確認できます。',
		lead: '使っているツールの脆弱性をまとめて確認します。',
		repository: '公開 GitHub リポジトリの URL',
		submit: '点検',
		addDirectly: '手動で追加',
		drop: {
			title: 'またはファイルをここにドロップ',
			titleNarrow: 'またはファイルを選択',
			over: 'ドロップすると点検します',
			overResult: 'ドロップするとスタックに追加します',
			files: (names) => `${names} など`,
			allFiles: '対応ファイルをすべて見る',
			choose: 'ファイルを選択',
			paste: '貼り付け'
		},
		paste: {
			label: 'ファイルの内容',
			placeholder: 'ファイルの内容を貼り付けてください',
			cancel: 'キャンセル',
			source: '貼り付けた内容'
		},
		loading: { label: '点検しています', lead: 'ファイルを読み込んでいます。', checking: '脆弱性を確認しています。' },
		errors: {
			emptyAddress: 'リポジトリの URL を入力してください。',
			invalidAddress: 'GitHub リポジトリの URL ではありません。',
			missing: 'リポジトリが見つかりません。URL が間違っているか、非公開のリポジトリです。',
			empty: 'リポジトリに読み取れるファイルがありません。',
			limit: (time) =>
				`GitHub のリクエスト上限を超えました。${time ? `${time} 以降に` : 'しばらくしてから'}もう一度試すか、ファイルを追加してください。`,
			network:
				'GitHub に接続できませんでした。しばらくしてからもう一度試すか、ファイルを追加してください。',
			noFiles: '読み取れるファイルがありません。対応ファイルを確認してください。',
			noStack: 'ファイルにスタックが書かれていません。',
			same: 'すでに追加したファイルです。',
			lockOnly:
				'ロックファイルだけでは、直接インストールしたライブラリが分かりません。package.json などのファイルも一緒に追加してください。',
			broken: (files) => `形式が正しくないため読み取れませんでした: ${files}`,
			unknownText: 'どのファイルの内容か分かりません。ファイルをそのまま追加してみてください。',
			data: 'SETO のデータを読み込めませんでした。しばらくしてからもう一度お試しください。',
			link: 'リンクを読み取れません。URL が途中で切れているか、変更されています。'
		},
		notes: {
			skippedRepository: (count) =>
				`ファイル${count}個は読み取っていません。大きなリポジトリは、サブフォルダーの URL で分けて点検してください。`,
			skippedFiles: (count) => `ファイル${count}個は上限を超えたため読み取っていません。`,
			truncated: 'ファイルが多いため、一覧の一部だけを確認しました。',
			mixedNames:
				'同じ名前のファイルがあるため、ロックファイルは使っていません。フォルダーごとドロップすると一緒に読み取ります。',
			unreadable: (files) => `読み取れなかったファイル: ${files}`,
			dropped: (count) => `スタックが多いため、${count}個は含めていません。`,
			unavailable: '脆弱性データを取得できなかったスタックがあります。',
			incomplete: 'リンクが途中で切れているか変更されているため、一部のスタックを読み取れませんでした。'
		},
		result: {
			mine: '自分のスタック',
			shared: '共有された点検結果',
			sharedLead: '最新のデータで確認し直した結果です。',
			units: (count) => `${count}個`,
			directOnly: '直接インストールしたライブラリだけを数えます。',
			filesRead: '読み取ったファイル',
			moreFiles: (count) => `ほか${count}個`,
			again: '新しく点検'
		},
		kinds: {
			label: '種類',
			all: 'すべての種類',
			server: 'データベース・サーバー',
			library: 'ライブラリ'
		},
		status: { affected: '脆弱性あり', clean: '既知の脆弱性なし' },
		add: 'スタックを追加',
		remove: '削除',
		removeItem: (name, version) => `${name} ${version} を削除`,
		stack: 'スタック',
		tableLabel: 'スタック別の脆弱性',
		columns: {
			version: '使用バージョン',
			written: '記載のバージョン',
			reason: '理由',
			files: '見つけたファイル'
		},
		order: '実際の攻撃、深刻度、件数の順に並べます。',
		addedByHand: '手動で追加',
		moduleCount: (count) => `オプションモジュール ${count}件`,
		openVulnerabilities: (name, version, count) => `${name} ${version} の脆弱性${count}件を見る`,
		openModules: (name, version, count) =>
			`${name} ${version} のオプションモジュールの脆弱性${count}件を見る`,
		floor: '最小バージョン基準',
		affectedInRange: '別バージョンに脆弱性あり',
		allVersions: (name) => `${name} のすべてのバージョン`,
		safe: {
			shortSafe: (version) => `推奨 ${version}`,
			shortUpper: (version) => `上位 ${version}`,
			shortNone: '推奨なし'
		},
		picker: {
			label: (name) => `${name} のバージョン`,
			choose: 'バージョンを選ぶ',
			unknown: '不明'
		},
		empty: '追加したスタックがありません。',
		nothingChecked: '脆弱性を確認できたスタックがありません。',
		noMatch: '条件に合うスタックがありません。',
		clearFilters: 'フィルターをクリア',
		unknown: {
			title: '確認できず',
			count: (count) => `確認できず ${count}個`,
			lead: '上の件数には含めていません。',
			leadPick: '使っているバージョンを選ぶと上の表に入ります。',
			tableLabel: '確認できなかったスタック',
			sources: { docker: 'Docker イメージ', runtime: 'バージョンファイル' },
			reasons: {
				range: () => '範囲だけが書かれていて、正確なバージョンが不明',
				series: (head) => (head ? `${head}.x のどのバージョンか不明` : '正確なバージョンが不明'),
				floating: (tag = 'latest') => `${tag} は固定されたバージョンではない`,
				missing: () => 'バージョンが書かれていない',
				managed: () => 'バージョンを親 POM や BOM で決めているため不明',
				variable: (name) => (name ? `変数 ${name} の値が不明` : '変数の値が不明'),
				digest: () => 'ダイジェストだけが書かれていて、バージョンが不明',
				registry: () => '公開レジストリのイメージではない',
				direct: () => 'リポジトリや URL から直接インストールするため、バージョンが不明',
				ambiguous: () => 'ロックファイルに複数のバージョンがあり、どれか不明',
				derived: () => 'イメージのタグがこの製品のバージョンではない',
				unlisted: () => 'SETO のバージョン一覧にない',
				unavailable: () => '脆弱性データを取得できなかった'
			}
		},
		unregistered: {
			title: 'まだ登録されていないスタック',
			count: (count) => `まだ登録されていないスタック ${count}個`,
			lead: 'SETO に登録されていないため、脆弱性を確認できませんでした。件数にも含めていません。',
			reasons: {
				notLibrary: 'ライブラリではないため確認できない',
				waiting: 'まだ確認していない',
				unpublished: '公開されたバージョンか確認できない',
				failed: '確認のリクエストに失敗'
			}
		},
		osv: {
			source: (registry) => `${registry} · OSV で確認`,
			ask: 'OSV で確認',
			consent: (count, places) =>
				`押すと、ライブラリ ${count}個の名前とバージョンを ${places} に送ります。`,
			pending: (count) => `ライブラリ ${count}個を OSV で確認中`,
			done: (count) => `ライブラリ ${count}個を OSV で確認しました。`,
			failed: (count) => `OSV で確認できなかったライブラリが ${count}個あります。`,
			listLead: 'OSV で直接確認しました。EPSS と実際の攻撃の有無は確認していません。'
		},
		notices: {
			files: (count) => `ファイル${count}個を追加しました。`,
			moved: (name, version) => `${name} ${version} の結果を上の表に入れました。`,
			returned: (name) => `${name}: 「確認できず」に移しました。`,
			changed: (name, version, verdict) => `${name} ${version}: ${verdict}`
		},
		verdict: {
			affected: (count) => `脆弱性${count}件`,
			modules: (count) => `オプションモジュールの脆弱性${count}件`
		},
		adding: {
			product: 'スタック',
			productPlaceholder: 'スタック名',
			noProduct: '一致するスタックがありません。',
			moreProducts: '名前を入力するとさらに探せます。',
			version: 'バージョン',
			latest: '最新',
			listed: '一覧にあり',
			fills: (written) =>
				`「確認できず」に ${written} と書かれています。合うバージョンを選ぶとその行に入ります。`,
			another: (versions) =>
				`${versions} はすでにあります。別のバージョンは別の行として追加します。`,
			needProduct: 'スタックを選んでください。',
			needVersion: 'バージョンを選んでください。',
			duplicate: 'すでに一覧にあるバージョンです。',
			added: '追加したスタック',
			none: 'まだありません。',
			done: '結果を見る',
			submit: '追加',
			announce: (name, version, verdict) => `${name} ${version} を追加: ${verdict}`
		},
		sharing: {
			lead: 'リンクを知っている人は誰でも、このスタックとバージョンを見られます。',
			copy: 'リンクをコピー'
		}
	},
	feed: {
		subscribe: '購読',
		title: (name) => `${name} の新しい脆弱性 · SETO`,
		description: (name) => `${name} に新しく登録された脆弱性です。`,
		baseOnly: 'オプションモジュールと関連パッケージの脆弱性は含みません。',
		heading: (name) => `${name} の新しい脆弱性を購読`,
		lead: '新しい脆弱性が登録されるとRSSでお知らせします。',
		address: 'RSSリーダーに登録するアドレス',
		slack: 'Slackチャンネルに貼り付けるコマンド',
		copy: 'コピー',
		copied: 'コピーしました'
	},
	range: {
		from: (version) => `${version} 以上`,
		before: (version) => `${version} 未満`,
		upTo: (version) => `${version} 以下`,
		join: (from, to) => `${from} ${to}`,
		all: 'すべてのバージョン',
		more: (count) => `ほか${count}個`
	},
	notice: {
		open: 'お知らせ',
		title: 'お知らせ',
		about: {
			heading: 'このサイトについて',
			body: 'よく使われるライブラリ、フレームワーク、言語、データベースのバージョンごとに、既知の脆弱性が何件該当するかを表で示します。バージョンを選ぶと、そのバージョンに該当する脆弱性と、移行できるバージョンを確認できます。'
		},
		limits: {
			heading: '知っておくこと',
			items: [
				{
					lead: 'リアルタイムではありません。',
					body: 'データは 1 日 1 回更新します。今日公開された脆弱性は、次の更新のあとに表示されます。'
				},
				{
					lead: '出典が審査する前の脆弱性は一部だけ表示します。',
					body: '脆弱性が公開されても、出典がパッケージとバージョンを確認して登録するまで数日から数週間かかることがあります。その間は、CVE レコードがパッケージとバージョン範囲を正確に記載しているものだけを「審査前」の表示を付けて表示します。'
				},
				{
					lead: '「既知の脆弱性なし」は安全という意味ではありません。',
					body: '公開データに登録がないという意味です。'
				},
				{
					lead: '推奨バージョンは、既知の脆弱性がない最も新しい正式版です。',
					body: '同じメジャーから選び、PHP 8.4 のように系列ごとにサポートする製品は同じ系列から選びます。なければ近い上位のバージョンを示します。配布元が取り下げたバージョンとサポートが終了したバージョンは選びません。ただし、サポート終了日を確認しているのは言語、データベース、サーバーだけです。オプションモジュールに脆弱性が残る場合は件数も表示します。'
				},
				{
					lead: 'そのパッケージに登録された脆弱性だけを数えます。',
					body: 'そのパッケージが利用する他のパッケージの脆弱性は含みません。'
				},
				{
					lead: 'サポートが終了したバージョンは、ベンダーが新しい脆弱性を評価しません。',
					body: '表になくても影響を受ける場合があります。'
				},
				{
					lead: 'タイトルと要約の翻訳は機械翻訳です。',
					body: '新しく登録された脆弱性は、翻訳されるまで原文で表示されます。正確な内容は詳細画面の原文リンクで確認してください。'
				}
			]
		},
		data: {
			heading: 'データ',
			body: 'OSV、GitHub Advisory Database、NVD、FIRST EPSS、CISA KEV、CVE 公式レコードから取得します。最終更新時刻は画面の下にあります。'
		},
		contact: {
			heading: 'お問い合わせ',
			body: '誤りや不足している対象は、リポジトリでお知らせください。',
			link: 'GitHub リポジトリ'
		}
	},
	footer: {
		updated: (time: string) => `最終更新 ${time}`,
		credits: 'データの出典',
		cveRecords: 'CVE 公式レコード'
	},
	error: {
		notFound: { title: 'ページが見つかりません', message: 'アドレスが変わったか、存在しないページです。' },
		failed: { title: '問題が発生しました', message: 'しばらくしてからもう一度お試しください。' },
		home: '技術スタック一覧へ'
	},
	root: {
		choose: '言語を選んでください'
	}
};
