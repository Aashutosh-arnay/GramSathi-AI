import { useEffect, useRef, useState } from "react";
import { auth, chat, createConversation, history } from "./api.js";

const T = {
  hi: {
    tag: "आपका डिजिटल ग्रामसाथी", sub: "खेती, सरकारी योजनाओं और ज़मीन-कानून की जानकारी — सरल भाषा में, भरोसेमंद स्रोतों के साथ।",
    login: "लॉग इन", register: "खाता बनाएँ", name: "आपका नाम", email: "ईमेल", pass: "पासवर्ड", haveNo: "खाता नहीं है? खाता बनाएँ", haveYes: "पहले से खाता है? लॉग इन करें",
    about: "हमारे बारे में", features: "सुविधाएँ", contact: "संपर्क", getStarted: "शुरू करें", learnMore: "और जानें", impact: "किसानों और नागरिकों के लिए भरोसेमंद AI सहायता", why: "ग्रामसाथी AI क्यों?", farmLabel: "स्मार्ट खेती, बेहतर कल", nyLabel: "अपने अधिकार जानें", farmer: "किसान", citizen: "नागरिक", welcome: "नमस्ते", dashboard: "डैशबोर्ड", quickLinks: "ज़रूरी लिंक", recent: "हाल की गतिविधि", viewAll: "सभी देखें", help: "मदद चाहिए?", voice: "वॉइस असिस्टेंट", notification: "सूचनाएँ", profile: "प्रोफ़ाइल", settings: "सेटिंग्स", schemes: "सरकारी योजनाएँ", helpline: "हेल्पलाइन", notices: "ज़रूरी सूचनाएँ", landingTitle: "ग्रामीण भारत की", growth: "प्रगति के लिए तकनीक", landingSub: "किसानों और नागरिकों के लिए स्मार्ट समाधान — AI की मदद से, आसान भाषा में।", homeTitle: "सही जानकारी। आसान भाषा में।", homeSub: "खेती, सरकारी योजनाओं और कानूनी अधिकारों के लिए भरोसेमंद मदद—एक ही जगह।", selectAssistant: "सहायक चुनें", askPlaceholder: "फसल, योजना या अपने अधिकारों के बारे में पूछें…", companions: "आपके डिजिटल साथी", quickActions: "त्वरित सेवाएँ", motto: "AI का साथ, हर गाँव के साथ", accessible: "सरल और सुलभ", popular: "लोकप्रिय सवाल", tipTitle: "काम की बात", tipText: "बेहतर सलाह के लिए फसल, गाँव और समस्या का साफ़ विवरण दें।", rightsQuote: "अपने अधिकार जानें, सशक्त बनें",
    hello: "नमस्ते", pick: "आप किस बारे में पूछना चाहते हैं?", history: "पुरानी बातचीत", logout: "बाहर निकलें", home: "होम", startChat: "सवाल पूछें", recentEmpty: "आपकी बातचीत यहाँ दिखाई देगी।", loadingRecent: "बातचीत लोड हो रही है…",
    farmT: "खेती के सवाल", farmD: "फसल, मिट्टी, सिंचाई, खाद और रोग-कीट की सामान्य जानकारी",
    nyT: "योजना और ज़मीन-कानून", nyD: "सरकारी योजनाएँ, ज़मीन के कागज़ और आम प्रशासनिक प्रक्रियाएँ",
    ask: "अपना सवाल लिखें…", send: "भेजें", think: "जानकारी खोज रहे हैं…", sources: "स्रोत", empty: "अभी कोई बातचीत नहीं है।", back: "वापस",
    ok: "सत्यापित स्रोतों पर आधारित", partial: "कुछ जानकारी और चाहिए", no: "पर्याप्त सत्यापित जानकारी नहीं मिली",
    farmN: "यह सामान्य जानकारी है, स्थानीय कृषि विशेषज्ञ की जाँच का विकल्प नहीं।", nyN: "यह जानकारी समझाने के लिए है — कानूनी सलाह या सरकारी पात्रता निर्णय नहीं।",
    err: "कुछ गड़बड़ हुई। कृपया दोबारा कोशिश करें।", new: "नई बातचीत",
    fq: ["मेरे गेहूं के पत्तों पर पीले धब्बे हैं", "धान की रोपाई का सही समय क्या है?"], nq: ["ज़मीन के अधिकार कैसे पता करें?", "घरेलू हिंसा से मदद कैसे लें?", "सरकारी योजना के लिए पात्रता क्या है?", "कानूनी दस्तावेज़ कहाँ मिलेंगे?"],
    askQuery: "सवाल पूछें", cropDiagnosis: "फसल की पहचान", schemesBenefits: "योजनाएँ और लाभ", weatherInfo: "मौसम की जानकारी", marketPrices: "बाज़ार भाव", legalRights: "कानूनी अधिकार", lawsActs: "कानून और नियम", documentHelp: "दस्तावेज़ सहायता", trackCase: "मामले की जानकारी", farmPrompt: "खेती के बारे में कुछ भी पूछें…", nyayaPrompt: "अपने अधिकारों के बारे में पूछें…", farmWelcome: "खेती के बारे में कुछ भी पूछें…", farmSubtitle: "आसान भाषा में खेती की सलाह पाएँ", nyayaWelcome: "अपने अधिकारों की जानकारी पाएँ", nyayaSubtitle: "कानून और सरकारी प्रक्रियाओं की जानकारी आसान भाषा में",
    farmTools: [
      { icon: "✦", label: "नया सवाल", prompt: "मुझे खेती के बारे में सलाह चाहिए" },
      { icon: "🌿", label: "फसल की पहचान", prompt: "मेरी फसल में कौन सा रोग या कीट हो सकता है?" },
      { icon: "🏛️", label: "योजनाएँ और लाभ", prompt: "किसानों के लिए कौन सी सरकारी योजनाएँ उपलब्ध हैं?" },
      { icon: "☁️", label: "मौसम की जानकारी", prompt: "मेरे इलाके के लिए खेती के मौसम की सलाह दें" },
      { icon: "📈", label: "बाज़ार भाव", prompt: "अपनी फसल के बाज़ार भाव की जानकारी कैसे पाऊँ?" },
    ],
    nyayaTools: [
      { icon: "✦", label: "सवाल पूछें", prompt: "मुझे अपने कानूनी अधिकारों के बारे में जानकारी चाहिए" },
      { icon: "⚖️", label: "कानूनी अधिकार", prompt: "मेरे कानूनी अधिकार क्या हैं?" },
      { icon: "📚", label: "कानून और नियम", prompt: "इस विषय से जुड़े कानून और नियम समझाएँ" },
      { icon: "📄", label: "दस्तावेज़ सहायता", prompt: "इस सरकारी प्रक्रिया के लिए कौन से दस्तावेज़ चाहिए?" },
      { icon: "⌕", label: "मामले की जानकारी", prompt: "अपने मामले की स्थिति की जानकारी कैसे प्राप्त करूँ?" },
    ],
  },
  en: {
    tag: "Your digital GramSathi", sub: "Farming, government schemes and land-law information — in simple language, backed by trusted sources.",
    login: "Log in", register: "Create account", name: "Your name", email: "Email", pass: "Password", haveNo: "No account? Create one", haveYes: "Already have an account? Log in",
    about: "About", features: "Features", contact: "Contact", getStarted: "Get started", learnMore: "Learn more", impact: "Trusted AI support for farmers and citizens", why: "Why GramSathi AI?", farmLabel: "Smarter farming, better tomorrow", nyLabel: "Know your rights", farmer: "Farmers", citizen: "Citizens", welcome: "Namaste", dashboard: "Dashboard", quickLinks: "Quick links", recent: "Recent activity", viewAll: "View all", help: "Need help?", voice: "Voice assistant", notification: "Notifications", profile: "Profile", settings: "Settings", schemes: "Govt. schemes", helpline: "Helpline", notices: "Important notices", landingTitle: "Technology for", growth: "Rural India's Growth", landingSub: "Smart solutions for farmers and citizens — with the power of AI.", homeTitle: "Right information. In your language.", homeSub: "Trusted help with farming, government schemes, and legal rights—all in one place.", selectAssistant: "Choose an assistant", askPlaceholder: "Ask about crops, schemes, or your rights…", companions: "Your digital companions", quickActions: "Quick actions", motto: "AI ka saath, har gaon ke saath", accessible: "Simple and accessible", popular: "Popular queries", tipTitle: "Good to know", tipText: "For better advice, include your crop, village, and a clear description of the issue.", rightsQuote: "Know your rights, empower yourself",
    hello: "Namaste", pick: "What would you like to ask about?", history: "Past chats", logout: "Log out", home: "Home", startChat: "Ask a question", recentEmpty: "Your conversations will appear here.", loadingRecent: "Loading recent chats…",
    farmT: "Farming questions", farmD: "General info on crops, soil, irrigation, fertilizer, pests and diseases",
    nyT: "Schemes & land law", nyD: "Government schemes, land documents and common administrative procedures",
    ask: "Type your question…", send: "Send", think: "Searching verified documents…", sources: "Sources", empty: "No conversations yet.", back: "Back",
    ok: "Based on verified sources", partial: "More details needed", no: "Not enough verified information found",
    farmN: "General information only — not a substitute for local expert diagnosis.", nyN: "Explanatory only — not legal advice or an official eligibility decision.",
    err: "Something went wrong. Please try again.", new: "New chat",
    fq: ["Yellow spots on my wheat leaves", "When should I transplant paddy?"], nq: ["How can I check my land rights?", "How can I get help with domestic violence?", "What are the eligibility rules for a government scheme?", "Where can I get legal documents?"],
    askQuery: "Ask a question", cropDiagnosis: "Crop diagnosis", schemesBenefits: "Schemes & benefits", weatherInfo: "Weather information", marketPrices: "Market prices", legalRights: "Legal rights", lawsActs: "Laws & acts", documentHelp: "Document help", trackCase: "Track a case", farmPrompt: "Ask anything about farming…", nyayaPrompt: "Ask about your rights…", farmWelcome: "Ask anything about farming…", farmSubtitle: "Get expert advice in simple language", nyayaWelcome: "Get simple, reliable information about your rights", nyayaSubtitle: "Understand laws and government processes in plain language",
    farmTools: [
      { icon: "✦", label: "New query", prompt: "I need advice about farming" },
      { icon: "🌿", label: "Crop diagnosis", prompt: "What disease or pest could be affecting my crop?" },
      { icon: "🏛️", label: "Schemes & benefits", prompt: "Which government schemes are available for farmers?" },
      { icon: "☁️", label: "Weather information", prompt: "Give me weather advice for farming in my area" },
      { icon: "📈", label: "Market prices", prompt: "How can I find the market price for my crop?" },
    ],
    nyayaTools: [
      { icon: "✦", label: "Ask a question", prompt: "I need information about my legal rights" },
      { icon: "⚖️", label: "Legal rights", prompt: "What are my legal rights?" },
      { icon: "📚", label: "Laws & acts", prompt: "Explain the laws and rules related to this matter" },
      { icon: "📄", label: "Document help", prompt: "Which documents are required for this government process?" },
      { icon: "⌕", label: "Track a case", prompt: "How can I check the status of my case?" },
    ],
  },
};
const A = { farm: { icon: "🌾", cls: "farm", t: "FarmSathi", d: "farmD", h: "farmT", n: "farmN", q: "fq" }, nyaya: { icon: "⚖️", cls: "nyaya", t: "NyayaSathi", d: "nyD", h: "nyT", n: "nyN", q: "nq" } };
const answerStatuses = {
  supported: "sufficient",
  needs_clarification: "partial",
  insufficient_information: "insufficient",
};
const toUiMessage = (message) => ({
  role: message.role,
  content: message.content || "",
  sources: message.sources || [],
  status: message.status || answerStatuses[message.answerStatus] || "insufficient",
  followup:
    message.followup ??
    (message.answerStatus === "needs_clarification" ||
      Boolean(message.followUpQuestions?.length)),
  followUpQuestions: message.followUpQuestions || [],
  disclaimer: message.disclaimer || null,
});

export default function App() {
  const [lang, setLang] = useState(localStorage.getItem("gs_lang") || "hi");
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem("gs_user") || "null"));
  const [view, setView] = useState(() => localStorage.getItem("gs_user") ? "home" : "landing");
  const [authMode, setAuthMode] = useState("login");
  const [asst, setAsst] = useState(null);
  const [conversationId, setConversationId] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [chatDraft, setChatDraft] = useState("");
  const t = T[lang];
  useEffect(() => { localStorage.setItem("gs_lang", lang); document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { window.scrollTo(0, 0); }, [view]);

  const enter = ({ token, user }) => { localStorage.setItem("gs_token", token); localStorage.setItem("gs_user", JSON.stringify(user)); setUser(user); setConversationId(null); setView("home"); };
  const leave = () => { localStorage.removeItem("gs_token"); localStorage.removeItem("gs_user"); setUser(null); setConversationId(null); setMsgs([]); setView("landing"); };
  const open = (a, id = null, m = []) => { setAsst(a); setConversationId(id); setMsgs(m.map(toUiMessage)); setChatDraft(""); setView("chat"); };
  const ask = (message, assistant) => { setAsst(assistant); setConversationId(null); setMsgs([]); setChatDraft(message); setView("chat"); };
  const showAuth = (mode = "login") => { setAuthMode(mode); setView("auth"); };

  return (
    <div className={`app ${user ? "app-signed-in" : ""}`}>
      {(!user || view === "history") && <header className="top">
        <button className="brand" onClick={() => setView(user ? "home" : "landing")} aria-label="GramSathi AI home">
          <span className="brand-mark" aria-hidden="true">🌱</span><span><b>GramSathi</b> AI<small>AI ka saath, har gaon ke saath</small></span>
        </button>
        {!user && view === "landing" && <nav className="main-nav" aria-label="Main navigation">
          <button className="nav-active" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>{t.home}</button>
          <a href="#about">{t.about}</a><a href="#features">{t.features}</a><a href="#contact">{t.contact}</a>
        </nav>}
        <div className="actions">
          <div className="seg" role="group" aria-label="Language">
            {["hi", "en"].map((l) => <button key={l} className={lang === l ? "on" : ""} onClick={() => setLang(l)}>{l === "hi" ? "हिंदी" : "EN"}</button>)}
          </div>
          {user ? <><button className="ghost" onClick={() => setView("history")}>🕘 <span className="hide-sm">{t.history}</span></button><button className="ghost" onClick={leave}>⎋ <span className="hide-sm">{t.logout}</span></button></>
            : <button className="primary top-login" onClick={() => showAuth("login")}>{t.login}</button>}
        </div>
      </header>}
      <main>
        {!user ? view === "auth" ? <Auth key={authMode} t={t} lang={lang} initialMode={authMode} onMode={setAuthMode} onDone={enter} onBack={() => setView("landing")} />
          : <Landing t={t} onAuth={showAuth} />
          : view === "home" ? <Home t={t} user={user} lang={lang} setLang={setLang} onLogout={leave} onPick={(a) => open(a)} onAsk={ask} onHistory={() => setView("history")} onOpenConversation={(c, messages) => open(c.module === "farmsathi" ? "farm" : "nyaya", c._id, messages)} />
          : view === "history" ? <History t={t} onOpen={(c, messages) => open(c.module === "farmsathi" ? "farm" : "nyaya", c._id, messages)} onBack={() => setView("home")} />
          : <Chat key={`${asst}-${conversationId || "new"}`} t={t} lang={lang} setLang={setLang} user={user} asst={asst} conversationId={conversationId} initial={msgs} initialPrompt={chatDraft} onBack={() => setView("home")} onHistory={() => setView("history")} onLogout={leave} />}
      </main>
    </div>
  );
}

function Landing({ t, onAuth }) {
  return (
    <div className="landing">
      <section className="landing-hero">
        <div className="hero-copy">
          <span className="eyebrow"><span className="status-dot" /> {t.impact}</span>
          <h1>{t.landingTitle}<br /><span>{t.growth}</span></h1>
          <p>{t.landingSub}</p>
          <div className="hero-buttons">
            <button className="primary" onClick={() => onAuth("register")}>{t.getStarted}<span aria-hidden="true"> →</span></button>
            <a className="secondary-button" href="#features">{t.learnMore}<span aria-hidden="true"> ↓</span></a>
          </div>
          <div className="hero-assistants">
            <button className="hero-assistant-card farm" onClick={() => onAuth("register")}><span>🌾</span><div><b>FarmSathi AI</b><small>{t.farmLabel}</small></div><i>→</i></button>
            <button className="hero-assistant-card nyaya" onClick={() => onAuth("register")}><span>⚖️</span><div><b>NyayaSathi AI</b><small>{t.nyLabel}</small></div><i>→</i></button>
          </div>
          <div className="trust-line"><span className="trust-icon">✓</span> {t.ok} <span className="trust-divider">·</span> {t.accessible}</div>
        </div>
        <div className="hero-art photo-art">
          <img className="hero-photo" src="/images/indian-farmer-field.jpg" alt="Farmer working with oxen in a green Indian field" />
          <div className="photo-shade" aria-hidden="true" />
          <div className="art-caption"><span>🌾</span><div><b>{t.farmLabel}</b><small>{t.farmT}</small></div></div>
          <div className="art-corner">{t.motto}</div>
        </div>
        <div className="hero-stats">
          <div><span className="stat-icon">🌾</span><b>{t.farmer}</b><small>{t.farmT}</small></div>
          <div><span className="stat-icon">⚖️</span><b>{t.citizen}</b><small>{t.nyT}</small></div>
          <div><span className="stat-icon">🛡️</span><b>{t.ok}</b><small>{t.sources}</small></div>
        </div>
      </section>
      <section className="benefits" id="about">
        <div className="section-heading"><span className="eyebrow">{t.why}</span><h2>{t.pick}</h2></div>
        <div className="benefit-grid">
          <article><span>🌱</span><h3>{t.farmT}</h3><p>{t.farmD}</p></article>
          <article><span>🤝</span><h3>{t.citizen}</h3><p>{t.nyD}</p></article>
          <article><span>✓</span><h3>{t.ok}</h3><p>{t.sub}</p></article>
        </div>
      </section>
      <section className="feature-section" id="features">
        <div><span className="eyebrow">{t.features}</span><h2>{t.pick}</h2><p>{t.sub}</p></div>
        <div className="feature-actions">
          <button className="feature-tile farm-tile" onClick={() => onAuth("register")}><span>🌾</span><div><b>FarmSathi AI</b><small>{t.farmLabel}</small></div><i>→</i></button>
          <button className="feature-tile nyaya-tile" onClick={() => onAuth("register")}><span>⚖️</span><div><b>NyayaSathi AI</b><small>{t.nyLabel}</small></div><i>→</i></button>
        </div>
      </section>
      <footer id="contact"><div className="footer-brand"><span>🌱</span><b>GramSathi AI</b></div><p>{t.sub}</p><button className="footer-cta" onClick={() => onAuth("register")}>{t.getStarted} →</button></footer>
    </div>
  );
}

function Auth({ t, lang, initialMode, onMode, onDone, onBack }) {
  const reg = initialMode === "register";
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { onDone(await (reg ? auth.register({ ...f, preferredLanguage: lang }) : auth.login(f))); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <section className="auth-page">
      <div className="auth-aside">
        <button className="back-link" onClick={onBack}>← {t.home}</button>
        <div className="auth-aside-copy"><span className="auth-emblem">🌾</span><h1>{t.tag}</h1><p>{t.sub}</p><div className="auth-checks"><span>✓ {t.ok}</span><span>✓ {t.farmLabel}</span><span>✓ {t.nyLabel}</span></div></div>
        <div className="auth-landscape"><span>🌳</span><span>🌾</span><span>🏡</span><span>🌾</span><span>🌳</span></div>
      </div>
      <form className="card auth" onSubmit={submit}>
        <div className="auth-heading"><span className="eyebrow">{reg ? t.register : t.welcome}</span><h2>{reg ? t.register : t.login}</h2><p>{reg ? t.sub : t.haveNo}</p></div>
        {reg && <label>{t.name}<input required name="name" placeholder={t.name} value={f.name} onChange={set("name")} autoComplete="name" /></label>}
        <label>{t.email}<input required name="email" type="email" placeholder={t.email} value={f.email} onChange={set("email")} autoComplete="email" /></label>
        <label>{t.pass}<input required name="password" type="password" minLength={reg ? 8 : undefined} placeholder={t.pass} value={f.password} onChange={set("password")} autoComplete={reg ? "new-password" : "current-password"} /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="primary auth-submit" disabled={busy}>{busy ? "…" : reg ? t.register : t.login}<span aria-hidden="true"> →</span></button>
        <p className="auth-switch">{reg ? t.haveYes : t.haveNo} <button type="button" className="link" onClick={() => onMode(reg ? "login" : "register")}>{reg ? t.login : t.register}</button></p>
      </form>
    </section>
  );
}

function Home({ t, user, lang, setLang, onLogout, onPick, onAsk, onHistory, onOpenConversation }) {
  const [query, setQuery] = useState("");
  const [assistant, setAssistant] = useState("farm");
  const [recent, setRecent] = useState([]);
  const [recentLoading, setRecentLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [openingId, setOpeningId] = useState(null);
  useEffect(() => {
    let active = true;
    setRecentLoading(true);
    setHistoryError("");
    history.list()
      .then((conversations) => { if (active) setRecent(conversations.slice(0, 3)); })
      .catch((error) => { if (active) setHistoryError(error.message || t.err); })
      .finally(() => { if (active) setRecentLoading(false); });
    return () => { active = false; };
  }, [t.err]);
  const suggestions = [
    { assistant: "farm", text: t.fq[0] },
    { assistant: "nyaya", text: t.nq[0] },
    { assistant: "farm", text: t.fq[1] },
  ];
  const quickActions = [
    { icon: "🌿", label: t.cropDiagnosis, detail: t.farmT, assistant: "farm", prompt: t.farmTools[1].prompt },
    { icon: "🏛️", label: t.schemesBenefits, detail: t.schemes, assistant: "farm", prompt: t.farmTools[2].prompt },
    { icon: "⚖️", label: t.legalRights, detail: t.nyLabel, assistant: "nyaya", prompt: t.nyayaTools[1].prompt },
    { icon: "☁️", label: t.weatherInfo, detail: t.farmT, assistant: "farm", prompt: t.farmTools[3].prompt },
  ];
  const submit = (event) => {
    event.preventDefault();
    const message = query.trim();
    if (message) onAsk(message, assistant);
  };
  const useSuggestion = (item) => {
    setAssistant(item.assistant);
    setQuery(item.text);
  };
  const openRecent = async (conversation) => {
    setOpeningId(conversation._id);
    setHistoryError("");
    try {
      const messages = await history.messages(conversation._id);
      onOpenConversation(conversation, messages);
    } catch (error) {
      setHistoryError(error.message || t.err);
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <section className="dashboard">
      <aside className="side-nav">
        <div className="side-brand"><span>🌱</span><div><b>GramSathi AI</b><small>AI ka saath, har gaon ke saath</small></div></div>
        <p className="side-label">{t.dashboard}</p>
        <span className="side-item selected" aria-current="page"><span>⌂</span>{t.dashboard}</span>
        <button className="side-item" onClick={() => onPick("farm")}><span>🌾</span>FarmSathi AI</button>
        <button className="side-item" onClick={() => onPick("nyaya")}><span>⚖️</span>NyayaSathi AI</button>
        <button className="side-item" onClick={() => onPick("nyaya")}><span>🏛️</span>{t.schemes}</button>
        <button className="side-item" onClick={onHistory}><span>◷</span>{t.history}</button>
        <button className="side-support" onClick={() => onPick("farm")}><span>✦</span><div><b>{t.help}</b><small>{t.startChat}</small></div></button>
        <button className="side-item side-logout" onClick={onLogout}><span>⎋</span>{t.logout}</button>
        <p className="side-footer">GramSathi AI · Made for rural India</p>
      </aside>
      <div className="dashboard-content">
        <header className="dashboard-topbar">
          <div><h1>{t.welcome}, {user.name} 👋</h1><p>{t.impact}</p></div>
          <div className="welcome-controls">
            <button className="notification-button" onClick={onHistory} aria-label={t.history}>◷</button>
            <div className="seg" role="group" aria-label="Language">{["hi", "en"].map((l) => <button key={l} className={lang === l ? "on" : ""} onClick={() => setLang(l)}>{l === "hi" ? "हिंदी" : "EN"}</button>)}</div>
            <div className="user-avatar" aria-label={user.name}>{user.name?.[0]?.toUpperCase() || "G"}</div>
          </div>
        </header>
        <section className="home-hero">
          <img src="/images/indian-farmer-field.jpg" alt="Farmer working with oxen in a green Indian field" />
          <div className="home-hero-shade" />
          <div className="home-hero-copy">
            <span className="home-hero-label"><i />{t.impact}</span>
            <p className="home-hero-motto">{t.motto}</p>
            <h2>{t.homeTitle}</h2>
            <p className="home-hero-sub">{t.homeSub}</p>
            <form className="home-ask" onSubmit={submit}>
              <select aria-label={t.selectAssistant} value={assistant} onChange={(event) => setAssistant(event.target.value)}>
                <option value="farm">🌾 FarmSathi</option>
                <option value="nyaya">⚖️ NyayaSathi</option>
              </select>
              <input required value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.askPlaceholder} aria-label={t.askPlaceholder} />
              <button aria-label={t.send}>➤</button>
            </form>
            <div className="hero-suggestions">
              {suggestions.map((item) => <button key={item.text} onClick={() => useSuggestion(item)}>{item.text}</button>)}
            </div>
          </div>
        </section>
        <section className="dashboard-section">
          <div className="dashboard-section-heading"><div><span className="eyebrow">{t.companions}</span><h2>{t.pick}</h2></div></div>
          <div className="cards">
            {Object.entries(A).map(([key, item]) => (
              <button key={key} className={`card pick ${item.cls}`} onClick={() => onPick(key)}>
                <span className="ico">{item.icon}</span><span className="card-arrow">↗</span><h2>{item.t} AI</h2>
                <b>{t[key === "farm" ? "farmLabel" : "nyLabel"]}</b><p>{t[item.d]}</p><span className="card-link">{t.getStarted} →</span>
              </button>
            ))}
          </div>
        </section>
        <section className="dashboard-panels">
          <div>
            <div className="panel-heading"><h3>{t.quickActions}</h3><span>{t.quickLinks}</span></div>
            <div className="quick-action-grid">
              {quickActions.map((action) => <button key={action.label} onClick={() => onAsk(action.prompt, action.assistant)}>
                <span>{action.icon}</span><div><b>{action.label}</b><small>{action.detail}</small></div><i>→</i>
              </button>)}
            </div>
          </div>
          <div>
            <div className="panel-heading"><h3>{t.recent}</h3><button className="text-button" onClick={onHistory}>{t.viewAll} →</button></div>
            <div className="activity-card">
              {historyError && <p className="err" role="alert">{historyError}</p>}
              {recentLoading && <p className="activity-empty">{t.loadingRecent}</p>}
              {!recentLoading && !historyError && !recent.length && <p className="activity-empty">{t.recentEmpty}</p>}
              {recent.map((conversation) => {
                const assistant = conversation.module === "farmsathi" ? "farm" : "nyaya";
                return <button key={conversation._id} className="activity-row" disabled={openingId === conversation._id} onClick={() => openRecent(conversation)}>
                  <span>{A[assistant].icon}</span>
                  <div><b>{conversation.title}</b><small>{A[assistant].t} · {new Date(conversation.updatedAt).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN")}</small></div>
                  <i>↗</i>
                </button>;
              })}
            </div>
          </div>
        </section>
        <footer className="dashboard-footer"><span>GramSathi AI · {t.motto}</span><span>{t.farmN}</span></footer>
      </div>
    </section>
  );
}

function Chat({ t, lang, setLang, user, asst, conversationId: initialConversationId, initial, initialPrompt, onBack, onHistory, onLogout }) {
  const a = A[asst];
  const [msgs, setMsgs] = useState(initial);
  const [conversationId, setConversationId] = useState(initialConversationId);
  const [text, setText] = useState(initialPrompt), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const end = useRef();
  const tools = t[asst === "farm" ? "farmTools" : "nyayaTools"];
  const prompt = t[asst === "farm" ? "farmPrompt" : "nyayaPrompt"];
  const [activeTool, setActiveTool] = useState(0);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs, busy]);
  const chooseTool = (tool, index) => { setActiveTool(index); setText(tool.prompt); };

  const send = async (q) => {
    const message = (q ?? text).trim();
    if (!message || busy) return;
    const next = [...msgs, { role: "user", content: message }];
    setMsgs(next); setText(""); setBusy(true); setErr("");
    try {
      let activeConversationId = conversationId;
      if (!activeConversationId) {
        const module = asst === "farm" ? "farmsathi" : "nyayasathi";
        const conversation = await createConversation(module, message.slice(0, 120));
        activeConversationId = conversation._id;
        setConversationId(activeConversationId);
      }
      const result = await chat({ assistant: asst, conversationId: activeConversationId, message, language: lang });
      const done = [...next, toUiMessage({ ...result, role: "assistant", content: result.answer })];
      setMsgs(done);
      history.saveLocal(result.conversationId || activeConversationId, asst, done);
    } catch (error) { setErr(error.message || t.err); } finally { setBusy(false); }
  };

  const composerForm = <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
    <span className="composer-mark" aria-hidden="true">{a.icon}</span>
    <input value={text} onChange={(e) => setText(e.target.value)} placeholder={prompt} aria-label={prompt} />
    <button className="primary" aria-label={t.send} disabled={busy || !text.trim()}>➤</button>
  </form>;

  return (
    <section className={`assistant-layout ${a.cls}`}>
      <aside className="assistant-side">
        <button className="assistant-back" onClick={onBack} aria-label={t.back}>← <span>{t.home}</span></button>
        <div className="assistant-side-tools" role="navigation" aria-label={a.t}>
          {tools.map((tool, i) => <button key={tool.label} className={`assistant-tool ${i === activeTool ? "active" : ""}`} onClick={() => chooseTool(tool, i)}>
            <span aria-hidden="true">{tool.icon}</span><span>{tool.label}</span>
          </button>)}
        </div>
        <div className="assistant-side-footer">
          <button onClick={onHistory}>◷ <span>{t.history}</span></button>
          <button onClick={onLogout}>⎋ <span>{t.logout}</span></button>
        </div>
        <div className="assistant-side-art" aria-hidden="true"><span>🌾</span><i>🌱</i><b>🌳</b></div>
      </aside>
      <div className="assistant-main">
        <div className="chat-head">
          <div className={`assistant-mark ${a.cls}`}>{a.icon}</div>
          <div><b>{a.t} AI</b><small>{t[a.h]}</small></div>
          <div className="chat-account">
            <span>{t.ok} <i>✓</i></span>
            <div className="seg" role="group" aria-label="Language">{["hi", "en"].map((l) => <button key={l} className={lang === l ? "on" : ""} onClick={() => setLang(l)}>{l === "hi" ? "हिंदी" : "EN"}</button>)}</div>
            <div className="user-avatar" aria-label={user.name}>{user.name?.[0]?.toUpperCase() || "G"}</div>
          </div>
        </div>
        <div className={`assistant-banner ${a.cls}`}>
          <div className="assistant-banner-copy">
            <span className="eyebrow">{a.t} AI</span>
            <h1>{t[asst === "farm" ? "farmWelcome" : "nyayaWelcome"]}</h1>
            <p>{t[asst === "farm" ? "farmSubtitle" : "nyayaSubtitle"]}</p>
          </div>
          <div className={`assistant-landscape ${a.cls}`} aria-hidden="true">
            <span className="scene-sun">☀</span><i className="scene-cloud cloud-a" /><i className="scene-cloud cloud-b" />
            <span className="scene-hill hill-a" /><span className="scene-hill hill-b" />
            {asst === "farm" ? <><b className="scene-tree tree-a">♣</b><b className="scene-tree tree-b">♣</b><strong className="scene-tractor">🚜</strong><em className="scene-crop">🌾</em></>
              : <><b className="scene-court">🏛️</b><strong className="scene-statue">⚖️</strong><em className="scene-crop">🌿</em></>}
          </div>
        </div>
        <div className={`assistant-content ${msgs.length ? "has-messages" : ""}`}>
          {!msgs.length && <div className="assistant-quick">
            <div className="assistant-quick-title"><div><span className="eyebrow">{t.features}</span><h2>{t.pick}</h2></div></div>
            {composerForm}
            <div className="assistant-topic-grid">
              {tools.slice(1).map((tool, i) => <button key={tool.label} className="topic-card" onClick={() => chooseTool(tool, i + 1)}><span>{tool.icon}</span><b>{tool.label}</b><i>↗</i></button>)}
            </div>
            <div className="starter-queries"><b>{asst === "farm" ? t.new : t.popular}</b>{t[a.q].map((s) => <button key={s} className="chip" onClick={() => send(s)}>{s}</button>)}</div>
            {asst === "farm" ? <div className="assistant-tip"><span>💡</span><div><b>{t.tipTitle}</b><small>{t.tipText}</small></div></div>
              : <div className="rights-callout"><span>“</span><b>{t.rightsQuote}</b><span>”</span></div>}
          </div>}
          <div className="thread" aria-live="polite">
            {msgs.map((m, i) => m.role === "user" ? <div key={i} className="bub me">{m.content}</div> : (
              <div key={i} className="bub bot">
                <span className={`badge ${m.status}`}>{m.status === "sufficient" ? "✔ " + t.ok : m.status === "partial" || m.followup ? "？ " + t.partial : "ⓘ " + t.no}</span>
                <p>{m.content}</p>
                {!!m.sources?.length && <div className="src"><small>{t.sources}</small>{m.sources.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer">🔗 {s.title}</a>)}</div>}
                {!!m.followUpQuestions?.length && <div className="answer-followups">{m.followUpQuestions.map((question) => <button key={question} className="chip" onClick={() => send(question)}>{question}</button>)}</div>}
                {m.disclaimer && <small className="answer-disclaimer">{m.disclaimer}</small>}
              </div>))}
            {busy && <div className="bub bot typing"><i /><i /><i /><span className="sr">{t.think}</span></div>}
            {err && <p className="err" role="alert">{err}</p>}
            <div ref={end} />
          </div>
          {!!msgs.length && composerForm}
        </div>
        <p className="note">ⓘ {t[a.n]}</p>
      </div>
    </section>
  );
}

function History({ t, onOpen, onBack }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState("");
  const [openingId, setOpeningId] = useState(null);
  useEffect(() => {
    let active = true;
    history.list()
      .then((conversations) => { if (active) setList(conversations); })
      .catch((requestError) => { if (active) { setError(requestError.message || t.err); setList([]); } });
    return () => { active = false; };
  }, [t.err]);
  const openConversation = async (conversation) => {
    setOpeningId(conversation._id);
    setError("");
    try {
      const messages = await history.messages(conversation._id);
      onOpen(conversation, messages);
    } catch (requestError) {
      setError(requestError.message || t.err);
    } finally {
      setOpeningId(null);
    }
  };
  return (
    <section className="home">
      <button className="ghost" onClick={onBack}>← {t.back}</button><h1>{t.history}</h1>
      {error && <p className="err" role="alert">{error}</p>}
      {list && !list.length && <p className="muted">{t.empty}</p>}
      <ul className="hist">{(list || []).map((c) => (
        <li key={c._id}><button className="card" disabled={openingId === c._id} onClick={() => openConversation(c)}><span className="ico sm">{A[c.module === "farmsathi" ? "farm" : "nyaya"]?.icon}</span><div><b>{c.title}</b><small>{A[c.module === "farmsathi" ? "farm" : "nyaya"]?.t} · {new Date(c.updatedAt).toLocaleDateString()}</small></div></button></li>))}
      </ul>
    </section>
  );
}
