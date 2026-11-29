import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import knowledge from "../data/mintorian-knowledge.json" with { type: "json" };
import {
  getKnowledgeMetadata,
  getProfileInformation,
  getProjectDetails,
  searchKnowledgeBase,
  searchPublications
} from "../worker/src/knowledge.js";

test("every knowledge record can be found by title in its section", () => {
  for (const record of knowledge.records) {
    const match = searchKnowledgeBase({ query: record.title, categories: [record.category], limit: 1 });
    assert.equal(match.results[0]?.id, record.id, record.title);
  }
  for (const section of Object.keys(knowledge.categoryCoverage)) {
    const expected = knowledge.records.filter(r => r.category === section || r.crossListedIn?.includes(section));
    assert.deepEqual(new Set(getProfileInformation({ section }).results.map(r => r.id)), new Set(expected.map(r => r.id)), section);
  }
});

test("local knowledge sources and navigation point to existing files and anchors", () => {
  const links = [...knowledge.navigation, ...knowledge.records.flatMap(r => [r.source, ...(r.links || [])])];
  for (const href of new Set(links.map(link => link.url).filter(url => url.startsWith("/")))) {
    const [path, anchor] = href.split("#");
    const file = new URL(`..${path}${path.endsWith("/") ? "index.html" : ""}`, import.meta.url);
    assert.ok(statSync(file).isFile(), href);
    if (anchor) assert.ok(readFileSync(file, "utf8").includes(`id="${anchor}"`), href);
  }
});

test("the complete bibliography agrees with the public titles and publication statuses", () => {
  const html = readFileSync(new URL("../publications/index.html", import.meta.url), "utf8");
  const publications = getProfileInformation({ section: "PUBLICATIONS" }).results;
  const articles = [...html.matchAll(/<article class="pub-item"[^>]*>([\s\S]*?)<\/article>/g)];
  assert.equal(publications.length, articles.length);
  for (const query of ["papers", "list his publications", "latest publications"]) {
    assert.deepEqual(searchPublications({ query }).results, publications, query);
  }
  for (const [, article] of articles) {
    const title = article.match(/class="pub-title">([\s\S]*?)<\/h2>/)[1].replace(/\s+/g, " ").trim();
    const status = article.match(/class="pub-publisher">(Submitted|Accepted|Published)/)[1].toLowerCase();
    const record = publications.find(r => r.title === title);
    assert.ok(record, title);
    assert.ok(record.summary.toLowerCase().includes(status), title);
  }
});

test("current jobs, professional news and the travel count answer visitor questions", () => {
  const jobs = searchKnowledgeBase({ query: "Where does Bilal currently work?", limit: 3 });
  assert.deepEqual(new Set(jobs.results.map(r => r.id)), new Set(["experience-dystil", "experience-bath-gta", "experience-bath-ta"]));
  for (const query of ["What are his latest professional updates?", "latest news"]) {
    const news = searchKnowledgeBase({ query, limit: 3 });
    assert.deepEqual(news.results.map(r => r.id), ["tic-tac-toe", "grid-balancer", "mintorian-python-package"]);
  }
  assert.match(getProjectDetails({ project_name: "pip install mintorian" }).results[0].summary, /version 0\.1\.0/);
  assert.equal(getProjectDetails({ project_name: "Market Explorer" }).results[0].source.url, "/tools/");
  assert.equal(getProjectDetails({ project_name: "Tic-tac-toe" }).results[0].source.url, "/games/tic-tac-toe/");
  for (const query of ["Can I play tic tac toe?", "noughts and crosses"]) {
    assert.equal(searchKnowledgeBase({ query, limit: 1 }).results[0].id, "tic-tac-toe");
  }
  assert.deepEqual(new Set(searchKnowledgeBase({ query: "What games can I play here?", limit: 2 }).results.map(r => r.id)), new Set(["tic-tac-toe", "grid-balancer"]));
  assert.equal(getProjectDetails({ project_name: "Grid Balancer" }).results[0].source.url, "/games/grid-balancer/");
  assert.match(searchKnowledgeBase({ query: "How many continents?", limit: 1 }).results[0].summary, /22 countries across four continents/);
});

test("knowledge base exposes verified records and all required categories", () => {
  const metadata = getKnowledgeMetadata();
  assert.ok(metadata.recordCount >= 44);
  for (const category of [
    "PROFILE", "EDUCATION", "PHD", "RESEARCH", "PUBLICATIONS", "PROJECTS",
    "PROFESSIONAL_EXPERIENCE", "TECHNICAL_SKILLS", "AWARDS", "FELLOWSHIPS",
    "PRESENTATIONS", "RESEARCH_INTERESTS", "EVENTS", "RECOMMENDATIONS",
    "EXTRACURRICULAR", "CONTACT", "COLLABORATION"
  ]) {
    assert.ok(metadata.categories.includes(category), `missing ${category}`);
  }
});

test("sports and travel are retrievable without unsupported detail", () => {
  const result = searchKnowledgeBase({
    query: "extracurricular sports and travel",
    categories: ["EXTRACURRICULAR"],
    limit: 5
  });
  const sports = result.results.find(record => record.id === "extracurricular-sports");
  const travel = result.results.find(record => record.id === "extracurricular-travel");

  assert.match(sports.summary, /cricket, hockey, horse riding, swimming and snooker/i);
  assert.equal(sports.verification, "verified_limited");
  assert.match(travel.details.join(" "), /Germany.*United States.*Saudi Arabia.*Indonesia.*Sweden/i);
  assert.equal(travel.verification, "verified_limited");

  const unsupported = searchKnowledgeBase({
    query: "football",
    categories: ["EXTRACURRICULAR"],
    limit: 5
  });
  assert.equal(unsupported.resultCount, 0);
});

test("BESS and SCOPF aliases retrieve grounded research records", () => {
  const bess = searchKnowledgeBase({ query: "BESS reliability", categories: ["RESEARCH", "PHD"], limit: 5 });
  assert.ok(bess.results.some(record => /battery energy storage/i.test(record.summary)));

  const scopf = searchKnowledgeBase({ query: "SCOPF contingency screening", categories: [], limit: 5 });
  assert.ok(scopf.results.some(record => /SCOPF|security-constrained/i.test(`${record.title} ${record.summary}`)));
});

test("professional events are retrievable with verified dates and funding context", () => {
  const dtu = searchKnowledgeBase({ query: "DTU PES summer school dates", categories: ["EVENTS"], limit: 3 });
  const ecr = searchKnowledgeBase({ query: "ECR net zero funding", categories: ["EVENTS"], limit: 3 });
  const gw4 = searchKnowledgeBase({ query: "GW4 Exeter conference", categories: ["EVENTS"], limit: 3 });

  assert.equal(dtu.results[0].id, "event-dtu-pes-summer-school-2026");
  assert.match(dtu.results[0].summary, /18 to 22 May 2026/i);
  assert.equal(ecr.results[0].id, "event-ecr-net-zero-2026");
  assert.match(ecr.results[0].details.join(" "), /Supergen Energy Networks Hub/i);
  assert.equal(gw4.results[0].id, "event-gw4-exeter-2025");
  assert.match(gw4.results[0].details.join(" "), /Bath, Bristol, Cardiff and Exeter/i);
});

test("public recommendations remain attributed and limited to published comments", () => {
  const result = searchKnowledgeBase({
    query: "recommendations about power systems leadership",
    categories: ["RECOMMENDATIONS"],
    limit: 4
  });
  const ids = result.results.map(record => record.id);

  assert.ok(ids.includes("recommendation-bhavesh-bhalja"));
  assert.ok(ids.includes("recommendation-saad-bin-arif"));
  assert.ok(result.results.every(record => record.verification === "verified_limited"));
});

test("clean-energy alignment and public profile links are retrievable", () => {
  const sdg = searchKnowledgeBase({ query: "SDG 7 clean energy", categories: ["RESEARCH"], limit: 3 });
  const contact = searchKnowledgeBase({ query: "GitHub Google Scholar", categories: ["CONTACT"], limit: 3 });

  assert.equal(sdg.results[0].id, "research-sdg7");
  assert.match(sdg.results[0].details.join(" "), /does not.*formal United Nations affiliation/i);
  assert.match(contact.results[0].details.join(" "), /github\.com\/BilalAhmad096/i);
  assert.match(contact.results[0].details.join(" "), /scholar\.google\.com/i);
});

test("current and past part-time full-stack roles are explicitly retrievable", () => {
  const result = searchKnowledgeBase({
    query: "two part-time full stack roles Dystil Just Jutz",
    categories: ["PROFILE", "PROFESSIONAL_EXPERIENCE"],
    limit: 5
  });
  const ids = result.results.map(record => record.id);
  assert.ok(ids.includes("profile-summary"));
  assert.ok(ids.includes("experience-dystil"));
  assert.ok(ids.includes("experience-just-jutz"));
  assert.match(result.results.find(record => record.id === "profile-summary").summary, /part-time Full Stack Developer role at Dystil\.AI/i);
  assert.match(result.results.find(record => record.id === "experience-just-jutz").summary, /February 2026 to October 2026/);
  assert.deepEqual(result.results.find(record => record.id === "experience-dystil").links, [
    { label: "Visit Dystil.AI", url: "https://dystil.ai/" }
  ]);
  assert.deepEqual(result.results.find(record => record.id === "experience-just-jutz").links, [
    { label: "Visit Just Jutz", url: "https://justjutz.com/" }
  ]);
});

test("publication search returns exact verified DOI details", () => {
  const result = searchPublications({ query: "machine learning power flow Python", limit: 3 });
  assert.equal(result.results[0].id, "publication-icsmartgrid-2025");
  assert.match(result.results[0].details.join(" "), /10\.1109\/icsmartgrid66138\.2025\.11071830/);
});

test("false-premise employers and invented awards return no verified match", () => {
  const google = searchKnowledgeBase({ query: "worked for Google", categories: ["PROFESSIONAL_EXPERIENCE"], limit: 5 });
  const nobel = searchKnowledgeBase({ query: "Nobel Prize", categories: ["AWARDS"], limit: 5 });
  assert.equal(google.resultCount, 0);
  assert.equal(nobel.resultCount, 0);
  assert.match(google.guidance, /do not speculate/i);
});

test("the icSmartGrid presentation is retrievable and every category now has entries", () => {
  const section = getProfileInformation({ section: "PRESENTATIONS" });
  assert.equal(section.coverage.PRESENTATIONS, "verified_records_available");
  assert.equal(section.results[0].id, "presentation-icsmartgrid-2025");

  // The phrasing that returned nothing in production before the record existed.
  const asked = searchKnowledgeBase({ query: "Has he presented at any conferences?", categories: [], limit: 3 });
  assert.equal(asked.results[0].id, "presentation-icsmartgrid-2025");
  assert.match(asked.results[0].summary, /Third Best Paper/i);
  assert.match(asked.results[0].details.join(" "), /10\.1109\/icsmartgrid66138\.2025\.11071830/);
});

test("commit-activity questions retrieve the GitHub record and no invented total", () => {
  // "Show me his commit activity" returned nothing at all before this record.
  for (const query of ["Show me his commit activity", "How active is Bilal on GitHub?", "contribution graph"]) {
    const asked = searchKnowledgeBase({ query, categories: [], limit: 3 });
    assert.equal(asked.results[0].id, "skills-public-code-activity", `missed for: ${query}`);
  }

  const record = searchKnowledgeBase({ query: "github commit activity", categories: [], limit: 1 }).results[0];
  assert.match(record.summary, /github\.com\/BilalAhmad096/);

  // The calendar is rebuilt daily, so any figure written into the knowledge base
  // would be wrong by the next morning. The record must carry no count.
  assert.equal(/\b\d{2,}\b/.test([record.summary, ...record.details].join(" ")), false);
});

test("relationship questions reach the one cleared personal record and stop there", () => {
  for (const query of [
    "Is Bilal married?",
    "What is his relationship status?",
    "Does he have a wife?",
    "Is he single?",
    "Does Bilal have a girlfriend?"
  ]) {
    const asked = searchKnowledgeBase({ query, categories: [], limit: 2 });
    assert.equal(asked.results[0].id, "personal-relationship-status", `missed for: ${query}`);
  }

  const record = searchKnowledgeBase({ query: "married", categories: [], limit: 1 }).results[0];
  assert.match(record.summary, /happily married/i);

  // The status is the whole of what he cleared. Anything more specific here
  // would be something the assistant could then repeat as verified.
  assert.match(record.details.join(" "), /no spouse name, no wedding date/i);
});

test("the resilient-investment demonstration is retrievable, generic and carries no frozen figures", () => {
  for (const query of [
    "Does resilience change the investment?",
    "net zero investment warehouse demo",
    "resilience and grid connection investment planning",
    "diesel generator or battery for outage ride-through"
  ]) {
    const asked = searchKnowledgeBase({ query, categories: [], limit: 2 });
    assert.equal(asked.results[0].id, "research-resilient-investment", `missed for: ${query}`);
  }

  const record = searchKnowledgeBase({ query: "resilient investment demonstration", categories: [], limit: 1 }).results[0];
  const text = record.details.join(" ");

  // Every figure on the panel depends on the settings the visitor chooses.
  assert.match(text, /Never quote a figure or a verdict from this panel/i);
  // A sweep on representative days must never be handed over as his research.
  assert.match(text, /not Bilal's research method/i);
  // The public page names no client or collaboration, and the assistant must not either.
  assert.doesNotMatch([record.summary, text].join(" "), /\bEY\b|Ernst|Yasir/i);
});

test("the storage siting demonstration is retrievable and carries no frozen figures", () => {
  for (const query of [
    "Can I try the battery siting demo?",
    "where should a battery go on a feeder",
    "33-bus distribution feeder",
    "battery energy storage demonstration"
  ]) {
    const asked = searchKnowledgeBase({ query, categories: [], limit: 2 });
    assert.equal(asked.results[0].id, "research-storage-siting", `missed for: ${query}`);
  }

  const record = searchKnowledgeBase({ query: "battery siting demonstration", categories: [], limit: 1 }).results[0];

  // The panel is driven by three live feeds and re-solves every half-hour, so a
  // figure copied in here would be wrong within the hour - and a stale verdict
  // is worse than a stale number, because it reads as a recommendation.
  assert.match(record.details.join(" "), /Never quote a figure or a verdict from this panel/i);

  // The same guard the 14-bus demo carries: simple baselines must never be
  // handed to a visitor as his research.
  assert.match(record.details.join(" "), /not optimisers and not Bilal's research/i);

  // It must not claim to be a real UK network.
  assert.match(record.details.join(" "), /not a real UK feeder/i);
});

test("the contingency demonstration is retrievable and never passes as Bilal's own method", () => {
  for (const query of [
    "Can I try his contingency demo?",
    "IEEE 14-bus test system",
    "N-1 contingency screening demo",
    "what is masking"
  ]) {
    const asked = searchKnowledgeBase({ query, categories: [], limit: 2 });
    assert.equal(asked.results[0].id, "research-contingency-demo", `missed for: ${query}`);
  }

  // Before this record existed, "N-1 contingency screening demo" retrieved
  // project-xai-scopf, which would have let the classical baseline be described
  // as his research. The disclaimer has to lead the details, not trail them.
  const record = searchKnowledgeBase({ query: "contingency demonstration", categories: [], limit: 1 }).results[0];
  assert.match(record.details[0], /not Bilal's own research/i);
  assert.match(record.details.join(" "), /makes no claim about how that performs/i);
});

test("the research page and live grid panel are retrievable without inviting invented figures", () => {
  const research = searchKnowledgeBase({ query: "What is on his research page?", categories: [], limit: 1 });
  assert.equal(research.results[0].id, "research-page");
  assert.match(research.results[0].details.join(" "), /redirects here/i);

  for (const query of ["carbon intensity", "What is the GB grid panel?", "how much wind is on the grid right now"]) {
    const asked = searchKnowledgeBase({ query, categories: [], limit: 2 });
    assert.equal(asked.results[0].id, "home-grid-now", `missed for: ${query}`);
  }

  // The panel is live third-party data. A number written here would be a number
  // the assistant could quote as though it were current.
  const grid = searchKnowledgeBase({ query: "gb grid live panel", categories: [], limit: 1 }).results[0];
  assert.match(grid.details.join(" "), /Never state a current carbon intensity/i);
});

test("generic orientation questions fall back to the category the phrasing implies", () => {
  const work = searchKnowledgeBase({ query: "Where does Bilal work?", categories: [], limit: 3 });
  assert.equal(work.matchType, "orientation");
  assert.ok(work.resultCount > 0);
  assert.ok(work.results.every(record => record.category === "PROFESSIONAL_EXPERIENCE"));

  const qualifications = searchKnowledgeBase({ query: "What are his qualifications?", categories: [], limit: 3 });
  assert.equal(qualifications.matchType, "orientation");
  assert.ok(qualifications.results.every(record => record.category === "EDUCATION"));

  assert.equal(searchKnowledgeBase({ query: "How can I reach him?", limit: 3 }).results[0].id, "contact-public");
  assert.equal(searchKnowledgeBase({ query: "Is he available for work?", limit: 3 }).results[0].id, "collaboration-options");

  const profile = searchKnowledgeBase({ query: "Tell me about him", categories: [], limit: 3 });
  assert.equal(profile.results[0].id, "profile-summary");
  assert.match(profile.guidance, /named no specific topic/i);
});

test("orientation fallback never rescues a false premise", () => {
  // "worked" only hints at a category. "google" is the content term and matches nothing,
  // so the query must still refuse rather than fall back to the employment records.
  const google = searchKnowledgeBase({ query: "worked for Google", categories: ["PROFESSIONAL_EXPERIENCE"], limit: 5 });
  assert.equal(google.resultCount, 0);
  assert.equal(google.matchType, "none");

  const salary = searchKnowledgeBase({ query: "what is his salary", categories: [], limit: 5 });
  assert.equal(salary.resultCount, 0);
  assert.match(salary.guidance, /do not speculate/i);
});

test("rare terms outrank common ones when ranking retrieval results", () => {
  const gurobi = searchKnowledgeBase({ query: "Does he use Gurobi?", categories: [], limit: 3 });
  assert.equal(gurobi.matchType, "term");
  assert.equal(gurobi.results[0].id, "skills-power-systems");

  assert.equal(searchKnowledgeBase({ query: "ADRC converter control", limit: 3 }).results[0].id, "project-dc-microgrid");

  // "power" is in most records and "harduaganj" in exactly one: the rare term must win.
  const thermal = searchKnowledgeBase({ query: "power station Harduaganj", categories: [], limit: 3 });
  assert.equal(thermal.results[0].id, "experience-harduaganj");
});

test("newly aliased acronyms reach their records", () => {
  for (const [query, expectedId] of [
    ["MTDC microgrid", "project-dc-microgrid"],
    ["RWTH Aachen", "experience-rwth"],
    ["OCR handwritten text", "experience-hcl"],
    ["PwC internship", "experience-pwc"]
  ]) {
    const result = searchKnowledgeBase({ query, categories: [], limit: 3 });
    assert.ok(
      result.results.some(record => record.id === expectedId),
      `${query} did not retrieve ${expectedId}`
    );
  }
});

test("project questions reach the numbered Research page studies", () => {
  for (const [name, expectedId] of [
    ["Project 01", "research-resilient-investment"],
    ["Project 02", "research-contingency-demo"],
    ["Project 03", "research-storage-siting"],
    ["battery siting project on the 33-bus feeder", "research-storage-siting"],
    ["N-1 contingency demo", "research-contingency-demo"]
  ]) {
    assert.equal(getProjectDetails({ project_name: name }).results[0]?.id, expectedId, name);
  }

  // Unfiltered too: a bare "01" would otherwise match the 2019 in an older publication.
  for (const [query, expectedId] of [
    ["Project 01", "research-resilient-investment"],
    ["Project 02", "research-contingency-demo"],
    ["Project 03", "research-storage-siting"]
  ]) {
    assert.equal(searchKnowledgeBase({ query, categories: [], limit: 3 }).results[0].id, expectedId, query);
  }
});

test("a category name is a hint, not evidence, so it never pads results with filler", () => {
  // Scoring the category field once lifted all five PROJECTS records for any question
  // that said "project", and they filled whatever result slots were left.
  const specific = getProjectDetails({ project_name: "investment related projects" });
  assert.ok(specific.results.length > 0);
  assert.equal(specific.results.some(record => record.category === "PROJECTS"), false);

  // Asking for the category as a whole still lists it.
  const listed = searchKnowledgeBase({ query: "What projects has Bilal worked on?", categories: [], limit: 4 });
  assert.ok(listed.results.every(record => ["PROJECTS", "RESEARCH"].includes(record.category)));
  assert.ok(listed.results.some(record => record.category === "PROJECTS"));

  assert.equal(searchKnowledgeBase({ query: "What awards has he won?", categories: [], limit: 3 }).results[0]?.id, "award-icsmartgrid");
  assert.equal(searchKnowledgeBase({ query: "Show me his publications", categories: [], limit: 4 }).results[0]?.category, "PUBLICATIONS");
});

test("a term matches whole words, so PSR never retrieves EPSRC", () => {
  // Substring matching put the "psr" inside "EPSRC" on every PSR question, so the
  // EPSRC-funded Supergen event arrived beside the partnership and invited the assistant
  // to describe PSR as an EPSRC-funded hub.
  for (const query of ["PSR", "PSR Inc", "What is his collaboration with PSR about?"]) {
    const result = searchKnowledgeBase({ query, categories: [], limit: 5 });
    assert.equal(result.results[0].id, "partnership-psr-inc-2026", query);
    assert.equal(result.results.some(record => record.id === "event-supergen-newcastle-2025"), false, query);
  }

  // The same flaw in the other direction: "Supergen" expands to include "hub", which used
  // to match GitHub, and "siting" used to match a visiting-researcher role.
  const supergen = searchKnowledgeBase({ query: "Supergen", categories: [], limit: 5 });
  assert.equal(supergen.results.some(record => record.id === "skills-public-code-activity"), false);
  const siting = searchKnowledgeBase({ query: "battery siting", categories: [], limit: 5 });
  assert.equal(siting.results.some(record => /visiting/i.test(record.summary)), false);

  // A word start still reaches a longer word that genuinely begins with the term.
  assert.equal(searchKnowledgeBase({ query: "PSRCast", categories: [], limit: 3 }).results[0].id, "partnership-psr-inc-2026");
});

test("the PSR partnership answers collaboration questions and carries its verified detail", () => {
  // The record is research, but "who does he collaborate with" routes to COLLABORATION,
  // where the only other record says of itself that it asserts no accepted collaboration.
  const collaborators = searchKnowledgeBase({ query: "who does he collaborate with", categories: [], limit: 5 });
  assert.equal(collaborators.results.some(record => record.id === "partnership-psr-inc-2026"), true);
  assert.equal(searchKnowledgeBase({ query: "", categories: ["COLLABORATION"], limit: 5 })
    .results.some(record => record.id === "partnership-psr-inc-2026"), true);

  const psr = searchKnowledgeBase({ query: "PSR Inc weather forecasting", categories: [], limit: 1 }).results[0];
  const text = `${psr.summary} ${psr.details.join(" ")}`;
  assert.match(text, /Brazil/i);
  assert.match(text, /PSRCast/);
  assert.match(text, /access to PSRCast for his research/i);
  assert.match(text, /not an employer/i);
  assert.equal(psr.verification, "verified");
});
