import { useCallback, useEffect, useMemo, useState } from "react";
import { api, downloadCsv, requestJson } from "./api.js";

const navigation = [
  { id: "discovery", label: "Discovery", icon: "⌕", description: "Find creators" },
  { id: "influencers", label: "Influencers", icon: "◉", description: "Your creator list" },
  { id: "messages", label: "Messages & review", icon: "✉", description: "Prepare outreach" },
  { id: "outreach", label: "Outreach tracker", icon: "↗", description: "Delivery & activity" },
];

function ErrorNotice({ children }) {
  return children ? <div className="notice notice-error" role="alert">{children}</div> : null;
}

function SuccessNotice({ children }) {
  return children ? <div className="notice notice-success" role="status">{children}</div> : null;
}

function Loading({ label = "Loading…" }) {
  return <div className="loading"><span className="spinner" />{label}</div>;
}

function StatusBadge({ status }) {
  const value = (status || "unknown").toLowerCase();
  return <span className={`badge badge-${value.replaceAll("_", "-")}`}>{value.replaceAll("_", " ")}</span>;
}

function Login({ onLogin }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await requestJson("auth/login", { method: "POST", body: { password } });
      onLogin();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-card">
        <Brand />
        <div className="login-copy">
          <span className="eyebrow">YOUR CREATOR WORKSPACE</span>
          <h1>Good outreach starts with good relationships.</h1>
          <p>Sign in to discover creators, review thoughtful messages, and keep every conversation organized.</p>
        </div>
        <form onSubmit={submit} className="form-stack">
          <label htmlFor="dashboard-password">Dashboard password</label>
          <input
            id="dashboard-password"
            autoComplete="current-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <ErrorNotice>{error}</ErrorNotice>
          <button className="button button-primary button-wide" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"} <span aria-hidden="true">→</span>
          </button>
        </form>
        <p className="login-footnote">Private workspace · Access protected</p>
      </div>
      <div className="login-decoration" aria-hidden="true">
        <div className="orbit orbit-one" /><div className="orbit orbit-two" />
        <div className="orbit-dot">✳</div>
        <span className="decoration-note">Make meaningful<br />connections.</span>
      </div>
    </main>
  );
}

function Brand() {
  return (
    <a className="brand" href="/" aria-label="Creator Outreach home">
      <span className="brand-mark">co<span>.</span></span>
      <span className="brand-name">creator<span>outreach</span></span>
    </a>
  );
}

function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionError, setSessionError] = useState("");
  const [activePage, setActivePage] = useState("discovery");

  const checkSession = useCallback(async () => {
    try {
      const response = await requestJson("auth/session");
      setAuthenticated(response.authenticated);
      setSessionError("");
    } catch (error) {
      setSessionError(error.message);
    } finally {
      setCheckingSession(false);
    }
  }, []);

  useEffect(() => { checkSession(); }, [checkSession]);

  async function logout() {
    try {
      await requestJson("auth/logout", { method: "POST" });
      setAuthenticated(false);
      setActivePage("discovery");
    } catch (error) {
      setSessionError(error.message);
    }
  }

  if (checkingSession) return <div className="boot-loading"><Loading label="Opening your workspace…" /></div>;
  if (!authenticated) {
    return (
      <>
        {sessionError && <div className="session-alert"><ErrorNotice>{sessionError}</ErrorNotice></div>}
        <Login onLogin={() => { setSessionError(""); setAuthenticated(true); }} />
      </>
    );
  }

  const page = navigation.find((item) => item.id === activePage);
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <div className="workspace-label">WORKSPACE</div>
        <nav className="nav-list" aria-label="Main navigation">
          {navigation.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activePage === item.id ? "nav-item-active" : ""}`}
              onClick={() => setActivePage(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span className="nav-text"><strong>{item.label}</strong><small>{item.description}</small></span>
              {activePage === item.id && <span className="nav-indicator" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="secure-card">
            <span className="secure-icon">✳</span>
            <div><strong>Thoughtful by design</strong><small>Every message stays human-reviewed.</small></div>
          </div>
          <button className="profile-button" onClick={logout}>
            <span className="avatar">CO</span>
            <span className="profile-info"><strong>Outreach team</strong><small>Sign out</small></span>
            <span className="profile-arrow">↗</span>
          </button>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-separator">/</span><strong>{page.label}</strong></div>
          <div className="topbar-right"><span className="live-dot" />Private workspace<span className="topbar-divider" />Fitness creators</div>
        </header>
        <div className="page-content">
          <div className="page-heading">
            <div><span className="eyebrow">CREATOR OUTREACH / {page.id.toUpperCase()}</span><h1>{page.label}</h1></div>
            <span className="today-label">{new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(new Date())}</span>
          </div>
          {activePage === "discovery" && <DiscoveryPage />}
          {activePage === "influencers" && <InfluencersPage />}
          {activePage === "messages" && <MessagesPage />}
          {activePage === "outreach" && <OutreachPage />}
          <footer className="page-footer"><span>Made for meaningful creator partnerships.</span><span>Review every message before you reach out.</span></footer>
        </div>
      </main>
    </div>
  );
}

function PageIntro({ eyebrow, title, description, children }) {
  return (
    <section className="section-intro">
      <div><span className="section-eyebrow">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>
      {children}
    </section>
  );
}

function DiscoveryPage() {
  const [tab, setTab] = useState("csv");
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [query, setQuery] = useState("fitness creators");
  const [pages, setPages] = useState(1);
  const [instagramUsernames, setInstagramUsernames] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  function chooseFile(candidate) {
    if (!candidate) return;
    if (!candidate.name.toLowerCase().endsWith(".csv")) {
      setFile(null);
      setError("Choose a CSV file.");
    } else if (candidate.size > 4 * 1024 * 1024) {
      setFile(null);
      setError("CSV files must be 4 MB or smaller.");
    } else {
      setFile(candidate);
      setError("");
      setResult(null);
    }
  }

  async function importCsv(event) {
    event.preventDefault();
    if (!file) return;
    setBusy(true); setError(""); setResult(null);
    try {
      const response = await api("discovery/import-csv", { method: "POST", body: file });
      setResult(await response.json());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function discover(event) {
    event.preventDefault();
    setBusy(true); setError(""); setResult(null);
    try {
      setResult(await requestJson("discovery/youtube", { method: "POST", body: { query, pages: Number(pages) } }));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function discoverInstagram(event) {
    event.preventDefault();
    const usernames = instagramUsernames.split(/[\n,\s]+/).map((value) => value.trim()).filter(Boolean);
    setBusy(true); setError(""); setResult(null);
    try {
      setResult(await requestJson("discovery/instagram/apify", { method: "POST", body: { usernames } }));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageIntro eyebrow="GROW YOUR CREATOR LIST" title="Start with the right people." description="Import creators from CSV, search YouTube, or fetch Instagram profile details through Apify.">
        <div className="intro-stat"><span className="stat-spark">✳</span><span><strong>Find your next</strong><small>great partnership</small></span></div>
      </PageIntro>
      <div className="discovery-grid">
        <section className="panel discovery-panel">
          <div className="tab-switch" role="tablist" aria-label="Discovery source">
            <button role="tab" aria-selected={tab === "csv"} className={tab === "csv" ? "tab-active" : ""} onClick={() => { setTab("csv"); setResult(null); setError(""); }}>Import CSV<span>01</span></button>
            <button role="tab" aria-selected={tab === "youtube"} className={tab === "youtube" ? "tab-active" : ""} onClick={() => { setTab("youtube"); setResult(null); setError(""); }}>YouTube search<span>02</span></button>
            <button role="tab" aria-selected={tab === "instagram"} className={tab === "instagram" ? "tab-active" : ""} onClick={() => { setTab("instagram"); setResult(null); setError(""); }}>Instagram via Apify<span>03</span></button>
          </div>
          {tab === "csv" ? (
            <form onSubmit={importCsv} className="discovery-form">
              <span className="form-step">01 / IMPORT EXISTING DATA</span>
              <h3>Bring your creator list.</h3>
              <p>Upload a CSV with at least <code>platform</code> and <code>username</code> columns. You can include bio, profile URL, follower count, email, and location too.</p>
              <label
                className={`file-drop ${dragging ? "file-drop-dragging" : ""}`}
                onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => { event.preventDefault(); setDragging(false); chooseFile(event.dataTransfer.files?.[0]); }}
              >
                <input type="file" accept=".csv,text/csv" onChange={(event) => chooseFile(event.target.files?.[0])} />
                <span className="upload-icon">↑</span>
                <strong>{file ? file.name : "Choose a CSV file"}</strong>
                <small>{file ? `${(file.size / 1024).toFixed(1)} KB · Ready to import` : "or drag and drop it here"}</small>
                <span className="file-types">CSV · MAX 4 MB</span>
              </label>
              <button className="button button-primary" type="submit" disabled={!file || busy}>{busy ? "Importing…" : "Import creators"}<span>→</span></button>
            </form>
          ) : tab === "youtube" ? (
            <form onSubmit={discover} className="discovery-form">
              <span className="form-step">02 / PUBLIC CHANNEL SEARCH</span>
              <h3>Find your niche on YouTube.</h3>
              <p>Search public channel data using your configured YouTube Data API key. Metrics may not be available for every profile.</p>
              <label htmlFor="youtube-query">Search query</label>
              <input id="youtube-query" value={query} onChange={(event) => setQuery(event.target.value)} required maxLength={200} />
              <label htmlFor="youtube-pages">Search pages <span className="label-hint">Up to 50 channels per page</span></label>
              <select id="youtube-pages" value={pages} onChange={(event) => setPages(event.target.value)}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} {n === 1 ? "page" : "pages"}</option>)}</select>
              <button className="button button-primary" type="submit" disabled={busy || !query.trim()}>{busy ? "Searching…" : "Search YouTube"}<span>→</span></button>
              <small className="form-footnote">Uses your YouTube API quota. Search only for public channel data.</small>
            </form>
          ) : (
            <form onSubmit={discoverInstagram} className="discovery-form">
              <span className="form-step">03 / PUBLIC INSTAGRAM PROFILES</span>
              <h3>Import profiles through Apify.</h3>
              <p>Enter Instagram usernames or profile URLs, one per line or separated by commas. Apify fetches public profile details and this app stores them in your creator list.</p>
              <label htmlFor="instagram-usernames">Usernames or profile URLs <span className="label-hint">Up to 100 per run</span></label>
              <textarea id="instagram-usernames" rows="6" value={instagramUsernames} onChange={(event) => setInstagramUsernames(event.target.value)} placeholder={'creatorname\nhttps://www.instagram.com/anothercreator/'} />
              <button className="button button-primary" type="submit" disabled={busy || !instagramUsernames.trim()}>{busy ? "Fetching profiles…" : "Fetch Instagram profiles"}<span>→</span></button>
              <small className="form-footnote">Requires APIFY_API_TOKEN in the backend environment. Apify usage may incur charges.</small>
            </form>
          )}
        </section>
        <aside className="discovery-aside">
          <div className="aside-art"><span className="art-sun">✳</span><span className="art-line art-line-one" /><span className="art-line art-line-two" /><span className="art-word">good<br />people,<br /><em>good work.</em></span><span className="art-caption">THE PARTNERSHIP STARTS HERE</span></div>
          <div className="aside-note"><span className="note-number">01</span><div><strong>Quality over quantity.</strong><p>Each profile is checked against your fitness niche and follower criteria, with clear reasons for every result.</p></div></div>
        </aside>
      </div>
      <ErrorNotice>{error}</ErrorNotice>
      {result && <div className="result-card"><span className="result-check">✓</span><div><strong>{tab === "csv" ? "Import complete" : tab === "instagram" ? "Apify profile lookup complete" : "Search complete"}</strong><p>{tab === "csv" ? `Imported ${result.imported} of ${result.total_rows} rows · ${result.duplicates} duplicates · ${result.invalid} invalid.` : tab === "instagram" ? `Received ${result.profiles_received} profiles · ${result.imported} new profiles · ${result.duplicates} duplicates.` : `Found ${result.channel_ids} channels · ${result.imported} new profiles · ${result.duplicates} duplicates.`}</p>{result.errors?.length > 0 && <ul className="import-errors">{result.errors.map((item, index) => <li key={`${item.row}-${index}`}>Row {item.row}: {item.error}</li>)}</ul>}</div></div>}
      <div className="info-strip"><span className="info-icon">i</span><span><strong>Creator data stays grounded.</strong> Instagram imports require supplied profile URLs or usernames. Missing emails and engagement metrics remain unavailable instead of being guessed. Confirm creator details independently before outreach.</span></div>
    </>
  );
}

function InfluencersPage() {
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("All");
  const [qualification, setQualification] = useState("All");
  const [creators, setCreators] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNotice, setEmailNotice] = useState("");

  const load = useCallback(async (event) => {
    event?.preventDefault();
    setLoading(true); setError("");
    const params = new URLSearchParams({ limit: "500" });
    if (search.trim()) params.set("search", search.trim());
    if (platform !== "All") params.set("platform", platform.toLowerCase());
    if (qualification !== "All") params.set("qualification", qualification);
    try {
      setCreators(await requestJson(`influencers?${params}`));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, [search, platform, qualification]);

  useEffect(() => { load(); }, [load]);
  const accepted = useMemo(() => creators.filter((c) => c.qualification.overall_status === "accepted").length, [creators]);

  async function findEmails() {
    setEmailBusy(true); setError(""); setEmailNotice("");
    try {
      const result = await requestJson("discovery/emails/instagram", {
        method: "POST",
        body: { limit: 100 },
      });
      setEmailNotice(`Instagram lookup checked ${result.processed} profiles: ${result.emails_found} public emails found, ${result.not_found_or_unavailable} not found or unavailable.`);
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setEmailBusy(false);
    }
  }

  return (
    <>
      <PageIntro eyebrow="YOUR CREATOR DIRECTORY" title="People, not just profiles." description="Search your creator list and see exactly why each profile is or isn't a fit.">
        <div className="directory-actions">
          <button className="button button-outline" disabled={emailBusy} onClick={() => findEmails()}>{emailBusy ? "Looking up…" : "Find Instagram emails"}</button>
          <button className="button button-outline" onClick={() => downloadCsv("exports/influencers", "influencers.csv").catch((e) => setError(e.message))}>↓ <span>Export CSV</span></button>
        </div>
      </PageIntro>
      <section className="panel directory-panel">
        <form className="filter-bar" onSubmit={load}>
          <label className="search-field"><span>⌕</span><input aria-label="Search creators" placeholder="Search name, username, niche or bio" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <label className="select-field"><span>Platform</span><select value={platform} onChange={(event) => setPlatform(event.target.value)}><option>All</option><option value="youtube">YouTube</option><option value="instagram">Instagram</option></select></label>
          <label className="select-field"><span>Qualification</span><select value={qualification} onChange={(event) => setQualification(event.target.value)}><option>All</option><option value="accepted">Accepted</option><option value="rejected">Rejected</option><option value="needs_review">Needs review</option></select></label>
          <button className="button button-dark filter-submit" type="submit">Apply filters</button>
        </form>
        {emailNotice && <SuccessNotice>{emailNotice}</SuccessNotice>}
        <p className="form-footnote">Email lookups use Apify and may consume paid Actor usage. Only emails explicitly returned by the Actor are saved.</p>
        <div className="directory-summary"><div><strong>{creators.length}</strong><span>profiles</span></div><i /><div><strong>{accepted}</strong><span>qualified</span></div><span className="directory-hint">Most recently discovered first</span></div>
        <ErrorNotice>{error}</ErrorNotice>
        {loading ? <Loading label="Loading creator profiles…" /> : creators.length ? (
          <div className="table-scroll"><table><thead><tr><th>CREATOR</th><th>PLATFORM</th><th>FOLLOWERS</th><th>NICHE</th><th>EMAIL</th><th>QUALIFICATION</th><th>PROFILE</th></tr></thead><tbody>
            {creators.map((creator) => <tr key={creator.id}>
              <td><div className="creator-cell"><span className="creator-avatar">{(creator.display_name || creator.username || "?").slice(0, 1).toUpperCase()}</span><span><strong>{creator.display_name || creator.username}</strong><small>@{creator.username}</small></span></div></td>
              <td><span className="platform-label">{creator.platform}</span></td>
              <td className="followers">{creator.followers_count == null ? "—" : creator.followers_count.toLocaleString()}</td>
              <td>{creator.niche || <span className="muted">—</span>}</td>
              <td>{creator.email || <span className="muted">Not Found</span>}</td>
              <td><div className="qualification-cell"><StatusBadge status={creator.qualification.overall_status} /><small>{creator.qualification.filter_reasons?.join("; ") || creator.qualification.niche_reason}</small></div></td>
              <td>{creator.profile_url ? <a className="external-link" href={creator.profile_url} target="_blank" rel="noreferrer" aria-label={`Open ${creator.username}'s profile`}>↗</a> : <span className="muted">—</span>}</td>
            </tr>)}
          </tbody></table></div>
        ) : <div className="empty-state"><span className="empty-icon">◉</span><h3>No creators found</h3><p>Try changing your filters, or discover profiles from the Discovery page.</p></div>}
        <div className="table-footnote"><span>Showing up to 500 profiles</span><span>Qualification is based on configured fitness rules</span></div>
      </section>
    </>
  );
}

function MessagesPage() {
  const [campaigns, setCampaigns] = useState([]);
  const [campaignId, setCampaignId] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const loadCampaigns = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const items = await requestJson("campaigns");
      setCampaigns(items);
      setCampaignId((current) => items.some((item) => String(item.id) === String(current)) ? current : String(items[0]?.id || ""));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadCampaigns(); }, [loadCampaigns]);
  useEffect(() => {
    if (!campaignId) { setMessages([]); return; }
    let active = true;
    requestJson(`messages?campaign_id=${campaignId}`)
      .then((items) => { if (active) setMessages(items); })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [campaignId]);

  async function createCampaign(event) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const campaign = await requestJson("campaigns", { method: "POST", body: { name, niche: "fitness", description } });
      setNotice("Campaign created. You're ready to prepare thoughtful messages.");
      setName(""); setDescription("");
      await loadCampaigns();
      setCampaignId(String(campaign.id));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function generateMessages() {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await requestJson(`campaigns/${campaignId}/messages/generate`, { method: "POST" });
      setNotice(`${response.messages.length} messages ready for review.`);
      setMessages(await requestJson(`messages?campaign_id=${campaignId}`));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateMessage(messageId, subject, body) {
    setBusy(true); setError(""); setNotice("");
    try {
      await requestJson(`messages/${messageId}`, { method: "PATCH", body: { subject: subject || null, body } });
      setNotice("Draft saved and logged.");
      setEditing(null);
      setMessages(await requestJson(`messages?campaign_id=${campaignId}`));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function approveMessage(messageId) {
    setBusy(true); setError(""); setNotice("");
    try {
      await requestJson(`messages/${messageId}/approve`, { method: "POST" });
      setNotice("Message approved.");
      setMessages(await requestJson(`messages?campaign_id=${campaignId}`));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  const currentCampaign = campaigns.find((campaign) => String(campaign.id) === campaignId);
  const drafts = messages.filter((message) => message.status === "draft").length;
  return (
    <>
      <PageIntro eyebrow="MAKE IT PERSONAL" title="Good messages feel human." description="Create a campaign, generate grounded drafts, and give every message a careful read before approval.">
        {campaigns.length > 0 && <div className="message-stat"><strong>{drafts}</strong><span>drafts to review</span></div>}
      </PageIntro>
      <ErrorNotice>{error}</ErrorNotice><SuccessNotice>{notice}</SuccessNotice>
      <div className="campaign-layout">
        <section className="panel campaign-panel">
          <div className="panel-header"><div><span className="section-eyebrow">CAMPAIGN SETUP</span><h3>Set the context.</h3></div><span className="step-pill">01</span></div>
          <form onSubmit={createCampaign} className="form-stack">
            <label htmlFor="campaign-name">Campaign name</label>
            <input id="campaign-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Summer movement series" maxLength={200} required />
            <label htmlFor="campaign-niche">Campaign niche</label><input id="campaign-niche" value="Fitness" disabled />
            <label htmlFor="campaign-description">A little more context <span className="label-hint">Optional</span></label>
            <textarea id="campaign-description" rows="3" maxLength={2000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What makes this partnership a good fit?" />
            <button className="button button-outline button-wide" disabled={busy}>{busy ? "Saving…" : "Create campaign"}<span>＋</span></button>
          </form>
          <div className="campaign-list">
            <span className="section-eyebrow">YOUR CAMPAIGNS · {campaigns.length}</span>
            {campaigns.map((campaign) => <button key={campaign.id} onClick={() => setCampaignId(String(campaign.id))} className={`campaign-option ${campaignId === String(campaign.id) ? "campaign-selected" : ""}`}><span className="campaign-option-icon">✳</span><span><strong>{campaign.name}</strong><small>{campaign.niche} · {new Date(campaign.created_at).toLocaleDateString()}</small></span><span className="campaign-chevron">→</span></button>)}
            {!loading && campaigns.length === 0 && <p className="muted small-copy">Your campaigns will appear here.</p>}
          </div>
        </section>
        <section className="panel message-workspace">
          <div className="panel-header"><div><span className="section-eyebrow">WRITE & REVIEW</span><h3>{currentCampaign?.name || "Your message workspace"}</h3></div>{currentCampaign && <StatusBadge status={currentCampaign.status} />}</div>
          {!currentCampaign ? (
            <div className="empty-state compact"><span className="empty-icon">✉</span><h3>Start with a campaign.</h3><p>Create a fitness campaign to generate messages for qualified creators.</p></div>
          ) : (
            <>
              <div className="campaign-context"><span className="context-icon">✳</span><span><strong>Only qualified creators receive drafts.</strong><small>Fitness is currently the supported niche. Review each message and creator details before approval.</small></span></div>
              <button className="button button-primary generate-button" onClick={generateMessages} disabled={busy}>{busy ? "Preparing messages…" : "✳  Generate messages for qualified creators"}<span>→</span></button>
              {loading ? <Loading /> : messages.length === 0 ? <div className="empty-state compact"><span className="empty-icon">✧</span><h3>No messages yet.</h3><p>Generate messages for the creators who meet your qualification criteria.</p></div> : (
                <div className="message-list">
                  {messages.map((message) => <MessageCard key={message.id} message={message} editing={editing === message.id} busy={busy} onEdit={() => setEditing(message.id)} onCancel={() => setEditing(null)} onSave={(subject, body) => updateMessage(message.id, subject, body)} onApprove={() => approveMessage(message.id)} />)}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}

function MessageCard({ message, editing, busy, onEdit, onCancel, onSave, onApprove }) {
  const creator = message.influencer;
  const [subject, setSubject] = useState(message.subject || "");
  const [body, setBody] = useState(message.body);
  useEffect(() => { setSubject(message.subject || ""); setBody(message.body); }, [message]);
  return (
    <article className="message-card">
      <div className="message-card-head">
        <div className="creator-cell"><span className="creator-avatar">{(creator.display_name || creator.username).slice(0, 1).toUpperCase()}</span><span><strong>{creator.display_name || creator.username}</strong><small>{creator.email || "No email recorded"} · {message.channel === "email" ? "Email" : "Instagram DM"}</small></span></div>
        <StatusBadge status={message.status} />
      </div>
      {editing ? (
        <form className="message-editor" onSubmit={(event) => { event.preventDefault(); onSave(subject, body); }}>
          {message.channel === "email" && <><label htmlFor={`subject-${message.id}`}>Email subject</label><input id={`subject-${message.id}`} value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={300} required /></>}
          <label htmlFor={`body-${message.id}`}>Message</label><textarea id={`body-${message.id}`} value={body} onChange={(event) => setBody(event.target.value)} rows={6} maxLength={3000} required />
          <div className="editor-actions"><button type="button" className="button button-text" onClick={onCancel}>Cancel</button><button className="button button-primary" disabled={busy}>Save edits <span>→</span></button></div>
        </form>
      ) : (
        <div className="message-preview">{message.subject && <strong className="message-subject">{message.subject}</strong>}<p>{message.body}</p></div>
      )}
      {!editing && message.status === "draft" && <div className="message-actions"><button className="button button-outline" onClick={onEdit} disabled={busy}>Edit draft</button><button className="button button-primary" onClick={onApprove} disabled={busy}>Approve message <span>→</span></button></div>}
      {!editing && message.status !== "draft" && message.approved_at && <div className="message-approved">Approved {new Date(message.approved_at).toLocaleString()}</div>}
    </article>
  );
}

function OutreachPage() {
  const [messages, setMessages] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmed, setConfirmed] = useState({});
  const [sendConfirmed, setSendConfirmed] = useState({});

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [allMessages, log] = await Promise.all([requestJson("messages"), requestJson("outreach/logs?limit=500")]);
      setMessages(allMessages); setHistory(log);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(messageId, action, body) {
    setBusyId(messageId); setError(""); setNotice("");
    try {
      await requestJson(`outreach/${messageId}/${action}`, { method: "POST", ...(body ? { body } : {}) });
      setNotice("Outreach status updated and logged.");
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusyId(null);
    }
  }

  const queued = messages.filter((m) => ["approved", "sending", "send_unknown", "failed", "dry_run"].includes(m.status)).length;
  return (
    <>
      <PageIntro eyebrow="DELIVERY, WITH CARE" title="Every conversation, accounted for." description="Track reviewed drafts and delivery. Email is opt-in; Instagram messages are always sent manually.">
        <div className="message-stat"><strong>{queued}</strong><span>in the tracker</span></div>
      </PageIntro>
      <div className="safety-banner"><span className="safety-icon">!</span><p><strong>A human stays in control.</strong> Real email requires explicit configuration and per-message confirmation. Instagram DMs must be sent manually.</p></div>
      <ErrorNotice>{error}</ErrorNotice><SuccessNotice>{notice}</SuccessNotice>
      <section className="panel outreach-panel">
        <div className="panel-header"><div><span className="section-eyebrow">MESSAGE DELIVERY</span><h3>Outreach messages <span className="inline-count">{messages.length}</span></h3></div><button className="button button-outline" onClick={() => downloadCsv("exports/outreach", "outreach_history.csv").catch((e) => setError(e.message))}>↓ <span>Export activity</span></button></div>
        {loading ? <Loading label="Loading outreach…" /> : messages.length ? <div className="outreach-list">{messages.map((message) => <OutreachCard key={message.id} message={message} busy={busyId === message.id} confirmed={Boolean(confirmed[message.id])} sendConfirmed={Boolean(sendConfirmed[message.id])} onConfirm={(value) => setConfirmed((current) => ({ ...current, [message.id]: value }))} onSendConfirm={(value) => setSendConfirmed((current) => ({ ...current, [message.id]: value }))} onAction={(action, body) => act(message.id, action, body)} />)}</div> : <div className="empty-state compact"><span className="empty-icon">↗</span><h3>Nothing to track just yet.</h3><p>Messages will appear here after you generate them in Messages & review.</p></div>}
      </section>
      <section className="panel activity-panel">
        <div className="panel-header"><div><span className="section-eyebrow">THE PAPER TRAIL</span><h3>Activity log <span className="inline-count">{history.length}</span></h3></div></div>
        {history.length ? <div className="table-scroll"><table><thead><tr><th>EVENT</th><th>CREATOR</th><th>CAMPAIGN</th><th>CHANNEL</th><th>STATUS</th><th>WHEN</th></tr></thead><tbody>{history.map((item) => <tr key={item.id}><td><strong className="event-label">{item.event_type.replaceAll("_", " ")}</strong>{item.details && <small className="event-details">{item.details}</small>}</td><td>{item.creator}</td><td>{item.campaign}</td><td>{item.channel === "instagram_dm" ? "Instagram DM" : item.channel}</td><td><StatusBadge status={item.message_status} /></td><td className="date-cell">{new Date(item.created_at).toLocaleString()}</td></tr>)}</tbody></table></div> : <p className="activity-empty">No activity has been logged yet.</p>}
      </section>
    </>
  );
}

function OutreachCard({ message, busy, confirmed, sendConfirmed, onConfirm, onSendConfirm, onAction }) {
  const creator = message.influencer;
  const uncertain = ["sending", "send_unknown"].includes(message.status);
  const emailActionable = message.channel === "email" && ["approved", "dry_run", "failed", "send_unknown", "sending"].includes(message.status);
  return (
    <article className="outreach-card">
      <div className="outreach-main">
        <div className="creator-cell"><span className="creator-avatar">{(creator.display_name || creator.username).slice(0, 1).toUpperCase()}</span><span><strong>{creator.display_name || creator.username}</strong><small>Campaign #{message.campaign_id} · {creator.email || "No email recorded"} · #{message.id}</small></span></div>
        <div className="outreach-badges"><StatusBadge status={message.status} /><span className="channel-tag">{message.channel === "instagram_dm" ? "Instagram DM" : "Email"}</span></div>
      </div>
      <div className="outreach-copy">{message.subject && <strong>{message.subject}</strong>}<p>{message.body}</p></div>
      {emailActionable && (
        <div className="outreach-control">
          {uncertain ? (
            <div className="uncertain-box"><strong>Delivery may have reached Gmail.</strong><p>Check the sender mailbox before trying again.</p>
              {message.status === "sending" ? <button className="button button-outline" disabled={busy} onClick={() => onAction("reconcile")}>Mark stale attempt as uncertain</button> : <><label className="confirm-line"><input type="checkbox" checked={confirmed} onChange={(event) => onConfirm(event.target.checked)} />I checked Gmail and confirmed this message was not sent.</label><button className="button button-outline" disabled={busy || !confirmed} onClick={() => onAction("reconcile", { confirmed_not_sent: true })}>Confirm not sent and allow reviewed retry</button></>}
            </div>
          ) : (
            <div className="outreach-buttons">
              {["approved", "failed"].includes(message.status) && <button className="button button-outline" disabled={busy} onClick={() => onAction("dry-run")}>Record dry run</button>}
              {["approved", "failed"].includes(message.status) && <label className="confirm-line"><input type="checkbox" checked={sendConfirmed} onChange={(event) => onSendConfirm(event.target.checked)} />I reviewed the recipient and approve sending this email.</label>}
              {["approved", "failed"].includes(message.status) && <button className="button button-primary" disabled={busy || !sendConfirmed} onClick={() => onAction("send")}>{busy ? "Sending…" : "Send email"} <span>→</span></button>}
              {["dry_run"].includes(message.status) && <p className="muted small-copy">Dry run recorded. No email was sent.</p>}
            </div>
          )}
        </div>
      )}
      {message.channel === "instagram_dm" && message.status === "approved" && <div className="outreach-control manual-control"><span>Copy this draft and send it manually in Instagram.</span><button className="button button-outline" disabled={busy} onClick={() => onAction("mark-dm-sent")}>Mark manually sent <span>→</span></button></div>}
      {message.channel === "instagram_dm" && message.status === "draft" && <div className="outreach-control"><span>Approve this message on Messages & review before sending it manually.</span></div>}
    </article>
  );
}

export default App;
