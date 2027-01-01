// The pages of the community, settings and assistant group, with invented data.
import * as f from './community';
import Boards from '../../../routes/(app)/boards/+page.svelte';
import Board from '../../../routes/(app)/boards/[slug]/+page.svelte';
import Activity from '../../../routes/(app)/boards/activity/+page.svelte';
import Admin from '../../../routes/(app)/admin/community/+page.svelte';
import GroupsHome from '#lib/features/social/groups/HomeView.svelte';
import Discover from '../../../routes/(app)/groups/discover/+page.svelte';
import Preview from '../../../routes/(app)/groups/[groupID]/+page.svelte';
import GroupSettings from '../../../routes/(app)/groups/[groupID]/settings/+page.svelte';
import PostPage from '#lib/features/social/boards/PostPage.svelte';
import Friends from '../../../routes/(app)/friends/+page.svelte';
import Profile from '../../../routes/(app)/friends/u/[userId]/+page.svelte';
import Leaderboard from '../../../routes/(app)/friends/leaderboard/+page.svelte';
import Notifications from '../../../routes/(app)/notifications/+page.svelte';
import Export from '../../../routes/(app)/settings/export/+page.svelte';
import Banks from '../../../routes/(app)/settings/banks/+page.svelte';
import Integrations from '../../../routes/(app)/settings/integrations/+page.svelte';
import NewsTicker from '../../../routes/(app)/settings/news-ticker/+page.svelte';
import Badges from '../../../routes/(app)/settings/badges/+page.svelte';
import Achievements from '../../../routes/(app)/achievements/+page.svelte';
import Submit from '../../../routes/(app)/boards/[slug]/submit/+page.svelte';
import Appearance from '../../../routes/(app)/settings/appearance/+page.svelte';
import Invite from '../../../routes/(app)/friends/invite/+page.svelte';
import EditProfile from '../../../routes/(app)/settings/profile/+page.svelte';
import ApiAccess from '../../../routes/(app)/settings/api-access/+page.svelte';
import About from '../../../routes/(app)/settings/about/+page.svelte';

import SearchResults from '#lib/features/social/friends/SearchResults.svelte';
import XCallback from '../../../routes/(app)/friends/x/callback/+page.svelte';
import FacebookCallback from '../../../routes/(app)/friends/facebook/callback/+page.svelte';
import GroupChat from '#lib/features/social/groups/GroupChat.svelte';

export const pages = {
	connectable: [ApiAccess, { data: f.connectable, form: null }],
	banksReview: [Banks, { data: f.banksReview }],
	tokenList: [ApiAccess, { data: f.tokenList, form: null }],
	linked: [Integrations, { data: f.linked, form: null }],
	linking: [Integrations, { data: f.linking, form: null }],
	shortRequests: [Friends, { data: f.shortRequests }],
	shortInvitation: [GroupsHome, f.shortInvitation],
	profileFriends: [Profile, { data: f.profileOf('friends') }],
	profileRequested: [Profile, { data: f.profileOf('outgoing_pending') }],
	profileAsks: [Profile, { data: f.profileOf('incoming_pending') }],
	profileNew: [Profile, { data: f.profileOf('none') }],
	search: [SearchResults, f.search],
	xCallback: [XCallback, { data: f.xMatches }],
	facebookCallback: [FacebookCallback, { data: f.facebookMatches }],
	chat: [GroupChat, f.chat],
	boards: [Boards, { data: f.boards, form: null }],
	board: [Board, { data: f.boardDetail }],
	activity: [Activity, { data: f.activity }],
	post: [PostPage, f.postPage],
	admin: [Admin, { data: f.admin, form: null }],
	groups: [GroupsHome, f.groupsHome],
	discover: [Discover, { data: f.discover }],
	preview: [Preview, { data: f.preview }],
	groupSettings: [GroupSettings, { data: f.groupSettings }],
	friends: [Friends, { data: f.friends }],
	profile: [Profile, { data: f.profile }],
	leaderboard: [Leaderboard, { data: f.leaderboard }],
	notifications: [Notifications, { data: f.notifications }],
	export: [Export, { data: f.exports, form: null }],
	banks: [Banks, { data: f.banks }],
	integrations: [Integrations, { data: f.integrations, form: null }],
	newsTicker: [NewsTicker, { data: f.feeds, form: null }],
	badges: [Badges, { data: f.badges }],
	achievements: [Achievements, { data: f.achievements }],
	about: [About, {}],
	exportEmpty: [Export, { data: { ...f.exports, exports: [] }, form: null }],
	newToken: [ApiAccess, { data: f.apiAccess, form: null }],
	editProfile: [EditProfile, { data: f.editProfile, form: null }],
	invite: [Invite, { data: f.invite }],
	submit: [Submit, { data: f.submit, form: null }],
	appearance: [Appearance, {}]
} as unknown as Record<string, [never, never]>;
