// Reads public GitHub data and saves it to profile/data/github.json.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const here = new URL('./', import.meta.url);
const config = JSON.parse(await readFile(new URL('config.json', here), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('No GITHUB_TOKEN set: skipping the fetch. Cards will use existing or sample data.');
} else {
  const query = `query($login: String!) {
    user(login: $login) {
      followers { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
      repositories(first: 100, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
        totalCount
        nodes { name stargazerCount languages(first: 20) { edges { size node { name } } } }
      }
      contributionsCollection {
        totalCommitContributions
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
    }
  }`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'profile-cards' },
    body: JSON.stringify({ query, variables: { login: config.username } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors || !json.data?.user) {
    console.error('GitHub API error:', JSON.stringify(json.errors ?? json));
    process.exit(1);
  }
  const u = json.data.user;
  const levels = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
  const skip = new Set(config.excludeLanguageRepos ?? []);
  const languages = {};
  for (const r of u.repositories.nodes) {
    if (skip.has(r.name)) continue;
    for (const e of r.languages.edges) languages[e.node.name] = (languages[e.node.name] ?? 0) + e.size;
  }
  const cal = u.contributionsCollection.contributionCalendar;
  const out = {
    commits: u.contributionsCollection.totalCommitContributions,
    pullRequests: u.pullRequests.totalCount,
    issues: u.issues.totalCount,
    stars: u.repositories.nodes.reduce((s, r) => s + r.stargazerCount, 0),
    repos: u.repositories.totalCount,
    followers: u.followers.totalCount,
    contributions: cal.totalContributions,
    languages,
    days: cal.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, level: levels[d.contributionLevel] }))),
  };
  await mkdir(new URL('data/', here), { recursive: true });
  await writeFile(new URL('data/github.json', here), JSON.stringify(out, null, 1));
  console.log(`Saved: ${out.contributions} contributions, ${out.commits} commits, ${out.repos} repos.`);
}
