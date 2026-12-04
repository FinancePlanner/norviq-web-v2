// The editorial brief's own strings, en and pt-PT, resolved on the server.
//
// Not in #lib/i18n/pt-PT.json on purpose: that dictionary ships to the
// browser on every route, and these strings are only ever needed to render
// /brief pages, which receive them already resolved in their page data.

/** The Export Studio's strings (ExportTrigger + ExportStudio), part of EditionStrings. */
export interface ExportStrings {
	exportOpen: string;
	exportTitle: string;
	exportSocial: string;
	exportStory: string;
	exportPdf: string;
	exportLink: string;
	exportDownload: string;
	exportShare: string;
	exportOpenPdf: string;
	/** "%d" is replaced by the page count. */
	exportPages: string;
	/** The page count when it is 1. */
	exportOnePage: string;
	exportCopyLink: string;
	exportCopied: string;
	exportUnavailable: string;
	exportClose: string;
	exportSocialAlt: string;
	exportStoryAlt: string;
	exportLinkAlt: string;
}

export interface EditionStrings extends ExportStrings {
	marketIntelligence: string;
	theOpen: string;
	theClose: string;
	previousEdition: string;
	latestEdition: string;
	moreBriefs: string;
	home: string;
	dashboard: string;
	signIn: string;
	signUp: string;
	published: string;
	marketDataAsOf: string;
	lisbonTime: string;
	edition: string;
	revision: string;
	limitedSources: string;
	marketsAtAGlance: string;
	glanceNote: string;
	marketPerformance: string;
	chartTitleClose: string;
	chartTitleOpen: string;
	showChartData: string;
	time: string;
	leadStory: string;
	developmentsClose: string;
	developmentsOpen: string;
	source: string;
	whatToWatch: string;
	earningsToday: string;
	context: string;
	acrossAssetClasses: string;
	instrument: string;
	level: string;
	change: string;
	rates: string;
	commodities: string;
	asia: string;
	intradayChart: string;
	quote: string;
	sourcesAndMethodology: string;
	citedSources: string;
	marketData: string;
	marketDataMethod: string;
	howWritten: string;
	howWrittenBody: string;
	howProduced: string;
	stageWrite: string;
	stageTranslate: string;
	outcomeOk: string;
	outcomeFailed: string;
	provWebSearches: string;
	provDuration: string;
	provDropped: string;
	provUntranslated: string;
	provOmitted: string;
	sourceUnverified: string;
	analysisNote: string;
	degradedBody: string;
	notAvailable: string;
	legacyNote: string;
	disclaimer: string;
	shareThisEdition: string;
	ctaTitle: string;
	ctaBody: string;
	ctaButton: string;
	terms: string;
	privacy: string;
	sessionClosed: string;
	sessionEarlyClose: string;
	dayRange: string;
	yearRange: string;
	/** The ranges as a screen reader says them: "day range 1 to 2". */
	srDayRange: string;
	srYearRange: string;
	srTo: string;
	currencies: string;
	volatility: string;
	crypto: string;
	curve5s10s: string;
	/** "%m" is the market, "%n" the holiday's name. */
	sessionNoteClosed: string;
	/** "%m" is the market, "%t" the Lisbon close time. */
	sessionNoteEarly: string;
	/** "%m" is the market. */
	sessionNoteEarlyNoTime: string;
	analysisLabel: string;
	norviqRead: string;
	whyItMatters: string;
	catalysts: string;
	beforeOpen: string;
	during: string;
	afterClose: string;
	untimed: string;
	/** "%s" is the company's symbol. */
	earningsTitle: string;
	/** A catalyst's day: "%w" weekday, "%d" day of the month, "%m" month. */
	shortDate: string;
	/** Monday first. */
	weekdaysShort: string[];
	/** January first. */
	monthsShort: string[];
	/** The close edition's movers block, rendered to HTML on the server. */
	moversTitle: string;
	/** "%t" is the Lisbon time of the newest mover quote. */
	moversAsOf: string;
	gainers: string;
	losers: string;
	company: string;
	price: string;
	/** "%s" is the headline of the story the move is linked to. */
	catalystRef: string;
	catalystUnconfirmed: string;
	/** Narrative story categories by the backend's key. */
	categories: Record<string, string>;
	/** Catalyst titles by the backend's key. */
	catalystTitles: Record<string, string>;
	/** Display names by catalog symbol. */
	names: Record<string, string>;
	/** Market names by the backend's market key. */
	markets: Record<string, string>;
	/** Why a quote or series is missing, by the backend's reason key. */
	missingReasons: Record<string, string>;
	/** What a bare missing key (no colon) names, by the backend's key. */
	missingKeys: Record<string, string>;
}

const en: EditionStrings = {
	marketIntelligence: 'Market Intelligence',
	theOpen: 'The Open',
	theClose: 'The Close',
	previousEdition: 'Previous edition',
	latestEdition: 'Latest edition',
	moreBriefs: 'More market briefs',
	home: 'Norviq home',
	dashboard: 'Dashboard',
	signIn: 'Sign in',
	signUp: 'Sign up',
	published: 'Published',
	marketDataAsOf: 'Market data as of',
	lisbonTime: '(Lisbon time)',
	edition: 'Edition',
	revision: 'Revision',
	limitedSources: 'Limited sources',
	marketsAtAGlance: 'Markets at a glance',
	glanceNote: 'Moves from the previous close. Times are Lisbon time.',
	marketPerformance: 'Market performance',
	chartTitleClose: 'US session, from the previous close',
	chartTitleOpen: 'Overnight and early trading, from the previous close',
	showChartData: 'Show chart data',
	time: 'Time',
	leadStory: 'Lead story',
	developmentsClose: 'Market-moving developments',
	developmentsOpen: 'Also this morning',
	source: 'Source',
	whatToWatch: 'What to watch',
	earningsToday: 'Earnings today',
	context: 'Context',
	acrossAssetClasses: 'Across asset classes',
	instrument: 'Instrument',
	level: 'Level',
	change: 'Change',
	rates: 'Rates',
	commodities: 'Commodities',
	asia: 'Asia',
	intradayChart: 'intraday chart',
	quote: 'quote',
	sourcesAndMethodology: 'Sources and methodology',
	citedSources: 'Cited sources',
	marketData: 'Market data',
	marketDataMethod:
		'Index levels and moves are computed by Norviq from Yahoo Finance quotes at publication time. Quotes may be delayed.',
	howWritten: 'How this edition is written',
	howWrittenBody:
		'An AI model writes the text from those numbers and from recent news. A sentence that uses news names its source. Levels, prices and percentages in a sentence without a source were checked against the figures the model was given (market data, headlines and earnings), and sentences that failed the check were removed. The check does not prove a sentence true, only that its figures were in the data.',
	howProduced: 'How this edition was produced',
	stageWrite: 'Writing',
	stageTranslate: 'Translation',
	outcomeOk: 'ok',
	outcomeFailed: 'failed',
	provWebSearches: 'Web searches: %d',
	provDuration: 'Total time: %s s',
	provDropped: 'Sentences removed by the number check: %d',
	provUntranslated: 'Items removed in translation: %d',
	provOmitted: 'Analysis lines removed: %d',
	sourceUnverified: 'not matched to a search result',
	analysisNote:
		"Passages labelled “Analysis · AI-generated” are the model's synthesis of these figures and of recent news. They are not investment advice.",
	degradedBody:
		'Web sources were unavailable for this edition, so it was written from in-house data only.',
	notAvailable: 'Not available in this edition',
	legacyNote: 'This edition predates detailed market data, so it shows only the published levels.',
	disclaimer: 'AI-written from market data. Not financial advice.',
	shareThisEdition: 'Share this edition',
	ctaTitle: 'Follow the markets with Norviq',
	ctaBody:
		'The brief is on your Norviq dashboard every weekday morning and evening, next to your portfolio.',
	ctaButton: 'Create free account',
	terms: 'Terms',
	privacy: 'Privacy',
	exportOpen: 'Export & share',
	exportTitle: 'Export this edition',
	exportSocial: 'Social',
	exportStory: 'Story',
	exportPdf: 'PDF report',
	exportLink: 'Link',
	exportDownload: 'Download',
	exportShare: 'Share',
	exportOpenPdf: 'Open PDF',
	exportPages: '%d pages',
	exportOnePage: '1 page',
	exportCopyLink: 'Copy link',
	exportCopied: 'Copied',
	exportUnavailable: 'This export is unavailable right now. Try again shortly.',
	exportClose: 'Close',
	exportSocialAlt: 'Social image of this edition, 1080 × 1350',
	exportStoryAlt: 'Story image of this edition, 1080 × 1920',
	exportLinkAlt: 'Link preview image, 1200 × 630',
	sessionClosed: 'Market closed',
	sessionEarlyClose: 'Early close',
	dayRange: 'Day',
	yearRange: '52-wk',
	srDayRange: 'day range',
	srYearRange: '52-week range',
	srTo: 'to',
	currencies: 'Currencies',
	volatility: 'Volatility',
	crypto: 'Crypto',
	curve5s10s: 'US 5s10s curve',
	sessionNoteClosed: '%m closed today: %n',
	sessionNoteEarly: '%m closes early, at %t (Lisbon time)',
	sessionNoteEarlyNoTime: '%m closes early today',
	analysisLabel: 'Analysis · AI-generated',
	norviqRead: 'Norviq read',
	whyItMatters: 'Why it matters',
	catalysts: 'Catalysts',
	beforeOpen: 'Before the open',
	during: 'During the session',
	afterClose: 'After the close',
	untimed: 'Time not fixed',
	earningsTitle: '%s earnings',
	shortDate: '%w %d %m',
	weekdaysShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
	monthsShort: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
	moversTitle: 'Large-cap movers',
	moversAsOf: 'US · as of %t (Lisbon time)',
	gainers: 'Gainers',
	losers: 'Losers',
	company: 'Company',
	price: 'Price',
	catalystRef: 'catalyst: “%s”',
	catalystUnconfirmed: 'catalyst unconfirmed',
	categories: {
		equities: 'Equities',
		rates_macro: 'Rates & macro',
		cross_asset: 'Cross-asset',
		policy: 'Policy'
	},
	catalystTitles: {
		us_cpi: 'US CPI',
		fomc: 'Fed rate decision (FOMC)',
		ecb: 'ECB rate decision',
		hicp_flash: 'Euro-area inflation flash (HICP)',
		boj: 'Bank of Japan rate decision',
		japan_cpi: 'Japan CPI',
		china_cpi: 'China CPI'
	},
	names: {
		'^GDAXI': 'DAX',
		'^FCHI': 'CAC 40',
		'^STOXX50E': 'Euro Stoxx 50',
		'NQ=F': 'Nasdaq 100 futures',
		'ES=F': 'S&P 500 futures',
		'^NDX': 'Nasdaq 100',
		'^GSPC': 'S&P 500',
		'^DJI': 'Dow Jones',
		'^N225': 'Nikkei 225',
		'^HSI': 'Hang Seng',
		'BZ=F': 'Brent crude',
		'^TNX': 'US 10-year Treasury yield',
		'DX-Y.NYB': 'US dollar index',
		'EURUSD=X': 'EUR/USD',
		'USDJPY=X': 'USD/JPY',
		'CL=F': 'WTI crude',
		'GC=F': 'Gold',
		'HG=F': 'Copper',
		'^VIX': 'VIX',
		'BTC-USD': 'Bitcoin',
		'^KS11': 'KOSPI',
		'000300.SS': 'CSI 300',
		'^TWII': 'Taiex',
		'^FVX': 'US 5-year yield'
	},
	markets: {
		nyse: 'NYSE',
		sifma: 'US bond market',
		xetra: 'Xetra',
		euronext_paris: 'Euronext Paris',
		jpx: 'Tokyo Stock Exchange',
		hkex: 'Hong Kong Stock Exchange'
	},
	missingReasons: {
		holiday: 'market holiday',
		pre_open: 'not yet open',
		previous_session: 'previous session only',
		no_bars: 'no intraday data',
		unavailable: 'provider unavailable'
	},
	missingKeys: {
		movers: 'Large-cap movers'
	}
};

const pt: EditionStrings = {
	marketIntelligence: 'Market Intelligence',
	theOpen: 'A Abertura',
	theClose: 'O Fecho',
	previousEdition: 'Edição anterior',
	latestEdition: 'Edição mais recente',
	moreBriefs: 'Mais resumos de mercado',
	home: 'Página inicial do Norviq',
	dashboard: 'Painel',
	signIn: 'Entrar',
	signUp: 'Inscrever-se',
	published: 'Publicado',
	marketDataAsOf: 'Dados de mercado às',
	lisbonTime: '(hora de Lisboa)',
	edition: 'Edição',
	revision: 'Revisão',
	limitedSources: 'Fontes limitadas',
	marketsAtAGlance: 'Mercados num relance',
	glanceNote: 'Variações face ao fecho anterior. Horas de Lisboa.',
	marketPerformance: 'Desempenho do mercado',
	chartTitleClose: 'Sessão americana, face ao fecho anterior',
	chartTitleOpen: 'Negociação noturna e início da sessão, face ao fecho anterior',
	showChartData: 'Mostrar dados do gráfico',
	time: 'Hora',
	leadStory: 'Destaque',
	developmentsClose: 'O que mexeu com os mercados',
	developmentsOpen: 'Também esta manhã',
	source: 'Fonte',
	whatToWatch: 'A acompanhar',
	earningsToday: 'Resultados hoje',
	context: 'Contexto',
	acrossAssetClasses: 'Entre classes de ativos',
	instrument: 'Instrumento',
	level: 'Nível',
	change: 'Variação',
	rates: 'Taxas de juro',
	commodities: 'Matérias-primas',
	asia: 'Ásia',
	intradayChart: 'gráfico intradiário',
	quote: 'cotação',
	sourcesAndMethodology: 'Fontes e metodologia',
	citedSources: 'Fontes citadas',
	marketData: 'Dados de mercado',
	marketDataMethod:
		'Os níveis e as variações dos índices são calculados pelo Norviq a partir das cotações da Yahoo Finance no momento da publicação. As cotações podem ter atraso.',
	howWritten: 'Como esta edição é escrita',
	howWrittenBody:
		'Um modelo de IA escreve o texto a partir desses números e de notícias recentes. Uma frase que usa notícias indica a fonte. Níveis, preços e percentagens numa frase sem fonte foram verificados com os números dados ao modelo (dados de mercado, títulos de notícias e resultados), e as frases que falharam a verificação foram removidas. A verificação não prova que a frase é verdadeira, apenas que os seus números estavam nos dados.',
	howProduced: 'Como esta edição foi produzida',
	stageWrite: 'Redação',
	stageTranslate: 'Tradução',
	outcomeOk: 'ok',
	outcomeFailed: 'falhou',
	provWebSearches: 'Pesquisas na web: %d',
	provDuration: 'Tempo total: %s s',
	provDropped: 'Frases removidas pela verificação de números: %d',
	provUntranslated: 'Itens removidos na tradução: %d',
	provOmitted: 'Linhas de análise removidas: %d',
	sourceUnverified: 'sem correspondência nos resultados de pesquisa',
	analysisNote:
		'As passagens marcadas como “Análise · gerada por IA” são uma síntese do modelo a partir destes números e de notícias recentes. Não constituem aconselhamento de investimento.',
	degradedBody:
		'As fontes web não estavam disponíveis para esta edição, por isso foi escrita apenas com dados internos.',
	notAvailable: 'Indisponível nesta edição',
	legacyNote:
		'Esta edição é anterior aos dados de mercado detalhados, por isso mostra apenas os níveis publicados.',
	disclaimer:
		'Escrito por IA a partir de dados de mercado. Não constitui aconselhamento financeiro.',
	shareThisEdition: 'Partilhar esta edição',
	ctaTitle: 'Acompanhe os mercados com o Norviq',
	ctaBody:
		'O resumo está no seu painel do Norviq todas as manhãs e noites dos dias úteis, ao lado da sua carteira.',
	ctaButton: 'Criar conta gratuita',
	terms: 'Termos',
	privacy: 'Privacidade',
	exportOpen: 'Exportar e partilhar',
	exportTitle: 'Exportar esta edição',
	exportSocial: 'Redes sociais',
	exportStory: 'Story',
	exportPdf: 'Relatório PDF',
	exportLink: 'Link',
	exportDownload: 'Transferir',
	exportShare: 'Partilhar',
	exportOpenPdf: 'Abrir PDF',
	exportPages: '%d páginas',
	exportOnePage: '1 página',
	exportCopyLink: 'Copiar link',
	exportCopied: 'Copiado',
	exportUnavailable:
		'Esta exportação não está disponível de momento. Tente novamente dentro de instantes.',
	exportClose: 'Fechar',
	exportSocialAlt: 'Imagem para redes sociais desta edição, 1080 × 1350',
	exportStoryAlt: 'Imagem vertical (story) desta edição, 1080 × 1920',
	exportLinkAlt: 'Imagem de pré-visualização do link, 1200 × 630',
	sessionClosed: 'Mercado fechado',
	sessionEarlyClose: 'Fecho antecipado',
	dayRange: 'Dia',
	yearRange: '52 sem.',
	srDayRange: 'intervalo do dia',
	srYearRange: 'intervalo de 52 semanas',
	srTo: 'a',
	currencies: 'Moedas',
	volatility: 'Volatilidade',
	crypto: 'Cripto',
	curve5s10s: 'Curva 5s10s dos EUA',
	sessionNoteClosed: '%m: sem sessão hoje (%n)',
	sessionNoteEarly: '%m fecha mais cedo, às %t (hora de Lisboa)',
	sessionNoteEarlyNoTime: '%m fecha mais cedo hoje',
	analysisLabel: 'Análise · gerada por IA',
	norviqRead: 'Leitura Norviq',
	whyItMatters: 'Porque importa',
	catalysts: 'Agenda',
	beforeOpen: 'Antes da abertura',
	during: 'Durante a sessão',
	afterClose: 'Após o fecho',
	untimed: 'Hora por confirmar',
	earningsTitle: 'Resultados de %s',
	shortDate: '%w, %d %m',
	weekdaysShort: ['seg.', 'ter.', 'qua.', 'qui.', 'sex.', 'sáb.', 'dom.'],
	monthsShort: [
		'jan.',
		'fev.',
		'mar.',
		'abr.',
		'mai.',
		'jun.',
		'jul.',
		'ago.',
		'set.',
		'out.',
		'nov.',
		'dez.'
	],
	moversTitle: 'Maiores variações (grandes empresas)',
	moversAsOf: 'EUA · às %t (hora de Lisboa)',
	gainers: 'Em alta',
	losers: 'Em queda',
	company: 'Empresa',
	price: 'Preço',
	catalystRef: 'catalisador: “%s”',
	catalystUnconfirmed: 'catalisador por confirmar',
	categories: {
		equities: 'Ações',
		rates_macro: 'Taxas e macro',
		cross_asset: 'Multiativos',
		policy: 'Política'
	},
	catalystTitles: {
		us_cpi: 'IPC dos EUA',
		fomc: 'Decisão de taxas da Fed (FOMC)',
		ecb: 'Decisão de taxas do BCE',
		hicp_flash: 'Estimativa rápida da inflação na zona euro (IHPC)',
		boj: 'Decisão de taxas do Banco do Japão',
		japan_cpi: 'IPC do Japão',
		china_cpi: 'IPC da China'
	},
	names: {
		...en.names,
		'NQ=F': 'Futuros do Nasdaq 100',
		'ES=F': 'Futuros do S&P 500',
		'BZ=F': 'Petróleo Brent',
		'^TNX': 'Yield do Tesouro dos EUA a 10 anos',
		'DX-Y.NYB': 'Índice do dólar',
		'CL=F': 'Crude WTI',
		'GC=F': 'Ouro',
		'HG=F': 'Cobre',
		'^FVX': 'Yield a 5 anos dos EUA'
	},
	markets: {
		...en.markets,
		sifma: 'Mercado obrigacionista dos EUA',
		jpx: 'Bolsa de Tóquio',
		hkex: 'Bolsa de Hong Kong'
	},
	missingReasons: {
		holiday: 'feriado no mercado',
		pre_open: 'ainda não abriu',
		previous_session: 'só a sessão anterior',
		no_bars: 'sem dados intradiários',
		unavailable: 'fornecedor indisponível'
	},
	missingKeys: {
		movers: 'Maiores variações (grandes empresas)'
	}
};

export function editionStrings(lang: string): EditionStrings {
	return lang === 'pt-PT' ? pt : en;
}

/**
 * The strings only map.ts and format.ts read, on the server: lookup tables,
 * placeholder templates and the spoken range words. The page data leaves
 * them out, since everything it carries is serialized into the HTML.
 */
const SERVER_ONLY = [
	'markets',
	'missingReasons',
	'missingKeys',
	'categories',
	'catalystTitles',
	'names',
	'weekdaysShort',
	'monthsShort',
	'shortDate',
	'sessionNoteClosed',
	'sessionNoteEarly',
	'sessionNoteEarlyNoTime',
	'earningsTitle',
	'provWebSearches',
	'provDuration',
	'provDropped',
	'provUntranslated',
	'provOmitted',
	'srDayRange',
	'srYearRange',
	'srTo',
	'moversTitle',
	'moversAsOf',
	'gainers',
	'losers',
	'company',
	'price',
	'catalystRef',
	'catalystUnconfirmed'
] as const satisfies readonly (keyof EditionStrings)[];

/** The strings the page's components render. */
export type PageLabels = Omit<EditionStrings, (typeof SERVER_ONLY)[number]>;

export function pageLabels(str: EditionStrings): PageLabels {
	const skip = new Set<string>(SERVER_ONLY);
	return Object.fromEntries(Object.entries(str).filter(([k]) => !skip.has(k))) as PageLabels;
}
