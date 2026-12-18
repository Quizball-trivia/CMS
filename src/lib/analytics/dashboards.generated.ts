// GENERATED from the PostHog dashboard export by docs/analytics-replace-posthog/gen_registry.py — do not edit by hand.
import type { DashboardDef } from './types';

export const DASHBOARDS: DashboardDef[] = [
 {
  "slug": "quizball-overview",
  "posthogId": 1650458,
  "name": "Quizball Overview",
  "description": "Per-user game stats: match length, accuracy, win rate, accuracy by difficulty, penalties, daily challenges. The single big-picture dashboard.",
  "tags": [
   "game",
   "overview"
  ],
  "pinned": false,
  "createdAt": "2026-05-31T12:59:39.776831Z",
  "tiles": [
   {
    "kind": "insight",
    "id": "8967832",
    "name": "Avg Match Length (sec)",
    "description": "Average match duration in seconds (duration_sec). vs previous 30d.",
    "layout": null,
    "display": "number",
    "seriesHint": [
     "Avg Match Length (sec)"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967839",
    "name": "Avg Match Length Trend (sec)",
    "description": "Average match duration in seconds (duration_sec) per week.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "Avg Match Length (sec)"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967841",
    "name": "Avg Correct Answers per Match",
    "description": "Average correct_answers per match (overall, not per user).",
    "layout": null,
    "display": "number",
    "seriesHint": [
     "Avg correct / match"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967842",
    "name": "Avg Wrong Answers per Match",
    "description": "Average wrong answers per match = avg(questions_answered) - avg(correct_answers).",
    "layout": null,
    "display": "number",
    "seriesHint": [
     "Avg questions / match",
     "Avg correct / match"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967843",
    "name": "Overall Win Rate (%)",
    "description": "Overall win rate across all matches = wins / all matches * 100.",
    "layout": null,
    "display": "number",
    "seriesHint": [
     "Wins",
     "All matches"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967844",
    "name": "Answer Accuracy by Difficulty (%)",
    "description": "Correct-answer rate per difficulty: correct / total per difficulty bucket.",
    "layout": null,
    "display": "bar",
    "seriesHint": [
     "Correct",
     "All answers"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967845",
    "name": "Answer Accuracy by Category (%)",
    "description": "Correct-answer rate per question category: correct / total per category.",
    "layout": null,
    "display": "bar",
    "seriesHint": [
     "Correct",
     "All answers"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967846",
    "name": "Avg Match Accuracy (%)",
    "description": "Average per-match accuracy property across all matches.",
    "layout": null,
    "display": "number",
    "seriesHint": [
     "Avg accuracy / match"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967847",
    "name": "% of Matches Going to Penalties",
    "description": "Share of matches that reached a penalty shootout (penalty_goals_for + penalty_goals_against > 0). Overall.",
    "layout": null,
    "display": "number",
    "seriesHint": [
     "% matches to penalties"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967848",
    "name": "Daily Challenges Completed (total)",
    "description": "Total daily-challenge completions over time.",
    "layout": null,
    "display": "bar",
    "seriesHint": [
     "Daily challenges completed"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967849",
    "name": "Avg Questions Answered per Match",
    "description": "Average questions_answered per match_completed.",
    "layout": null,
    "display": "number",
    "seriesHint": [
     "Avg questions / match"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967850",
    "name": "Avg Penalty Shootouts per Day",
    "description": "Number of matches per day that went to penalties (penalty goals > 0).",
    "layout": null,
    "display": "bar",
    "seriesHint": [
     "Penalty-shootout matches"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967860",
    "name": "Avg Match Length (sec) — big number",
    "description": "Average match duration in seconds across all matches, vs previous 30d.",
    "layout": null,
    "display": "number",
    "seriesHint": [
     "Avg match length (sec)"
    ],
    "needs": "web"
   }
  ]
 },
 {
  "slug": "quizball-funnels-and-acquisition",
  "posthogId": 1650459,
  "name": "Quizball Funnels & Acquisition",
  "description": "Signup/onboarding funnel, matchmaking funnel, and acquisition (signup method, UTM sources).",
  "tags": [
   "game",
   "acquisition",
   "funnel"
  ],
  "pinned": false,
  "createdAt": "2026-05-31T12:59:40.283814Z",
  "tiles": [
   {
    "kind": "text",
    "id": "text-8321338",
    "body": "### 📖 How to read signup metrics (events explained)\n\n**The trap:** `signup_started` / `auth_started` fire on every **button tap** — that's *intent*, not a signup. It includes logins, re-taps, and existing users. Do **not** read it as 'new users'.\n\n**Real signup today** = a new user who reaches **`onboarding_completed`** (only new users see onboarding).\n\n- **Auth Intent by Method** = taps (denominator only)\n- **Signup Success by Method** = the real Google-vs-Facebook conversion (the OAuth gap) ✅ use this\n- **Signup Success by Browser** = 'Facebook Mobile' (in-app webview) ≈ 2% — the root cause of the FB collapse\n\n**Coming soon:** a server-side `account_created` event (fires once per real account, carries `method`). Once it ships these charts repoint to it and become exact. Spec: `docs/analytics-account-created-spec.md`.",
    "layout": {
     "x": 0,
     "y": 0,
     "w": 12,
     "h": 3
    }
   },
   {
    "kind": "insight",
    "id": "8967851",
    "name": "Onboarding Funnel: Auth → Onboarding → First Match",
    "description": "Auth intent (auth_started) → onboarding_completed → first match_completed. Step 1 uses auth_started (honest intent) not signup_started. Big drop step1→2 = OAuth failures before account exists. TODO: insert account_created as step 2 once server event ships.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "Auth started (tapped button)",
     "Onboarding completed (real new user)",
     "First match completed"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967867",
    "name": "Matchmaking Funnel: Started → Found → Match → Completed",
    "description": "matchmaking_started → matchmaking_human_found → match_started → match_completed.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "Matchmaking started",
     "Opponent found",
     "Match started",
     "Match completed"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967868",
    "name": "Real Signups Over Time (onboarded users)",
    "description": "Real new users = distinct users who completed onboarding (onboarding_completed). NOT signup_started, which is a button-tap intent event (fires 2-3x per user, includes logins). Switched 2026-06-01.",
    "layout": null,
    "display": "bar",
    "seriesHint": [
     "Real signups (onboarded)"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967869",
    "name": "Auth Intent by Method (taps — NOT signups)",
    "description": "⚠️ INTENT, not signups. Distinct users who TAPPED each auth button (google/fb/email). Fires on every tap, includes logins + re-taps. Use as the funnel DENOMINATOR only. Real signups = 'Signup Success by Method'. TODO: repoint to account_created (server-side) once it ships.",
    "layout": null,
    "display": "pie",
    "seriesHint": [
     "Users (by method)"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967870",
    "name": "Acquisition by channel (first-touch, real signups)",
    "description": "Real signups (onboarding_completed, 30d) by COMBINED first-touch attribution: initial utm_source when present (catches TikTok/IG in-app arrivals whose referrer is stripped), else initial referring domain (catches YouTube/Google organic, which carry no UTM). Replaced UTM-only version 2026-09-05 — it filed 660 Google-organic and 74 YouTube signups under 'None'.",
    "layout": null,
    "display": "hbar",
    "x": "channel",
    "y": [
     {
      "column": "signups",
      "label": "Signups",
      "color": "#1d4aff"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967871",
    "name": "Friend Invite Funnel: Sent → Accepted",
    "description": "friend_lobby_invite_sent → friend_lobby_invite_accepted.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "Invite sent",
     "Invite accepted"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "9131495",
    "name": "Signup Success by Method (Google vs Facebook) — the OAuth gap",
    "description": "REAL signups by method: auth intent (auth_started) vs users who reached onboarding_completed, last 30d. Method attributed from first auth_started. Exposes the Google-vs-Facebook OAuth success gap (in-app-browser failures). This is the honest replacement for the old signup_started counts. Repoint to account_created once the server event ships.",
    "layout": null,
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "9131502",
    "name": "Signup Success by Browser — in-app browser trap",
    "description": "Auth success rate by browser, last 30d. 'Facebook Mobile' = the Facebook/Instagram in-app webview where OAuth physically can't complete (~2% success vs 30-70% in real browsers). This is the ROOT CAUSE of the Facebook signup collapse. Fix = detect FBAN/FBAV/Instagram UA and break out to system browser.",
    "layout": null,
    "display": "table",
    "needs": "web"
   }
  ]
 },
 {
  "slug": "quizball-engagement-and-retention",
  "posthogId": 1650460,
  "name": "Quizball Engagement & Retention",
  "description": "DAU/WAU, retention, stickiness, daily-challenge participation, mode popularity, level-ups.",
  "tags": [
   "game",
   "retention",
   "engagement"
  ],
  "pinned": false,
  "createdAt": "2026-05-31T12:59:41.760305Z",
  "tiles": [
   {
    "kind": "insight",
    "id": "8967872",
    "name": "DAU / WAU (match_completed)",
    "description": "Daily and weekly active players based on match_completed.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "DAU",
     "WAU"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967873",
    "name": "Player Retention (weekly)",
    "description": "Weekly retention: do players who complete a match return in following weeks?",
    "layout": null,
    "display": "retention",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967874",
    "name": "Player Stickiness (days active / week)",
    "description": "How many days per week players complete matches.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "Players"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967875",
    "name": "Most Popular Game Modes",
    "description": "mode_selected broken down by mode.",
    "layout": null,
    "display": "pie",
    "seriesHint": [
     "Mode selections"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967876",
    "name": "Daily Challenge Participation",
    "description": "Unique players starting daily challenges per day.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "DC players",
     "DC completers"
    ],
    "needs": "web"
   }
  ]
 },
 {
  "slug": "quizball-monetization",
  "posthogId": 1650461,
  "name": "Quizball Monetization",
  "description": "Store funnel, purchases, revenue (cost), top items, purchase cancellations.",
  "tags": [
   "game",
   "monetization",
   "store"
  ],
  "pinned": false,
  "createdAt": "2026-05-31T12:59:42.365397Z",
  "tiles": [
   {
    "kind": "insight",
    "id": "8967877",
    "name": "Store Funnel: Viewed → Modal → Purchased",
    "description": "store_viewed → purchase_modal_opened → item_purchased.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "Store viewed",
     "Purchase modal opened",
     "Item purchased"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967884",
    "name": "Revenue / Coins Spent (sum cost)",
    "description": "Sum of item_purchased.cost over time.",
    "layout": null,
    "display": "bar",
    "seriesHint": [
     "Total cost spent"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967885",
    "name": "Purchases Over Time",
    "description": "Daily item_purchased count + unique buyers.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "Purchases",
     "Unique buyers"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967886",
    "name": "Top Purchased Items",
    "description": "item_purchased broken down by item_name.",
    "layout": null,
    "display": "hbar",
    "seriesHint": [
     "Purchases"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967888",
    "name": "Purchase Cancellation Rate",
    "description": "purchase_cancelled vs item_purchased.",
    "layout": null,
    "display": "bar",
    "seriesHint": [
     "Purchased",
     "Cancelled"
    ],
    "y": [
     {
      "column": "purchased",
      "label": "Purchased"
     },
     {
      "column": "cancelled",
      "label": "Cancelled"
     }
    ],
    "needs": "web"
   }
  ]
 },
 {
  "slug": "quizball-reliability",
  "posthogId": 1650462,
  "name": "Quizball Reliability",
  "description": "API errors, match disconnects, forfeits, socket reconnects, exceptions.",
  "tags": [
   "game",
   "health",
   "reliability"
  ],
  "pinned": false,
  "createdAt": "2026-05-31T12:59:42.870232Z",
  "tiles": [
   {
    "kind": "insight",
    "id": "8967889",
    "name": "API Errors Over Time",
    "description": "Total api_error events per day.",
    "layout": null,
    "display": "bar",
    "seriesHint": [
     "API errors"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967892",
    "name": "API Errors by Endpoint",
    "description": "api_error broken down by endpoint (top offenders).",
    "layout": null,
    "display": "hbar",
    "seriesHint": [
     "API errors"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967893",
    "name": "Match Disconnects & Forfeits",
    "description": "match_disconnected and match_forfeit per day.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "Disconnects",
     "Forfeits"
    ],
    "y": [
     {
      "column": "disconnects",
      "label": "Disconnects"
     },
     {
      "column": "forfeits",
      "label": "Forfeits"
     },
     {
      "column": "tic_tac_toe_forfeits",
      "label": "Tic Tac Toe forfeits"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967894",
    "name": "Socket Reconnects",
    "description": "socket_reconnected per day — connection stability.",
    "layout": null,
    "display": "bar",
    "seriesHint": [
     "Socket reconnects"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8967895",
    "name": "Disconnect Rate (% of matches)",
    "description": "match_disconnected / match_started * 100.",
    "layout": null,
    "display": "number",
    "seriesHint": [
     "Disconnects",
     "Matches started"
    ],
    "needs": "web"
   }
  ]
 },
 {
  "slug": "player-engagement-and-session-stats",
  "posthogId": 1651773,
  "name": "Player Engagement & Session Stats",
  "description": "Real-player engagement: session lengths, recurrence, games played, and top-15 leaderboards. Excludes 5 internal team accounts. Last 30 days. Built from session-gap SQL (30-min inactivity = new session).",
  "tags": [],
  "pinned": false,
  "createdAt": "2026-06-01T00:45:33.673054Z",
  "tiles": [
   {
    "kind": "insight",
    "id": "8975519",
    "name": "Top 15 — Avg session length (real players)",
    "description": "",
    "layout": null,
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8975523",
    "name": "Top 15 — Total play time + games (real players)",
    "description": "",
    "layout": null,
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8975536",
    "name": "Top 15 — Recurring users / days active (real players)",
    "description": "",
    "layout": null,
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8975543",
    "name": "Top 15 — Games played (real players)",
    "description": "",
    "layout": null,
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8975544",
    "name": "Platform Averages — real players (30d)",
    "description": "",
    "layout": null,
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "8975553",
    "name": "Engagement over time — players, matches, dailies (30d)",
    "description": "⚠️ NOTE: 'Matches started' and 'Matches completed' series here count RAW events — both players fire the event per match, so numbers are ~1.7x the actual unique match count. For accurate unique match counts use the 'Unique Matches per Day (distinct match_id)' insight on this dashboard.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "$pageview",
     "match_started",
     "match_completed",
     "daily_challenge_completed"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "9051490",
    "name": "Unique Matches per Day (distinct match_id)",
    "description": "Counts distinct match_id values from match_started and match_completed — one match counted once regardless of how many players fire the event. Internal team excluded. Replaces raw event-count metrics which over-counted by ~2x.",
    "layout": null,
    "display": "line",
    "x": "day",
    "y": [
     {
      "column": "unique_matches_started",
      "label": "Matches started (unique)"
     },
     {
      "column": "unique_matches_completed",
      "label": "Matches completed (unique)"
     }
    ],
    "needs": "web"
   }
  ]
 },
 {
  "slug": "active-users",
  "posthogId": 1711580,
  "name": "Active Users",
  "description": "All-platform users and player activity. Original layout restored, with a compact mobile app users table below Players (last 7 days). Mobile accounts are included in the shared totals; platform activity is not added to signup counts.",
  "tags": [],
  "pinned": true,
  "createdAt": "2026-06-14T16:11:51.011838Z",
  "tiles": [
   {
    "kind": "insight",
    "id": "12142642",
    "name": "Active players — DAU / WAU / MAU (all vs members)",
    "description": "Distinct PostHog identities, deduplicated across web, Android and iOS. Excludes marked tests/emulators. Guests are installation/browser estimates, not unique humans; historical cold-start resets inflate them. Member status uses event-time labels.",
    "layout": {
     "x": 0,
     "y": 0,
     "w": 6,
     "h": 5
    },
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11916540",
    "name": "Total registered users — production database",
    "description": "Registered accounts in the production database (latest snapshot) plus every Freecroco player.",
    "layout": {
     "x": 6,
     "y": 0,
     "w": 6,
     "h": 5
    },
    "display": "number",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "9305438",
    "name": "Players today — including guests",
    "description": "Distinct people who started any game today (Georgia time): members, guests and Freecroco players.",
    "layout": {
     "x": 0,
     "y": 5,
     "w": 6,
     "h": 5
    },
    "display": "number",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "9305431",
    "name": "New users per day — Quizball + Freecroco = total",
    "description": "New users per Georgia day. Stacked: Quizball signups (blue) + new Freecroco players (red); the line is the total.",
    "layout": {
     "x": 6,
     "y": 5,
     "w": 6,
     "h": 5
    },
    "display": "stackedBar",
    "x": "day",
    "y": [
     {
      "column": "quizball_signups",
      "label": "Quizball signups",
      "color": "#1d4aff"
     },
     {
      "column": "freecroco",
      "label": "New Freecroco players",
      "color": "#e5484d"
     },
     {
      "column": "new_accounts",
      "label": "Total new users",
      "color": "#111111",
      "type": "line"
     },
     {
      "column": "table_derby",
      "label": "Table Derby",
      "color": "#8e4ec6"
     }
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "9305410",
    "name": "Daily active players — including guests vs members only",
    "description": "Distinct PostHog identities, deduplicated across web, Android and iOS. Excludes marked tests/emulators. Guests are installation/browser estimates, not unique humans; historical cold-start resets inflate them. Member status uses event-time labels.",
    "layout": {
     "x": 0,
     "y": 10,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "x": "day",
    "y": [
     {
      "column": "including_guests",
      "label": "Including guests",
      "color": "#1d4aff"
     },
     {
      "column": "members_only",
      "label": "Members only",
      "color": "#30a46c"
     },
     {
      "column": "freecroco",
      "label": "Freecroco players",
      "color": "#e5484d"
     },
     {
      "column": "table_derby",
      "label": "Table Derby",
      "color": "#8e4ec6"
     }
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "9305439",
    "name": "Players (last 7 days) — including guests",
    "description": "Distinct PostHog identities, deduplicated across web, Android and iOS. Excludes marked tests/emulators. Guests are installation/browser estimates, not unique humans; historical cold-start resets inflate them. Member status uses event-time labels.",
    "layout": {
     "x": 6,
     "y": 10,
     "w": 6,
     "h": 5
    },
    "display": "number",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12142671",
    "name": "Weekly active players — including guests vs members only",
    "description": "Distinct PostHog identities, deduplicated across web, Android and iOS. Excludes marked tests/emulators. Guests are installation/browser estimates, not unique humans; historical cold-start resets inflate them. Member status uses event-time labels.",
    "layout": {
     "x": 0,
     "y": 15,
     "w": 6,
     "h": 5
    },
    "display": "line",
    "x": "week_start",
    "y": [
     {
      "column": "including_guests",
      "label": "Including guests",
      "color": "#1d4aff"
     },
     {
      "column": "members_only",
      "label": "Members only",
      "color": "#30a46c"
     },
     {
      "column": "freecroco",
      "label": "Freecroco players",
      "color": "#e5484d"
     }
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12056494",
    "name": "Daily players — guests, members and unknown",
    "description": "Distinct PostHog identities, deduplicated across web, Android and iOS. Excludes marked tests/emulators. Guests are installation/browser estimates, not unique humans; historical cold-start resets inflate them. Member status uses event-time labels.",
    "layout": {
     "x": 0,
     "y": 20,
     "w": 6,
     "h": 5
    },
    "display": "line",
    "x": "day",
    "y": [
     {
      "column": "players"
     }
    ],
    "breakdown": "access",
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "text",
    "id": "text-14520608",
    "body": "### Store downloads · snapshot checked 30 Oct\n\n| Store | Latest 7 reported days | October report |\n| --- | ---: | ---: |\n| Google Play · first-time device installs | **56** · 20–26 Oct | **146** · 2–26 Oct |\n| App Store | Awaiting public release | Waiting for review |\n\n**iOS public users:** unavailable until release. Prerelease iOS history is excluded from the activity cards.\n\nGoogle Play requested 2–29 Oct; available data ends 26 Oct. All Play tracks; production-only split unavailable. This snapshot is not live-linked.\n\nGoogle Play report · App Store Connect",
    "layout": {
     "x": 6,
     "y": 21,
     "w": 6,
     "h": 4
    }
   },
   {
    "kind": "insight",
    "id": "12056496",
    "name": "Players by game — last 7 days",
    "description": "Distinct PostHog identities, deduplicated across web, Android and iOS. Excludes marked tests/emulators. Guests are installation/browser estimates, not unique humans; historical cold-start resets inflate them. Member status uses event-time labels.",
    "layout": {
     "x": 0,
     "y": 25,
     "w": 6,
     "h": 5
    },
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12056495",
    "name": "Players by access — last 7 days",
    "description": "Distinct PostHog identities, deduplicated across web, Android and iOS. Excludes marked tests/emulators. Guests are installation/browser estimates, not unique humans; historical cold-start resets inflate them. Member status uses event-time labels.",
    "layout": {
     "x": 6,
     "y": 25,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "x": "access",
    "y": [
     {
      "column": "players"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "9305411",
    "name": "Daily active members · web + Android + iOS",
    "description": "Daily active accounts (members + Freecroco players) across web, Android, iOS and Freecroco, Georgia time.",
    "layout": {
     "x": 0,
     "y": 30,
     "w": 6,
     "h": 5
    },
    "display": "line",
    "x": "day",
    "y": [
     {
      "column": "active_users",
      "label": "Active users",
      "color": "#30a46c"
     },
     {
      "column": "freecroco",
      "label": "of which Freecroco",
      "color": "#e5484d"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "10167161",
    "name": "Monthly active players — including guests vs members only",
    "description": "Distinct PostHog identities, deduplicated across web, Android and iOS. Excludes marked tests/emulators. Guests are installation/browser estimates, not unique humans; historical cold-start resets inflate them. Member status uses event-time labels.",
    "layout": {
     "x": 6,
     "y": 30,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "x": "month",
    "y": [
     {
      "column": "including_guests",
      "label": "Including guests",
      "color": "#1d4aff"
     },
     {
      "column": "members_only",
      "label": "Members only",
      "color": "#30a46c"
     },
     {
      "column": "freecroco",
      "label": "Freecroco players",
      "color": "#e5484d"
     }
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12056497",
    "name": "ორშაბათობა — players per show night",
    "description": "Each ორშაბათობა live show, newest first: how many people joined and how many actually played (answered a question), how many were new to the show or came back, and how many made a Quizball account that week. The upcoming show counts sign-ups so far; the last row counts each person once.",
    "layout": {
     "x": 6,
     "y": 35,
     "w": 6,
     "h": 5
    },
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12293251",
    "name": "Total users — registered + guests (played)",
    "description": "Registered accounts + guests who played (latest snapshot) plus every Freecroco player.",
    "layout": {
     "x": 6,
     "y": 40,
     "w": 6,
     "h": 5
    },
    "display": "number",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "14026119",
    "name": "New users today & yesterday — Quizball / Freecroco / total",
    "description": "New users per Georgia day: Quizball signups, new Freecroco players, and the total.",
    "layout": null,
    "display": "table",
    "needs": "web"
   }
  ]
 },
 {
  "slug": "football-quiz-seo-campaign-production",
  "posthogId": 1915701,
  "name": "Football Quiz — SEO Campaign (Production)",
  "description": "Production free-quiz acquisition. Quiz-first funnel follows matched people in order across seven days; it is NOT an exact conversion-ID/quiz-attempt join. Backend per-quiz account attribution began 2026-09-04; older zeros are not no-conversion evidence. Signup tab views are not all auth-panel opens. Asia/Tbilisi. Definitions corrected 2026-09-05.",
  "tags": [
   "football-quiz",
   "seo",
   "production"
  ],
  "pinned": true,
  "createdAt": "2026-07-28T07:34:55.139493Z",
  "tiles": [
   {
    "kind": "insight",
    "id": "10963142",
    "name": "Quiz completion to account — matched people",
    "description": "Replaces flawed earliest-event SQL join. Ordered seven-day person funnel, production/test filters. Each person counted once; may span quizzes or sessions, NOT exact quiz-attempt attribution. Header signup before completion intentionally excluded. Recent cohorts immature.",
    "layout": {
     "x": 0,
     "y": 0,
     "w": 6,
     "h": 5
    },
    "display": "funnel",
    "steps": [
     "campaign_quiz_page_view",
     "quiz_start",
     "quiz_complete",
     "signup_click",
     "auth_started",
     "account_created",
     "onboarding_completed",
     "match_started"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "10962832",
    "name": "Production hub → quiz click-through",
    "description": "Ordered production funnel from tracked football-quiz hub view to a quiz-card click. Reporting starts immediately after the automated launch verification.",
    "layout": {
     "x": 6,
     "y": 0,
     "w": 6,
     "h": 5
    },
    "display": "funnel",
    "steps": [
     "Hub viewed",
     "Quiz card clicked"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "10512460",
    "name": "Visual campaign engagement funnel — production (30 days)",
    "description": "Readable person-based engagement funnel for production campaign quizzes. Uses host and quiz-type filters; signup conversion remains authoritative in the exact journey report.",
    "layout": {
     "x": 0,
     "y": 5,
     "w": 6,
     "h": 5
    },
    "display": "funnel",
    "steps": [
     "Quiz viewed",
     "Quiz started",
     "Quiz completed",
     "Signup clicked"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "10512461",
    "name": "Production campaign traffic by quiz",
    "description": "Daily production page views split by quiz slug. Excludes localhost and configured test accounts.",
    "layout": {
     "x": 6,
     "y": 5,
     "w": 6,
     "h": 5
    },
    "display": "line",
    "seriesHint": [
     "Production page views"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "10512493",
    "name": "Production quiz completions by quiz",
    "description": "Production campaign quiz completions split by quiz slug. Average score is deliberately reported in a separate panel.",
    "layout": {
     "x": 0,
     "y": 10,
     "w": 6,
     "h": 5
    },
    "display": "stackedBar",
    "seriesHint": [
     "Production completions"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "10962827",
    "name": "Production average quiz score by quiz",
    "description": "Average score percentage for completed production campaign quizzes, split by quiz. Kept separate from completion volume.",
    "layout": {
     "x": 6,
     "y": 10,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "seriesHint": [
     "Average score %"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "10512492",
    "name": "Production signup clicks by CTA placement",
    "description": "Production campaign signup clicks split by CTA placement. Excludes localhost and configured test accounts.",
    "layout": {
     "x": 0,
     "y": 15,
     "w": 6,
     "h": 5
    },
    "display": "stackedBar",
    "seriesHint": [
     "Production signup clicks"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "10962828",
    "name": "Production campaign accounts created by quiz",
    "description": "Authoritative accounts created with campaign attribution (source=campaign_quiz + quiz_slug + campaign_conversion_id). STRUCTURALLY ZERO before backend PR #626 (2026-09-04): auth routes dropped the attribution header, so no account could carry these properties. Trust this tile only from the PR's prod deploy onward.",
    "layout": {
     "x": 6,
     "y": 15,
     "w": 6,
     "h": 5
    },
    "display": "stackedBar",
    "seriesHint": [
     "Accounts created"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "10962829",
    "name": "Production campaign traffic by referrer",
    "description": "Production quiz page views split by referring domain. Direct traffic appears as an empty or direct value.",
    "layout": {
     "x": 0,
     "y": 20,
     "w": 6,
     "h": 5
    },
    "display": "stackedBar",
    "seriesHint": [
     "Page views"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "10962830",
    "name": "Production campaign traffic by device",
    "description": "Production quiz page views split by device type.",
    "layout": {
     "x": 6,
     "y": 20,
     "w": 6,
     "h": 5
    },
    "display": "stackedBar",
    "seriesHint": [
     "Page views"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "10962831",
    "name": "Production campaign traffic by country",
    "description": "Production quiz page views by geolocated country.",
    "layout": {
     "x": 0,
     "y": 25,
     "w": 6,
     "h": 5
    },
    "display": "worldMap",
    "seriesHint": [
     "Page views"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11456298",
    "name": "AI referral visitors — production",
    "description": "Unique visitors arriving from AI search or AI assistants, split by referring domain. Production quizball.io only; 90-day rolling view; test accounts excluded.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "$pageview"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11456299",
    "name": "AI referral → account funnel — production",
    "description": "Ordered 90-day funnel from AI-referred quizball.io pageview through quiz start, completion, signup page, authentication and account creation. Test accounts excluded.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "AI landing",
     "Quiz started",
     "Quiz completed",
     "Signup reached",
     "Authentication started",
     "Account created"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11456300",
    "name": "Site-wide traffic by category (crawler visibility) — ALL of quizball.io",
    "description": "ALL production quizball.io pageviews by traffic category — NOT scoped to campaign pages (campaign quiz pages get ~130 views/30d; this counts the whole site, ~225k/90d). Crawler counts are structurally near-zero here: most crawlers never execute analytics JS. Google Search Console is the authority on crawl/index status.",
    "layout": null,
    "display": "table",
    "seriesHint": [
     "$pageview"
    ],
    "legend": true,
    "needs": "web"
   }
  ]
 },
 {
  "slug": "monitoring-and-alerts",
  "posthogId": 2034021,
  "name": "Monitoring & Alerts",
  "description": "Health monitoring: error spikes (hourly alerts) and activity floors (daily alerts). Each insight has an attached alert emailing an internal account.",
  "tags": [],
  "pinned": false,
  "createdAt": "2026-08-26T07:44:51.004931Z",
  "tiles": [
   {
    "kind": "insight",
    "id": "11349677",
    "name": "MON: Users hitting API errors per hour",
    "description": "UNIQUE USERS with api_error per hour (was raw events: two users produced 46 events, 2026-09-08). Threshold sized for breadth - many users erroring at once = real incident; one user's retry loop is not.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "api_error"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11349679",
    "name": "MON: Users with socket failures per hour",
    "description": "Monitoring: UNIQUE USERS with socket_connection_failed per hour. Alert fires above 40 users/hour (7d peak is 18). Switched from raw event counts 2026-08-28: a single client's reconnect retry-storm (1,205 events in 10 min) tripped the old 600-events threshold.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "socket_connection_failed"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11349681",
    "name": "MON: Users failing mobile verification per hour",
    "description": "UNIQUE USERS with mobile_verification_failed per hour (was raw events: one user mashing retry 29x in 52s paged the on-call, 2026-09-08). Threshold >5 users/hr = a real breakage; a single stuck user stays quiet.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "mobile_verification_failed"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11349682",
    "name": "MON: Matches started per day",
    "description": "Monitoring: match_started per day. Alert fires below 300/day (14-day minimum was 718) — indicates matchmaking or game start is broken.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "match_started"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11349684",
    "name": "MON: Accounts created per day",
    "description": "Monitoring: account_created per day. Alert fires below 3/day (14-day minimum was 9) — indicates signup/registration is broken.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "account_created"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11349685",
    "name": "MON: Daily challenges completed per day",
    "description": "Monitoring: daily_challenge_completed per day. Alert fires below 100/day (14-day minimum was 261) — indicates daily challenge flow is broken.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "daily_challenge_completed"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11414954",
    "name": "MON: Users hitting existing_session queue block per day",
    "description": "Monitoring: UNIQUE USERS hitting ranked_queue_join_ignored reason=existing_session per day (was raw events — retry spam inflated it ~5x; 2026-09-02 audit: blocks are transient, mostly the ranked pairing race, users recover in seconds-minutes). Baseline 3-15 users/day. Alert >25 users/day = something new is actually stranding people.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "ranked_queue_join_ignored"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691818",
    "name": "MON: Freecroco score deliveries that gave up, per hour",
    "description": "Monitoring: score events that never reached Freecroco after all retries (partner_score_delivery_failed, production Freecroco). Should always be 0. Alert fires on any value above 0: a player's score is missing on Freecroco's side and needs a resend from the CMS Deliveries tab.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "partner_score_delivery_failed"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12692213",
    "name": "MON: Freecroco server calls we refused, per hour",
    "description": "Monitoring: calls from Freecroco's servers that we refused for a wrong address (ip_not_allowed), a wrong key (unknown_key) or an invalid body (invalid_request). Production Freecroco. Each one is a player who could not open Quizball. Alert fires above 5 per hour.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "partner_request_refused"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12692222",
    "name": "MON: Freecroco requests we failed, per hour",
    "description": "Monitoring: Freecroco requests (their server or their players) that we answered with a server error (internal_error) or as temporarily unavailable (maintenance). Production Freecroco. Alert fires above 3 per hour.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "partner_request_refused"
    ],
    "needs": "web"
   }
  ]
 },
 {
  "slug": "seo-daily-command-center-production",
  "posthogId": 2047320,
  "name": "SEO Daily Command Center — Production",
  "description": "Owner-level daily view for quizball.io organic acquisition and on-site outcomes. Human Google organic data begins 2026-08-19; Spanish launch baseline 2026-08-29. Dates use Asia/Tbilisi (project timezone since 2026-09-02). Excludes configured test accounts, bots, AI agents and automation from human KPIs. Ad blockers drop an estimated 10-15% of client events (verified vs DB match counts) — absolute counts run low; DB and the daily email are authoritative for totals. Search Console impressions/clicks/CTR/position remain external until synced.",
  "tags": [
   "daily",
   "seo",
   "production",
   "organic-growth"
  ],
  "pinned": false,
  "createdAt": "2026-08-30T09:45:40.976254Z",
  "tiles": [
   {
    "kind": "insight",
    "id": "11459126",
    "name": "Google organic traffic — daily production",
    "description": "Google-organic production traffic. NOTE: the pageview series over-counts — $search_engine persists across a session's pageviews in the SPA, so one organic visit with N page transitions counts N times. Trust 'Organic unique visitors' (dau); use pageviews only for trend shape.",
    "layout": {
     "x": 0,
     "y": 0,
     "w": 6,
     "h": 5
    },
    "display": "line",
    "seriesHint": [
     "Organic pageviews",
     "Organic unique visitors"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11459207",
    "name": "Signup stages — raw daily production totals",
    "description": "Independent raw event totals, not a conversion funnel: campaign CTA clicks; signup-tab views; all auth attempts including returning logins; authoritative production accounts. General auth-panel exposure is new instrumentation and will have no predeployment history.",
    "layout": {
     "x": 6,
     "y": 0,
     "w": 6,
     "h": 5
    },
    "display": "line",
    "seriesHint": [
     "Campaign CTA clicks",
     "Signup tab views (not all panels)",
     "Auth attempts (new + returning)",
     "Accounts created"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11459208",
    "name": "Signup-tab visitors → account — historical coverage",
    "description": "Seven-day ordered person funnel. signup_page_view means signup TAB shown, not every auth panel. Authentication allows all tabs because Google can create a new account from signin. account_created is backend prod only. This historical funnel omits visitors who never saw signup tab; use overall organic conversion for acquisition. Do not compare this denominator to future auth_panel_shown coverage.",
    "layout": {
     "x": 0,
     "y": 5,
     "w": 6,
     "h": 5
    },
    "display": "funnel",
    "steps": [
     "Signup tab viewed (historical coverage)",
     "Authentication attempted — any tab",
     "Account created"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11459131",
    "name": "Google organic → free quiz → signup CTA → account",
    "description": "Quiz-first acquisition: finds QuizBall on Google, starts a free campaign quiz, clicks a campaign signup CTA, creates a new production account within seven days. No signup-tab requirement. Person-level journey may span sessions/quizzes; not exact per-quiz attribution. Compare separately with overall organic acquisition; recent cohorts immature.",
    "layout": {
     "x": 6,
     "y": 5,
     "w": 6,
     "h": 5
    },
    "display": "funnel",
    "steps": [
     "Google organic visit",
     "Free SEO quiz started",
     "Campaign signup CTA clicked",
     "New account"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11459127",
    "name": "Organic visitors by URL language — daily",
    "description": "Daily human Google-organic visitors segmented by English, Spanish and Georgian URL paths. Zero Spanish traffic is valid until search acquisition begins.",
    "layout": {
     "x": 0,
     "y": 10,
     "w": 6,
     "h": 5
    },
    "display": "line",
    "seriesHint": [
     "English organic visitors",
     "Spanish organic visitors",
     "Georgian organic visitors"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11459130",
    "name": "Google organic visitors by country — 30 days",
    "description": "Human Google-organic visitors by geolocated country, useful for monitoring Georgia, UK, Spain, Mexico, Argentina and future Turkey growth.",
    "layout": {
     "x": 6,
     "y": 10,
     "w": 6,
     "h": 5
    },
    "display": "table",
    "seriesHint": [
     "Organic unique visitors"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11459128",
    "name": "Organic visitors across SEO pages — 30 days",
    "description": "Production human SEO page traffic/field metrics. Includes localized homepages, English/Georgian football-quiz and Spanish quiz-de-futbol hubs/details. Spanish filter corrected 2026-09-05. Homepage vitals require the new capture-policy deployment; absent historical values are not zero.",
    "layout": {
     "x": 0,
     "y": 15,
     "w": 6,
     "h": 5
    },
    "display": "table",
    "seriesHint": [
     "Organic visitors"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "10963142",
    "name": "Quiz completion to account — matched people",
    "description": "Replaces flawed earliest-event SQL join. Ordered seven-day person funnel, production/test filters. Each person counted once; may span quizzes or sessions, NOT exact quiz-attempt attribution. Header signup before completion intentionally excluded. Recent cohorts immature.",
    "layout": {
     "x": 6,
     "y": 15,
     "w": 6,
     "h": 5
    },
    "display": "funnel",
    "steps": [
     "campaign_quiz_page_view",
     "quiz_start",
     "quiz_complete",
     "signup_click",
     "auth_started",
     "account_created",
     "onboarding_completed",
     "match_started"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11459132",
    "name": "SEO pages p75 LCP by route — 14 days",
    "description": "Production human SEO page traffic/field metrics. Includes localized homepages, English/Georgian football-quiz and Spanish quiz-de-futbol hubs/details. Spanish filter corrected 2026-09-05. Homepage vitals require the new capture-policy deployment; absent historical values are not zero.",
    "layout": {
     "x": 0,
     "y": 20,
     "w": 6,
     "h": 5
    },
    "display": "table",
    "seriesHint": [
     "p75 LCP"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11459134",
    "name": "SEO pages p75 INP by route — 14 days",
    "description": "Production human SEO page traffic/field metrics. Includes localized homepages, English/Georgian football-quiz and Spanish quiz-de-futbol hubs/details. Spanish filter corrected 2026-09-05. Homepage vitals require the new capture-policy deployment; absent historical values are not zero.",
    "layout": {
     "x": 6,
     "y": 20,
     "w": 6,
     "h": 5
    },
    "display": "table",
    "seriesHint": [
     "p75 INP"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11459135",
    "name": "SEO pages p75 CLS by route — 14 days",
    "description": "Production human SEO page traffic/field metrics. Includes localized homepages, English/Georgian football-quiz and Spanish quiz-de-futbol hubs/details. Spanish filter corrected 2026-09-05. Homepage vitals require the new capture-policy deployment; absent historical values are not zero.",
    "layout": {
     "x": 0,
     "y": 25,
     "w": 6,
     "h": 5
    },
    "display": "table",
    "seriesHint": [
     "p75 CLS"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11459136",
    "name": "Production API 5xx errors by endpoint — 7 days",
    "description": "Human production API errors with status above 499, excluding expected authorization responses. Use this to catch failures blocking play or signup.",
    "layout": {
     "x": 6,
     "y": 25,
     "w": 6,
     "h": 5
    },
    "display": "table",
    "seriesHint": [
     "Server errors"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11456298",
    "name": "AI referral visitors — production",
    "description": "Unique visitors arriving from AI search or AI assistants, split by referring domain. Production quizball.io only; 90-day rolling view; test accounts excluded.",
    "layout": {
     "x": 0,
     "y": 30,
     "w": 6,
     "h": 5
    },
    "display": "line",
    "seriesHint": [
     "$pageview"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11456299",
    "name": "AI referral → account funnel — production",
    "description": "Ordered 90-day funnel from AI-referred quizball.io pageview through quiz start, completion, signup page, authentication and account creation. Test accounts excluded.",
    "layout": {
     "x": 6,
     "y": 30,
     "w": 6,
     "h": 5
    },
    "display": "funnel",
    "steps": [
     "AI landing",
     "Quiz started",
     "Quiz completed",
     "Signup reached",
     "Authentication started",
     "Account created"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11456300",
    "name": "Site-wide traffic by category (crawler visibility) — ALL of quizball.io",
    "description": "ALL production quizball.io pageviews by traffic category — NOT scoped to campaign pages (campaign quiz pages get ~130 views/30d; this counts the whole site, ~225k/90d). Crawler counts are structurally near-zero here: most crawlers never execute analytics JS. Google Search Console is the authority on crawl/index status.",
    "layout": {
     "x": 0,
     "y": 35,
     "w": 6,
     "h": 5
    },
    "display": "table",
    "seriesHint": [
     "$pageview"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "text",
    "id": "text-12405452",
    "body": "## Guest play → account (September games release, live 2026-09-20 17:01 Tbilisi)\nGuests can play Tic Tac Toe, Auction and daily samples without an account. These tiles follow the same person from a guest `game_view` to a server `account_created`. Ad blockers drop ~10-15% of client events; `guest_sessions.linked_user_id` in the production DB is the authoritative conversion count. Ranked/Grid/Auction `mode_id`s are the 'Play now' bot matches.",
    "layout": {
     "x": 0,
     "y": 40,
     "w": 12,
     "h": 1
    }
   },
   {
    "kind": "insight",
    "id": "11627699",
    "name": "Google organic → new account → match — overall",
    "description": "All Google organic entrants, including signup-before-play. Ordered person funnel with seven-day window: production human Google pageview → backend prod new account → observed browser match start. Test exclusions enabled. Recent cohorts remain immature; not proof of exclusive SEO causality.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "Google organic visit",
     "New account",
     "First observed match after signup"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12056321",
    "name": "Guest play → account funnel — production (30 days)",
    "description": "Guests who viewed a public game (access_type=guest) → started → finished → saw the sign-up panel → account_created (server). Same person, in order, within 7 days. Ad blockers drop ~10-15% of client events; DB guest_sessions.linked_user_id is authoritative for totals.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "Guest viewed a game",
     "Started playing",
     "Finished a game",
     "Saw sign-up panel",
     "Created account"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12056322",
    "name": "Guest play → account by game — production (30 days)",
    "description": "Which public game converts guests: view → start → finish → account_created, broken down by mode_id at the first step. Ranked/Grid/Auction guest samples are the 'Play now' bot matches.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "Guest viewed a game",
     "Started playing",
     "Finished a game",
     "Created account"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12056336",
    "name": "Guest visitors vs new accounts — daily production",
    "description": "Daily unique guests who viewed a public game (game_view, access_type=guest) next to daily new accounts (account_created, server). Ad blockers drop ~10-15% of client events; DB is authoritative for totals.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "Guests viewing games",
     "New accounts"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12056337",
    "name": "Guest → account conversion rate — daily production",
    "description": "New accounts ÷ unique guests who viewed a public game, per day (A = account_created unique persons, B = game_view guest unique persons). Person-level, not attributed to a specific game; noisy on low-volume days.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "New accounts",
     "Guests viewing games"
    ],
    "needs": "web"
   }
  ]
 },
 {
  "slug": "matches-and-game-modes",
  "posthogId": 2057257,
  "name": "Matches & Game Modes",
  "description": "Production game telemetry; test accounts excluded (2026-09-05 filter snapshot). Distinct match IDs, not player events. Includes FIFA Cards. Sep1–4 DB reconciliation before test exclusions: auction1118/1118, ranked2865/3167, friendly286/305, daily2193/2319. Backend match gaps need investigation; not browser blockers. Raw daily ratios are not matched conversion. Use DB for absolute totals.",
  "tags": [],
  "pinned": false,
  "createdAt": "2026-09-02T08:43:26.169872Z",
  "tiles": [
   {
    "kind": "insight",
    "id": "11542041",
    "name": "Matches per day by mode — excludes untracked forfeits",
    "description": "Production backend match_completed, distinct match_id, test exclusions. Reconciled Sep1–4: auction1118/1118; ranked2865/3167; friendly286/305. All 302 ranked and 19 friendly missing matches are forfeits; normal completion paths match. Not total completed games until server forfeit instrumentation is deployed. Browser match_forfeit is not equivalent to server-confirmed completion.",
    "layout": null,
    "display": "bar",
    "x": "day",
    "y": [
     {
      "column": "ranked",
      "label": "Ranked",
      "color": "#1d4aff"
     },
     {
      "column": "auction",
      "label": "Auction",
      "color": "#f7a501"
     },
     {
      "column": "friendly",
      "label": "Friendly",
      "color": "#30a46c"
     },
     {
      "column": "football_grid",
      "label": "Football Grid",
      "color": "#e5484d"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11542042",
    "name": "Matches per month by mode — excludes untracked forfeits",
    "description": "Production backend match_completed, distinct match_id, test exclusions. Reconciled Sep1–4: auction1118/1118; ranked2865/3167; friendly286/305. All 302 ranked and 19 friendly missing matches are forfeits; normal completion paths match. Not total completed games until server forfeit instrumentation is deployed. Browser match_forfeit is not equivalent to server-confirmed completion.",
    "layout": null,
    "display": "bar",
    "x": "month",
    "y": [
     {
      "column": "ranked",
      "label": "Ranked",
      "color": "#1d4aff"
     },
     {
      "column": "auction",
      "label": "Auction",
      "color": "#f7a501"
     },
     {
      "column": "friendly",
      "label": "Friendly",
      "color": "#30a46c"
     },
     {
      "column": "football_grid",
      "label": "Football Grid",
      "color": "#e5484d"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11542043",
    "name": "Matches by mode — today — excludes untracked forfeits",
    "description": "Production backend match_completed, distinct match_id, test exclusions. Reconciled Sep1–4: auction1118/1118; ranked2865/3167; friendly286/305. All 302 ranked and 19 friendly missing matches are forfeits; normal completion paths match. Not total completed games until server forfeit instrumentation is deployed. Browser match_forfeit is not equivalent to server-confirmed completion.",
    "layout": null,
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11542044",
    "name": "Matches by mode — last 7 days — excludes untracked forfeits",
    "description": "Production backend match_completed, distinct match_id, test exclusions. Reconciled Sep1–4: auction1118/1118; ranked2865/3167; friendly286/305. All 302 ranked and 19 friendly missing matches are forfeits; normal completion paths match. Not total completed games until server forfeit instrumentation is deployed. Browser match_forfeit is not equivalent to server-confirmed completion.",
    "layout": null,
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11542045",
    "name": "Daily challenges completed per day by type",
    "description": "Production only. Configured test-email exclusions snapshot 2026-09-05. Match totals deduplicate match_id. Daily counts are browser telemetry. Raw completion/start ratio is not matched-person conversion. Sep1–4 unfiltered DB reconciliation: auction1118/1118, ranked2865/3167, friendly286/305, daily2193/2319. Backend match gaps are not browser ad-blocking. Use database for absolute totals.",
    "layout": null,
    "display": "bar",
    "x": "day",
    "y": [
     {
      "column": "moneyDrop",
      "label": "Money Drop",
      "color": "#f7a501"
     },
     {
      "column": "countdown",
      "label": "Countdown",
      "color": "#1d4aff"
     },
     {
      "column": "trueFalse",
      "label": "True/False",
      "color": "#30a46c"
     },
     {
      "column": "careerPath",
      "label": "Career Path",
      "color": "#e5484d"
     },
     {
      "column": "imposter",
      "label": "Imposter",
      "color": "#8e4ec6"
     },
     {
      "column": "highLow",
      "label": "High/Low",
      "color": "#0e7490"
     },
     {
      "column": "fifaCards"
     },
     {
      "column": "statSniper",
      "label": "Stat Sniper"
     },
     {
      "column": "missingXi",
      "label": "Missing XI"
     },
     {
      "column": "passChain",
      "label": "Pass Chain"
     },
     {
      "column": "cardDetective",
      "label": "Card Detective"
     },
     {
      "column": "clues",
      "label": "Clues"
     },
     {
      "column": "footballLogic",
      "label": "Football Logic"
     },
     {
      "column": "putInOrder",
      "label": "Put in Order"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11542046",
    "name": "Daily challenge activity — raw counts, not conversion",
    "description": "Production browser events; configured test accounts excluded. Raw start/completion totals are NOT a matched-person funnel or database totals.",
    "layout": null,
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11542047",
    "name": "Daily challenges per month",
    "description": "Production only. Configured test-email exclusions snapshot 2026-09-05. Match totals deduplicate match_id. Daily counts are browser telemetry. Raw completion/start ratio is not matched-person conversion. Sep1–4 unfiltered DB reconciliation: auction1118/1118, ranked2865/3167, friendly286/305, daily2193/2319. Backend match gaps are not browser ad-blocking. Use database for absolute totals.",
    "layout": null,
    "display": "bar",
    "x": "month",
    "y": [
     {
      "column": "completions",
      "label": "Completions",
      "color": "#f7a501"
     },
     {
      "column": "unique_players",
      "label": "Unique players",
      "color": "#1d4aff"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "11542048",
    "name": "Friendly lobbies per day",
    "description": "Production only. Configured test-email exclusions snapshot 2026-09-05. Match totals deduplicate match_id. Daily counts are browser telemetry. Raw completion/start ratio is not matched-person conversion. Sep1–4 unfiltered DB reconciliation: auction1118/1118, ranked2865/3167, friendly286/305, daily2193/2319. Backend match gaps are not browser ad-blocking. Use database for absolute totals.",
    "layout": null,
    "display": "line",
    "x": "day",
    "y": [
     {
      "column": "lobbies_created",
      "label": "Lobbies created",
      "color": "#30a46c"
     },
     {
      "column": "lobbies_joined",
      "label": "Lobbies joined",
      "color": "#1d4aff"
     },
     {
      "column": "people_joining",
      "label": "People joining",
      "color": "#f7a501"
     }
    ],
    "needs": "web"
   }
  ]
 },
 {
  "slug": "guest-play-to-signup-to-member-journey",
  "posthogId": 2118067,
  "name": "Guest play → signup → member journey",
  "description": "Live tracking began 21 Sep 2026, about 17:33 Asia/Tbilisi. Production guest starts/completions and country delivery verified. Counts browser guest identities, not guaranteed unique humans; existing-member logins are separate from new signups. Historical missing links are unknown.",
  "tags": [
   "guest-conversion"
  ],
  "pinned": true,
  "createdAt": "2026-09-21T07:16:40.734451Z",
  "tiles": [
   {
    "kind": "text",
    "id": "text-12424137",
    "body": "## Live production tracking — 21 September 2026\nTracking is deployed. Production guest play and completion delivery was verified at approximately **17:33 Asia/Tbilisi**. Conversion charts fill as newly tracked guests sign up; historical missing links are **unknown, not zero**.\n\n**Definitions:** a guest is a browser guest identity that reported starting a game. Signup is a confirmed new member insert with that guest credential. Existing-account login is separate. No merging of wallets, balances or gameplay records.\n\nFunnels use **7 days**, over the last **30 days**, in **Asia/Tbilisi** time. Recent cohorts have not had their full conversion window. Countries reflect connection location at guest play, not citizenship. Multiple devices can represent the same person. Post-signup play follows the linked member when authenticated on the web. Signup on another device without the guest credential cannot be linked reliably.\n\nThe journey dataset is separate from ordinary PostHog person profiles. It includes browser-reported play, so anonymous automation/internal guests and release-verification plays may be included. Page browsing and mobile-app activity are not included in this flow yet.",
    "layout": {
     "x": 0,
     "y": 0,
     "w": 12,
     "h": 5
    }
   },
   {
    "kind": "insight",
    "id": "12068008",
    "name": "Guest players — daily",
    "description": "Live from 21 Sep 2026 ~17:33 Asia/Tbilisi. Counts guest browser journeys, not unique humans. Signup is confirmed by member insertion; existing logins are separate. Last 30 days; conversion window 7 days, recent cohorts incomplete. Country is connection location. Anonymous automation/internal verification may be included. Historical missing links are unknown; no inferred backfill.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "guest_play_started"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12068009",
    "name": "Guest players by country",
    "description": "Live from 21 Sep 2026 ~17:33 Asia/Tbilisi. Counts guest browser journeys, not unique humans. Signup is confirmed by member insertion; existing logins are separate. Last 30 days; conversion window 7 days, recent cohorts incomplete. Country is connection location. Anonymous automation/internal verification may be included. Historical missing links are unknown; no inferred backfill.",
    "layout": null,
    "display": "hbar",
    "seriesHint": [
     "guest_play_started"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12068010",
    "name": "Games guests play",
    "description": "Live from 21 Sep 2026 ~17:33 Asia/Tbilisi. Counts guest browser journeys, not unique humans. Signup is confirmed by member insertion; existing logins are separate. Last 30 days; conversion window 7 days, recent cohorts incomplete. Country is connection location. Anonymous automation/internal verification may be included. Historical missing links are unknown; no inferred backfill.",
    "layout": null,
    "display": "hbar",
    "seriesHint": [
     "guest_play_started"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12068011",
    "name": "Games played after signup",
    "description": "Live from 21 Sep 2026 ~17:33 Asia/Tbilisi. Counts guest browser journeys, not unique humans. Signup is confirmed by member insertion; existing logins are separate. Last 30 days; conversion window 7 days, recent cohorts incomplete. Country is connection location. Anonymous automation/internal verification may be included. Historical missing links are unknown; no inferred backfill.",
    "layout": null,
    "display": "hbar",
    "seriesHint": [
     "guest_member_play_started"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12068012",
    "name": "Existing members returning from guest play",
    "description": "Live from 21 Sep 2026 ~17:33 Asia/Tbilisi. Counts guest browser journeys, not unique humans. Signup is confirmed by member insertion; existing logins are separate. Last 30 days; conversion window 7 days, recent cohorts incomplete. Country is connection location. Anonymous automation/internal verification may be included. Historical missing links are unknown; no inferred backfill.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "guest_returning_member_linked"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12068021",
    "name": "Guest play → new signup (7-day conversion)",
    "description": "Live from 21 Sep 2026 ~17:33 Asia/Tbilisi. Counts guest browser journeys, not unique humans. Signup is confirmed by member insertion; existing logins are separate. Last 30 days; conversion window 7 days, recent cohorts incomplete. Country is connection location. Anonymous automation/internal verification may be included. Historical missing links are unknown; no inferred backfill.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "guest_play_started",
     "guest_converted"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12068023",
    "name": "Signup conversion by guest country",
    "description": "Live from 21 Sep 2026 ~17:33 Asia/Tbilisi. Counts guest browser journeys, not unique humans. Signup is confirmed by member insertion; existing logins are separate. Last 30 days; conversion window 7 days, recent cohorts incomplete. Country is connection location. Anonymous automation/internal verification may be included. Historical missing links are unknown; no inferred backfill.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "guest_play_started",
     "guest_converted"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12068024",
    "name": "Signup conversion by first game",
    "description": "Live from 21 Sep 2026 ~17:33 Asia/Tbilisi. Counts guest browser journeys, not unique humans. Signup is confirmed by member insertion; existing logins are separate. Last 30 days; conversion window 7 days, recent cohorts incomplete. Country is connection location. Anonymous automation/internal verification may be included. Historical missing links are unknown; no inferred backfill.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "guest_play_started",
     "guest_converted"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12068025",
    "name": "Guest → signup → member play",
    "description": "Live from 21 Sep 2026 ~17:33 Asia/Tbilisi. Counts guest browser journeys, not unique humans. Signup is confirmed by member insertion; existing logins are separate. Last 30 days; conversion window 7 days, recent cohorts incomplete. Country is connection location. Anonymous automation/internal verification may be included. Historical missing links are unknown; no inferred backfill.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "guest_play_started",
     "guest_converted",
     "guest_member_play_started"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12068026",
    "name": "Time from guest play to signup",
    "description": "Live from 21 Sep 2026 ~17:33 Asia/Tbilisi. Counts guest browser journeys, not unique humans. Signup is confirmed by member insertion; existing logins are separate. Last 30 days; conversion window 7 days, recent cohorts incomplete. Country is connection location. Anonymous automation/internal verification may be included. Historical missing links are unknown; no inferred backfill.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "guest_play_started",
     "guest_converted"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12068027",
    "name": "Guest journey flow",
    "description": "Live from 21 Sep 2026 ~17:33 Asia/Tbilisi. Counts guest browser journeys, not unique humans. Signup is confirmed by member insertion; existing logins are separate. Last 30 days; conversion window 7 days, recent cohorts incomplete. Country is connection location. Anonymous automation/internal verification may be included. Historical missing links are unknown; no inferred backfill.",
    "layout": null,
    "display": "paths",
    "needs": "web"
   }
  ]
 },
 {
  "slug": "quizball-countries-and-guest-growth",
  "posthogId": 2136019,
  "name": "QuizBall — Countries & Guest Growth",
  "description": "Production country distribution for new accounts and guest play. Guest tracking began 21 Sep 2026; account-created history begins 11 Aug 2026. Guest country is connection country; account country is first recorded location. Days use Asia/Tbilisi.",
  "tags": [
   "guest-growth",
   "geography"
  ],
  "pinned": false,
  "createdAt": "2026-09-25T17:31:40.851848Z",
  "tiles": [
   {
    "kind": "text",
    "id": "text-12651783",
    "body": "### How to read this dashboard\n- **New accounts:** real `account_created` events, by the person's **first recorded GeoIP country**. This is new signups, not all historical active users.\n- **Guest players:** distinct guest identities that started play, by their **connection country**. Repeat plays on the same day count once; identities are not guaranteed unique humans.\n- **Guest-linked accounts:** a subset of signups following guest play. Do not divide this by all new accounts to infer conversion.\n- **Today is partial** until midnight Asia/Tbilisi. Guest event tracking started **21 Sep 2026**. Test-account filters are enabled; unknown countries may appear. Country fields are not identical across guest and account charts.",
    "layout": {
     "x": 0,
     "y": 0,
     "w": 12,
     "h": 3
    }
   },
   {
    "kind": "text",
    "id": "text-12652062",
    "body": "### New-account social play (today)\nEach funnel starts with a **real account created today**, then checks whether the same PostHog person created a **member friendly lobby**, started a **member friendly match**, or copied a **lobby invite** within 24 hours. These are separate outcomes, not one required sequence. Country is the account's first recorded location. A copied invite may be a room code or link; current tracking does **not** distinguish them or prove it was delivered. Today's cohort and conversions are partial.",
    "layout": {
     "x": 0,
     "y": 100,
     "w": 12,
     "h": 2
    }
   },
   {
    "kind": "insight",
    "id": "12223033",
    "name": "New accounts by country — today",
    "description": "Real account_created events in production, grouped by each person's first recorded GeoIP country. Today is partial until midnight Asia/Tbilisi. Test accounts excluded.",
    "layout": null,
    "display": "hbar",
    "seriesHint": [
     "account_created"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12223034",
    "name": "Guest players by country — today",
    "description": "Unique PostHog guest identities with a guest_play_started event today, grouped by connection-country code. Not unique humans or visits. Today is partial; test accounts excluded.",
    "layout": null,
    "display": "hbar",
    "seriesHint": [
     "guest_play_started"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12223035",
    "name": "Guest-linked new accounts by country — today",
    "description": "Guest journeys that created a real account today, grouped by the guest's connection-country code. This is a subset of all new accounts, not a direct same-country conversion rate.",
    "layout": null,
    "display": "hbar",
    "seriesHint": [
     "guest_converted"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12223036",
    "name": "Guest players by country — daily trend (14 days)",
    "description": "Distinct guest identities on each day by guest connection country. A guest active on two dates appears once on each date. Tracking began 21 September 2026.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "guest_play_started"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12223037",
    "name": "New accounts by country — daily trend (30 days)",
    "description": "New account creation events per day by first recorded GeoIP country. Excludes configured test accounts. Current day is partial.",
    "layout": null,
    "display": "line",
    "seriesHint": [
     "account_created"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12223068",
    "name": "New accounts by country — since tracking began",
    "description": "Real production account_created events since 11 Aug 2026, by each person's first recorded GeoIP country. This is not all historical QuizBall accounts. Test accounts excluded.",
    "layout": null,
    "display": "hbar",
    "seriesHint": [
     "account_created"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12223228",
    "name": "Today's new accounts → friendly lobby created, by country",
    "description": "Of accounts created today, how many then created a member friendly lobby within 24 hours. Country is first recorded GeoIP; current day is partial. Excludes configured test accounts.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "account_created",
     "lobby_created"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12223229",
    "name": "Today's new accounts → friendly match started, by country",
    "description": "Of accounts created today, how many then started a member friendly match within 24 hours. This is actual play, not a lobby view; current day is partial.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "account_created",
     "match_started"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12223230",
    "name": "Today's new accounts → lobby invite copied, by country",
    "description": "Of accounts created today, how many then copied a lobby invite within 24 hours. Code-copy and link-copy currently share one event, so they cannot be split. A copy is not proof the invite was delivered.",
    "layout": null,
    "display": "funnel",
    "steps": [
     "account_created",
     "friend_lobby_invite_sent"
    ],
    "legend": true,
    "needs": "web"
   }
  ]
 },
 {
  "slug": "players-and-guests-activity",
  "posthogId": 2143728,
  "name": "Players & Guests — activity",
  "description": "Guests vs registered members, together and split. Guests are never identified into PostHog (no person profile), so they are counted by distinct_id via the server-emitted access_type property on match events — not by Persons. Registered totals come from persons.created_at. AI bots never emit events. Timezone: Asia/Tbilisi.",
  "tags": [],
  "pinned": false,
  "createdAt": "2026-09-28T08:42:05.986631Z",
  "tiles": [
   {
    "kind": "insight",
    "id": "12287509",
    "name": "Total users — registered vs guests (all time)",
    "description": "Registered accounts (PostHog Persons = Supabase real accounts) vs guest journeys that actually played. GUEST DEFINITION: a guest counts ONLY when they started at least one tracked game (match, daily challenge, mini-game, grid, quiz...). Counted per guest journey (browser); one human on two devices counts twice — the only possible count for anonymous players. 99% of journeys have play (8,594/8,668",
    "layout": null,
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12287510",
    "name": "DAU — members vs guests",
    "description": "Daily active players split by access type. Uses the SAME canonical active-player definition as the Active Users dashboard: 9 tracked game-start events, Tbilisi days, internal/test/staging/bot traffic excluded, unlabeled older events attributed by signup profile. Numbers match across dashboards by construction. GUEST DEFINITION: a guest counts ONLY when they started at least one tracked game (match",
    "layout": null,
    "display": "bar",
    "x": "day",
    "y": [
     {
      "column": "members",
      "label": "Members",
      "color": "#1d4aff"
     },
     {
      "column": "guests",
      "label": "Guests",
      "color": "#f7a501"
     },
     {
      "column": "freecroco",
      "label": "Freecroco",
      "color": "#e5484d"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12287511",
    "name": "WAU — members vs guests",
    "description": "Weekly active players split by access type. Current week partial. Uses the SAME canonical active-player definition as the Active Users dashboard: 9 tracked game-start events, Tbilisi days, internal/test/staging/bot traffic excluded, unlabeled older events attributed by signup profile. Numbers match across dashboards by construction. GUEST DEFINITION: a guest counts ONLY when they started at least",
    "layout": null,
    "display": "bar",
    "x": "week",
    "y": [
     {
      "column": "members",
      "label": "Members",
      "color": "#1d4aff"
     },
     {
      "column": "guests",
      "label": "Guests",
      "color": "#f7a501"
     },
     {
      "column": "freecroco",
      "label": "Freecroco",
      "color": "#e5484d"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12287512",
    "name": "MAU — members vs guests (split from Sep 21)",
    "description": "Monthly active players split by access type. Current month partial. Explicit guest labels exist only from 2026-09-21; earlier months attribute by signup profile, so guests read low before then. Uses the SAME canonical active-player definition as the Active Users dashboard: 9 tracked game-start events, Tbilisi days, internal/test/staging/bot traffic excluded, unlabeled older events attributed by si",
    "layout": null,
    "display": "bar",
    "x": "month",
    "y": [
     {
      "column": "members",
      "label": "Members",
      "color": "#1d4aff"
     },
     {
      "column": "guests",
      "label": "Guests",
      "color": "#f7a501"
     },
     {
      "column": "freecroco",
      "label": "Freecroco",
      "color": "#e5484d"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12287513",
    "name": "Guest share of active players (%)",
    "description": "Share of daily active players who are guests. From 2026-09-21, when explicit guest labelling shipped. Uses the SAME canonical active-player definition as the Active Users dashboard: 9 tracked game-start events, Tbilisi days, internal/test/staging/bot traffic excluded, unlabeled older events attributed by signup profile. Numbers match across dashboards by construction. GUEST DEFINITION: a guest cou",
    "layout": null,
    "display": "line",
    "x": "day",
    "y": [
     {
      "column": "guest_pct",
      "label": "Guest %",
      "color": "#f7a501"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12287525",
    "name": "Time on site per user per day — median & average",
    "description": "Per-user daily time on site from PostHog sessions, single sessions capped at 2h so an idle open tab cannot inflate it. Median is the typical player; the average is pulled up by heavy users.",
    "layout": null,
    "display": "line",
    "x": "d",
    "y": [
     {
      "column": "median_min",
      "label": "Median min",
      "color": "#30a46c"
     },
     {
      "column": "avg_min",
      "label": "Average min",
      "color": "#1d4aff"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12287526",
    "name": "Matches per active player per day",
    "description": "Average and median matches started per active player each day — the depth half of engagement (DAU is the width half).",
    "layout": null,
    "display": "line",
    "x": "d",
    "y": [
     {
      "column": "avg_matches",
      "label": "Avg",
      "color": "#1d4aff"
     },
     {
      "column": "median_matches",
      "label": "Median",
      "color": "#30a46c"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12287527",
    "name": "What players do — activity mix (since Sep 21)",
    "description": "Distinct users per activity type, guests vs members. Shows which parts of the product each audience actually uses. SPLIT VALID FROM 2026-09-21 only: the server-side access_type property shipped then (100% coverage since; absent before, which would render every earlier day as 0 guests).",
    "layout": null,
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12287528",
    "name": "Matches by mode — guests vs members (since Sep 21)",
    "description": "Which modes each audience plays. Counts DISTINCT match_id (match_started fires per player). SPLIT VALID FROM 2026-09-21 only: the server-side access_type property shipped then (100% coverage since; absent before, which would render every earlier day as 0 guests). GUEST DEFINITION: a guest counts ONLY when they started at least one tracked game (match, daily challenge, mini-game, grid, quiz...). Co",
    "layout": null,
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12287529",
    "name": "Active players by country (since Sep 21)",
    "description": "Where active players are. Guests included. Uses the SAME canonical active-player definition as the Active Users dashboard: 9 tracked game-start events, Tbilisi days, internal/test/staging/bot traffic excluded, unlabeled older events attributed by signup profile. Numbers match across dashboards by construction.",
    "layout": null,
    "display": "table",
    "needs": "web"
   }
  ]
 },
 {
  "slug": "freecroco-players",
  "posthogId": 2190531,
  "name": "Freecroco players",
  "description": "Freecroco players on Quizball (production only, Georgia time): who opened, who played, which games, scores, time played, ranked and score delivery.",
  "tags": [
   "partner",
   "freecroco"
  ],
  "pinned": true,
  "createdAt": "2026-10-09T12:41:05.660865Z",
  "tiles": [
   {
    "kind": "text",
    "id": "text-13350351",
    "body": "**Freecroco players on Quizball.** Production Freecroco only. All numbers come from the Quizball backend, and days are Georgia time. A player counts as active on a day when they start at least one game. This dashboard stays empty until Freecroco goes live on production; test-environment activity is not sent to PostHog.",
    "layout": {
     "x": 0,
     "y": 0,
     "w": 12,
     "h": 2
    }
   },
   {
    "kind": "insight",
    "id": "14015967",
    "name": "Freecroco totals: opened vs played",
    "description": "Everyone who opened Quizball from Freecroco, how many played, finished, came back on 2+ days, and minutes played.",
    "layout": {
     "x": 0,
     "y": 2,
     "w": 12,
     "h": 3
    },
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "14015961",
    "name": "Freecroco summary per game",
    "description": "Per game: plays, players, finished/cancelled, average score, % of max points, average length and total minutes played.",
    "layout": {
     "x": 0,
     "y": 5,
     "w": 12,
     "h": 7
    },
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "14015962",
    "name": "Freecroco day by day",
    "description": "Per Georgia day: players who opened, new, who played, plays, minutes played and scores sent to Freecroco.",
    "layout": {
     "x": 0,
     "y": 12,
     "w": 8,
     "h": 5
    },
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "14015973",
    "name": "Freecroco: how many different games each player tried",
    "description": "Players grouped by how many different games they started.",
    "layout": {
     "x": 8,
     "y": 12,
     "w": 4,
     "h": 5
    },
    "display": "bar",
    "x": "games_tried",
    "y": [
     {
      "column": "players"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691662",
    "name": "Freecroco players today",
    "description": "Distinct Freecroco players who started at least one game today (Georgia time).",
    "layout": {
     "x": 0,
     "y": 17,
     "w": 3,
     "h": 3
    },
    "display": "number",
    "seriesHint": [
     "Players"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691683",
    "name": "Freecroco players yesterday",
    "description": "Distinct Freecroco players who started at least one game yesterday (Georgia time).",
    "layout": {
     "x": 3,
     "y": 17,
     "w": 3,
     "h": 3
    },
    "display": "number",
    "seriesHint": [
     "Players"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691695",
    "name": "Freecroco players, last 7 days",
    "description": "Distinct Freecroco players who started at least one game in the last 7 days. Each player is counted once.",
    "layout": {
     "x": 6,
     "y": 17,
     "w": 3,
     "h": 3
    },
    "display": "number",
    "seriesHint": [
     "Players"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691706",
    "name": "Freecroco players, last 30 days",
    "description": "Distinct Freecroco players who started at least one game in the last 30 days. Each player is counted once.",
    "layout": {
     "x": 9,
     "y": 17,
     "w": 3,
     "h": 3
    },
    "display": "number",
    "seriesHint": [
     "Players"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691712",
    "name": "Freecroco daily and weekly active players",
    "description": "Per day: players who started a game that day, and players active in the 7 days up to that day.",
    "layout": {
     "x": 0,
     "y": 20,
     "w": 6,
     "h": 5
    },
    "display": "line",
    "seriesHint": [
     "Daily active players",
     "Weekly active players"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691713",
    "name": "New Freecroco players per day",
    "description": "Players opening Quizball from Freecroco for the first time ever, per day.",
    "layout": {
     "x": 6,
     "y": 20,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "seriesHint": [
     "New players"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691714",
    "name": "Freecroco launches per day, web vs mobile",
    "description": "How many times Quizball was opened from Freecroco each day, split by channel (WEB or MOBILE).",
    "layout": {
     "x": 0,
     "y": 25,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "seriesHint": [
     "Launches"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691748",
    "name": "Freecroco players by language, last 30 days",
    "description": "Distinct players by the language they opened Quizball in (ka, en, ru).",
    "layout": {
     "x": 6,
     "y": 25,
     "w": 6,
     "h": 5
    },
    "display": "hbar",
    "seriesHint": [
     "Players"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691741",
    "name": "Freecroco players per game, by day",
    "description": "Distinct players who started each game, per day.",
    "layout": {
     "x": 0,
     "y": 30,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "seriesHint": [
     "Players"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691742",
    "name": "Freecroco players per game, last 30 days",
    "description": "Distinct players who started each game in the last 30 days.",
    "layout": {
     "x": 6,
     "y": 30,
     "w": 6,
     "h": 5
    },
    "display": "hbar",
    "seriesHint": [
     "Players"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691743",
    "name": "Freecroco plays per game, last 30 days",
    "description": "Number of plays started in each game in the last 30 days.",
    "layout": {
     "x": 0,
     "y": 35,
     "w": 6,
     "h": 5
    },
    "display": "hbar",
    "seriesHint": [
     "Plays"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691744",
    "name": "Freecroco plays per player per day",
    "description": "Average number of plays a player starts on a day they play.",
    "layout": {
     "x": 6,
     "y": 35,
     "w": 6,
     "h": 5
    },
    "display": "line",
    "seriesHint": [
     "Plays per player"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691745",
    "name": "Freecroco finished vs cancelled plays",
    "description": "Plays that ended with a score, and plays that ended without one, per day.",
    "layout": {
     "x": 0,
     "y": 40,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "seriesHint": [
     "Finished",
     "Cancelled"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691746",
    "name": "Freecroco cancelled plays by reason",
    "description": "Why plays ended without a score, per day.",
    "layout": {
     "x": 6,
     "y": 40,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "seriesHint": [
     "Cancelled plays"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691747",
    "name": "Freecroco average score per game, last 30 days",
    "description": "Average score of finished plays in each game.",
    "layout": {
     "x": 0,
     "y": 45,
     "w": 6,
     "h": 5
    },
    "display": "hbar",
    "seriesHint": [
     "Average score"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691773",
    "name": "Freecroco score as % of maximum, per game",
    "description": "Finished plays in the last 30 days: number of plays, average score and average share of the maximum possible score, per game.",
    "layout": {
     "x": 6,
     "y": 45,
     "w": 6,
     "h": 5
    },
    "display": "table",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691751",
    "name": "Freecroco ranked matches: other players vs bots",
    "description": "Ranked matches started, split by who the opponent was (partner = another Freecroco player, bot).",
    "layout": {
     "x": 0,
     "y": 50,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "seriesHint": [
     "Ranked matches"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691752",
    "name": "Freecroco ranked results",
    "description": "Finished ranked plays split by result (win, loss, draw).",
    "layout": {
     "x": 6,
     "y": 50,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "seriesHint": [
     "Ranked plays"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691761",
    "name": "Freecroco ranked queue wait",
    "description": "Median time from joining the ranked queue to a match starting, in milliseconds, by opponent type.",
    "layout": {
     "x": 0,
     "y": 55,
     "w": 6,
     "h": 5
    },
    "display": "line",
    "seriesHint": [
     "Median wait (ms)"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691764",
    "name": "Freecroco blocks and unblocks",
    "description": "Players blocked and unblocked by Freecroco, per day.",
    "layout": {
     "x": 6,
     "y": 55,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "seriesHint": [
     "Blocked",
     "Unblocked"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691762",
    "name": "Freecroco score deliveries: delivered vs failed",
    "description": "Score events that reached Freecroco, and score events that gave up after all retries, per day.",
    "layout": {
     "x": 0,
     "y": 60,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "seriesHint": [
     "Delivered",
     "Failed"
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12691763",
    "name": "Freecroco score delivery failures by error",
    "description": "Score events that gave up, by the error we recorded. Should stay at zero.",
    "layout": {
     "x": 6,
     "y": 60,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "seriesHint": [
     "Failed deliveries"
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "12692223",
    "name": "Freecroco refused and failed requests, by reason",
    "description": "Freecroco requests we refused or failed, per day, by the error code we answered. Includes reused request ids and rate limiting, which do not page anyone.",
    "layout": {
     "x": 0,
     "y": 65,
     "w": 12,
     "h": 5
    },
    "display": "bar",
    "seriesHint": [
     "Requests"
    ],
    "legend": true,
    "needs": "web"
   }
  ]
 },
 {
  "slug": "table-derby",
  "posthogId": 0,
  "name": "Table Derby",
  "description": "Table Derby players (Betsson white-label), synced from its own database: today every 5 minutes, every day every 30. Georgia time.",
  "tags": [
   "partner",
   "table-derby"
  ],
  "pinned": true,
  "createdAt": "2026-11-30T16:00:00Z",
  "tiles": [
   {
    "kind": "insight",
    "id": "td-total-users",
    "name": "Table Derby total users",
    "description": "",
    "layout": {
     "x": 0,
     "y": 0,
     "w": 4,
     "h": 3
    },
    "display": "number",
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "td-players-combined",
    "name": "Players per day: Quizball + Table Derby",
    "description": "Quizball players (members, guests, Freecroco) plus Table Derby players, per Georgia day.",
    "layout": {
     "x": 4,
     "y": 0,
     "w": 8,
     "h": 5
    },
    "display": "line",
    "x": "day",
    "y": [
     {
      "column": "quizball",
      "label": "Quizball",
      "color": "#1d4aff"
     },
     {
      "column": "table_derby",
      "label": "Table Derby",
      "color": "#8e4ec6"
     },
     {
      "column": "total",
      "label": "Total",
      "color": "#1E1F23"
     }
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "td-active",
    "name": "Table Derby active players (DAU / WAU / MAU)",
    "description": "",
    "layout": {
     "x": 0,
     "y": 5,
     "w": 6,
     "h": 5
    },
    "display": "line",
    "x": "day",
    "y": [
     {
      "column": "dau",
      "label": "DAU"
     },
     {
      "column": "wau",
      "label": "WAU"
     },
     {
      "column": "mau",
      "label": "MAU"
     }
    ],
    "legend": true,
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "td-new-users",
    "name": "Table Derby new users per day",
    "description": "",
    "layout": {
     "x": 6,
     "y": 5,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "x": "day",
    "y": [
     {
      "column": "new_users",
      "label": "New users",
      "color": "#8e4ec6"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "td-matches",
    "name": "Table Derby matches per day",
    "description": "",
    "layout": {
     "x": 0,
     "y": 10,
     "w": 6,
     "h": 5
    },
    "display": "bar",
    "x": "day",
    "y": [
     {
      "column": "matches",
      "label": "Matches"
     }
    ],
    "needs": "web"
   },
   {
    "kind": "insight",
    "id": "td-daily-table",
    "name": "Table Derby day by day",
    "description": "",
    "layout": {
     "x": 6,
     "y": 10,
     "w": 6,
     "h": 5
    },
    "display": "table",
    "needs": "web"
   }
  ]
 }
];
