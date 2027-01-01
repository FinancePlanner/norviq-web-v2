// Invented data for the community, settings and assistant page specs. Long
// unbroken names are on purpose: they must stay inside their cards.
export const LONG = 'Supercalifragilisticexpialidocious_dividend_investor_2027';

const viewer = {
	isAdmin: true,
	canWrite: true,
	mutedUntil: '',
	needsSetup: false,
	needsUsername: false,
	username: 'ana'
};
const board = (slug: string, name: string) => ({
	slug,
	name,
	description: 'One post every day about a stock, an ETF or the week in markets.',
	creator: 'ana',
	postCount: 74,
	lastActivity: '6h'
});
const post = (id: string, title: string) => ({
	id,
	boardSlug: 'daily',
	kind: 'ask',
	title,
	url: '',
	domain: '',
	tags: ['etf', 'dividends'],
	author: 'norviq',
	age: '6h',
	score: 3,
	voted: true,
	comments: 4,
	newComments: 2,
	participants: 3,
	views: 12,
	canDelete: true,
	aiGenerated: false
});
const posts = [post('p1', 'What do you hold for income?'), post('p2', LONG), post('p3', 'Third')];

export const boards = {
	viewer,
	unread: 3,
	notice: '',
	daily: posts[0],
	boards: [board('daily', 'Daily'), board('long', LONG)],
	next: ''
};
export const boardDetail = {
	viewer,
	board: board('daily', 'Daily'),
	sort: 'new',
	kind: 'ask',
	tag: 'etf',
	notice: '',
	backURL: '/boards/daily',
	posts,
	next: ''
};
export const activity = {
	notice: '',
	rows: [
		{
			kind: 'reply',
			actor: LONG,
			title: 'What do you hold for income?',
			excerpt: 'Mostly a dividend ETF.',
			link: '/boards/daily/p/p1',
			age: '2h',
			unread: true
		},
		{
			kind: 'reply',
			actor: LONG,
			title: 'What do you hold for income?',
			excerpt: 'Mostly a dividend ETF.',
			link: '/boards/daily/p/p1',
			age: '2h',
			unread: false
		},
		{
			kind: 'reply',
			actor: LONG,
			title: 'What do you hold for income?',
			excerpt: 'Mostly a dividend ETF.',
			link: '/boards/daily/p/p1',
			age: '2h',
			unread: true
		}
	],
	next: '',
	replyPush: true,
	upvotePush: false
};
export const submit = { viewer, board: board('daily', 'Daily'), kindOptions: [] };
export const postPage = {
	viewer,
	post: posts[0],
	body: `A long link without spaces: https://example.com/${LONG}${LONG}`,
	comments: [
		{
			id: 'c1',
			author: 'norviq',
			age: '1h',
			body: LONG,
			depth: 0,
			deleted: false,
			canDelete: true,
			canReply: true
		}
	],
	notice: '',
	errorText: '',
	backURL: '/boards/daily/p/p1'
};
export const admin = {
	notice: '',
	username: '',
	reports: [
		{
			id: 'r1',
			reason: 'Spam',
			reporter: 'ana',
			created: '2h',
			author: LONG,
			excerpt: LONG,
			note: LONG,
			link: '/boards/daily/p/p1',
			isComment: false,
			commentID: '',
			postID: 'p1'
		}
	],
	sanctions: [
		{
			id: 's1',
			username: LONG,
			kind: 'mute',
			expires: 'until 3 Jan',
			reason: 'Spam',
			created: '2h',
			active: true
		}
	]
};

const group = (id: string, name: string) => ({
	id,
	name,
	description: 'Income first.',
	emoji: '',
	ticker: 'SCHD',
	topic: 'etf',
	public: true,
	members: 12,
	href: `/groups/${id}`,
	preview: 'See you on Friday.',
	activity: '2h',
	unread: 3,
	muted: true,
	member: false
});
export const groupsHome = {
	groups: [group('g1', 'Income club'), group('g2', LONG)],
	invitations: [{ id: 'i1', group: group('g3', LONG), inviter: 'rui' }],
	canDiscover: true,
	notice: '',
	error: ''
};
export const discover = { query: '', results: groupsHome.groups, next: '', error: '' };
export const preview = { group: group('g2', LONG), owner: 'rui', error: '' };
export const groupSettings = {
	group: group('g1', 'Income club'),
	form: {
		name: 'Income club',
		description: 'Income first.',
		emoji: '',
		topic: 'etf',
		ticker: 'SCHD',
		visibility: 'private'
	},
	chatHref: '/groups/g1',
	role: 'owner',
	pushEnabled: true,
	canEdit: true,
	canInvite: true,
	canModerate: true,
	canChannels: true,
	canDelete: true,
	isOwner: true,
	members: [
		{ userId: 'u1', name: LONG, role: 'member', canManage: true, isOwner: false, self: false }
	],
	channels: [{ id: 'c1', name: 'general', href: '/groups/g1/c/c1', unread: 0, active: false }],
	links: [{ id: 'l1', url: `https://www.norviq.org/g/${LONG}`, uses: '2', expires: '3 Jan' }],
	friends: [{ id: 'u2', name: LONG }],
	publicAllowed: true,
	notice: '',
	error: ''
};

const user = (id: string, name: string) => ({ id, username: name, displayName: name });
export const friends = {
	notice: '',
	errorMessage: '',
	query: '',
	search: null,
	requests: {
		incoming: [{ id: 'r1', from: user('u1', LONG), to: user('me', 'ana'), createdAt: '' }],
		outgoing: [{ id: 'r2', from: user('me', 'ana'), to: user('u2', LONG), createdAt: '' }]
	},
	friends: [user('u3', 'rui'), user('u4', LONG)],
	xImport: true,
	facebookImport: true
};
export const profile = {
	profile: {
		user: { ...user('u3', 'rui'), friendshipStatus: 'friends' },
		xpLevel: 4,
		streakDays: 12,
		badgeCount: 7,
		joinedAt: '2026-10-29T10:00:00Z',
		showcase: []
	},
	notice: '',
	errorMessage: ''
};
export const leaderboard = {
	metric: 'return_pct',
	period: 'week',
	board: {
		entries: [
			{ rank: 1, user: user('u3', LONG), value: 12.5, isMe: false },
			{ rank: 2, user: user('me', 'ana'), value: 8, isMe: true }
		]
	},
	errorMessage: ''
};

export const notifications = {
	vm: {
		page: { items: [{}, {}], unreadCount: 2 },
		items: ['Upcoming earnings', LONG].map((title, i) => ({
			item: {
				id: `n${i}`,
				kind: 'earnings',
				title,
				body: 'AAPL reports earnings in 1 day.',
				readAt: null
			},
			webLink: '/portfolio'
		})),
		nextURL: '',
		error: ''
	}
};

export const exports = {
	exports: ['ready', 'pending'].map((status, i) => ({
		id: `e${i}`,
		type: 'holdings',
		format: 'CSV',
		status,
		createdAt: '29 Oct 2026, 10:00',
		expiresAt: '5 Nov 2026',
		canDownload: status === 'ready'
	})),
	successMessage: '',
	errorMessage: ''
};
export const banks = {
	vm: {
		isPro: true,
		connections: [
			{
				id: 'b1',
				institution: LONG,
				statusLabel: 'Active',
				statusKind: 'active',
				accountsLine: '2 accounts',
				lastSynced: '2h'
			}
		],
		suggestions: [],
		errorMessage: '',
		successMessage: ''
	}
};
export const integrations = {
	vm: {
		successMessage: '',
		errorMessage: '',
		mcp: { needsPro: true, empty: true, scopes: [], agents: [], lastActivity: '' },
		telegram: { available: false },
		brokers: [{ label: LONG, provider: 'ibkr', status: 'Active' }],
		ibkr: { status: '', statusLabel: '', displayName: '', statusDetail: '' }
	}
};
export const feeds = {
	configured: true,
	enabled: true,
	feeds: [{ id: 'f1', title: LONG, url: `https://example.com/${LONG}` }],
	maxFeeds: 5,
	errorMessage: ''
};
export const badges = {
	vm: {
		hasLoadError: false,
		errorMessage: '',
		earnedTiers: 3,
		totalTiers: 12,
		progressPct: 25,
		badges: [1, 2, 3].map((i) => ({
			title: i === 1 ? LONG : 'First budget',
			description: 'Plan a month of spending.',
			tierLabel: 'Bronze',
			progressPct: 40,
			progressText: '2 / 5',
			unlocked: i === 1
		}))
	}
};
const card = (key: string, title: string) => ({
	key,
	title,
	description: 'Plan a month of spending.',
	icon: 'badge-check',
	state: 'earned',
	tiers: [],
	showProgress: false,
	current: 1,
	target: 1,
	pinned: false,
	canPin: true,
	pinItem: `${key}|`,
	formItems: []
});
export const achievements = {
	vm: {
		notice: '',
		errorMessage: '',
		loadFailed: false,
		summary: { unlocked: 2, total: 9, hiddenRemaining: 1 },
		showcase: [],
		sections: [
			{ key: 'plan', title: 'Planning', cards: [card('a', LONG), card('b', 'Second month')] }
		]
	}
};

export const invite = {
	link: {
		url: `https://www.norviq.org/i/${LONG}`,
		code: 'ABC123',
		expiresAt: '2027-01-08T10:00:00Z'
	},
	errorMessage: ''
};
export const editProfile = {
	vm: {
		username: LONG,
		email: 'ana@example.com',
		successMessage: '',
		errorMessage: '',
		connectedAccounts: [
			{ provider: 'apple', label: 'Apple', connected: false, email: '' },
			{ provider: 'google', label: 'Google', connected: false, email: '' }
		],
		connectedAccountsError: ''
	}
};
export const apiAccess = {
	isPro: true,
	newToken: 'example-value-not-a-real-token',
	tokens: [],
	mcpEndpoint: '',
	availableScopes: [],
	activeClient: '',
	clients: [],
	verifyTokenID: '',
	verify: null,
	successMessage: '',
	errorMessage: ''
};

export const banksReview = {
	vm: {
		...banks.vm,
		suggestions: [
			{
				id: 't1',
				title: LONG,
				amount: '€1,234.56',
				date: '29 Oct 2026',
				pending: true,
				possibleDuplicate: true
			}
		]
	}
};
export const tokenList = {
	...apiAccess,
	newToken: '',
	tokens: [
		{
			id: 'k1',
			name: LONG,
			scopes: ['portfolio:read', 'expenses:read'],
			created: '29 Oct 2026',
			expires: 'Never',
			lastUsed: '2h'
		}
	]
};
const telegram = {
	available: true,
	connected: false,
	botUsername: 'example_bot',
	connectedAt: '29 Oct 2026',
	lastSeenAt: '',
	code: '',
	codeExpiresIn: '',
	deepLink: '',
	alerts: [],
	loadError: false
};
export const linked = {
	vm: {
		...integrations.vm,
		ibkr: {
			status: 'connected',
			statusLabel: 'Connected',
			displayName: LONG,
			statusDetail: 'Last synced today.'
		},
		telegram: {
			...telegram,
			connected: true,
			alerts: [{ kind: 'price', label: 'Price alerts', enabled: true, quietHours: '22:00-08:00' }]
		}
	}
};
export const linking = { vm: { ...integrations.vm, telegram } };

export const shortRequests = {
	...friends,
	requests: {
		incoming: [{ id: 'r1', from: user('u1', 'rui'), to: user('me', 'ana'), createdAt: '' }],
		outgoing: []
	}
};
export const shortInvitation = {
	...groupsHome,
	invitations: [{ id: 'i1', group: group('g3', 'Income'), inviter: 'rui' }]
};
export const profileOf = (friendshipStatus: string) => ({
	...profile,
	profile: { ...profile.profile, user: { ...profile.profile.user, friendshipStatus } }
});
export const search = {
	vm: {
		query: 'su',
		errorMessage: '',
		users: ['none', 'incoming_pending'].map((friendshipStatus, i) => ({
			...user(`s${i}`, LONG),
			friendshipStatus
		}))
	}
};
export const xMatches = {
	matches: { matches: [{ user: user('u4', LONG) }], totalFollowingScanned: 40 },
	errorMessage: ''
};
export const facebookMatches = {
	matches: { matches: [{ user: user('u4', LONG) }], friendsGranted: 40 },
	errorMessage: ''
};
export const chat = {
	vm: {
		groupId: 'g1',
		groupName: LONG,
		emoji: '',
		ticker: 'SCHD',
		channelId: 'c1',
		channels: [{ id: 'c1', name: 'general', href: '/groups/g1/c/c1', unread: 2, active: true }],
		canInvite: true,
		canManage: true,
		channelName: 'general',
		channelTopic: LONG,
		rail: [
			{ id: 'g1', name: LONG, emoji: '', href: '/groups/g1', unread: 2, muted: false, active: true }
		],
		invitations: 1,
		messages: [
			{
				id: 'm1',
				seq: 1,
				clientId: 'x1',
				author: LONG,
				initial: 'S',
				time: '10:00',
				stamp: '2026-10-29T10:00:00Z',
				segments: [{ text: LONG }],
				deleted: false,
				continued: false,
				dayLabel: '29 Oct',
				newDivider: false,
				own: false,
				canDelete: true,
				canReport: true
			}
		],
		oldestSeq: 1,
		lastSeq: 1,
		hasMoreBefore: false,
		canPost: true,
		canModerate: true,
		postBlocked: '',
		notice: '',
		error: ''
	}
};
export const connectable = {
	...apiAccess,
	newToken: '',
	mcpEndpoint: 'https://example.com/mcp',
	activeClient: 'claude',
	clients: [
		{
			id: 'claude',
			label: 'Claude',
			note: '',
			promptSnippet: 'Add the example server.',
			cliSnippet: '',
			configSnippet: '',
			installerSnippet: '',
			hint: ''
		}
	]
};
