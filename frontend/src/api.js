const BASE = import.meta.env.VITE_API_URL || "/api";
const MOCK = import.meta.env.VITE_USE_MOCK !== "false";
const MODULES = { farm: "farmsathi", nyaya: "nyayasathi" };
const STATUS = {
  supported: "sufficient",
  needs_clarification: "partial",
  insufficient_information: "insufficient",
  sufficient: "sufficient",
  partial: "partial",
  insufficient: "insufficient",
};

const token = () => localStorage.getItem("gs_token");
const store = (key, value) => {
  if (value === undefined) return JSON.parse(localStorage.getItem(key) || "null");
  localStorage.setItem(key, JSON.stringify(value));
};

const request = async (path, options = {}) => {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token()) headers.Authorization = `Bearer ${token()}`;
  const response = await fetch(`${BASE}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || data.error?.message || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
};

const call = async (path, options, mock) => {
  try {
    return await request(path, options);
  } catch (error) {
    const missingRoute = error.status === 404 && ["Route not found", "Request failed (404)"].includes(error.message);
    if (MOCK && (!error.status || missingRoute)) return mock();
    throw error;
  }
};

const post = (body) => ({ method: "POST", body: JSON.stringify(body) });

const moduleFor = (assistant) => {
  const module = MODULES[assistant];
  if (!module) throw new Error(`Unknown assistant: ${assistant}`);
  return module;
};

const assistantFor = (module) => Object.keys(MODULES).find((key) => MODULES[key] === module);

const normalizeMessage = (message) => {
  if (message.role === "user") return { ...message, sources: [] };
  const rawStatus = message.answerStatus ?? message.status ?? message.evidence_status;
  const followUpQuestions = message.followUpQuestions || [];
  return {
    ...message,
    status: STATUS[rawStatus] || "insufficient",
    sources: message.sources || [],
    followUpQuestions,
    followup: Boolean(message.needs_followup ?? (rawStatus === "needs_clarification" || followUpQuestions.length)),
  };
};

const normalizeConversation = (conversation) => ({
  ...conversation,
  _id: String(conversation._id ?? conversation.id),
  assistant: conversation.assistant || assistantFor(conversation.module),
});

const createDemoConversation = (assistant) => {
  const conversations = store("gs_hist") || [];
  const conversation = {
    _id: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    assistant,
    title: "New conversation",
    messages: [],
    updatedAt: new Date().toISOString(),
  };
  store("gs_hist", [conversation, ...conversations]);
  return { conversation };
};

const mockAnswer = (message, assistant) => {
  const isLegal = assistant === "nyaya";
  const answer = /scheme|yojana|subsidy|योजना/i.test(message)
    ? "You may be eligible for government support. Check the official scheme portal or your local agriculture office for current requirements."
    : isLegal
      ? "I can help explain the general process. The exact steps depend on your location and circumstances, so please verify with an authorized legal aid service."
      : "For healthier crops, check soil moisture and inspect leaves for pests before choosing a treatment. Your local agriculture officer can recommend options for your crop and area.";
  return {
    answer,
    answerStatus: "supported",
    followUpQuestions: [],
    disclaimer: isLegal ? "This is general information, not legal advice." : "",
    sources: [],
  };
};

export const auth = {
  login: ({ email, password }) => call("/auth/login", post({ email, password }), () => {
    const user = { name: email.split("@")[0], email };
    return { token: "demo", user };
  }),
  register: ({ name, email, password, preferredLanguage }) =>
    call("/auth/register", post({ name, email, password, preferredLanguage }), () => {
      const user = { name, email, preferredLanguage };
      return { token: "demo", user };
    }),
};

export const history = {
  create: async (assistant) => {
    const module = moduleFor(assistant);
    const result = await call("/conversations", post({ module }), () => createDemoConversation(assistant));
    if (!result.conversation) throw new Error("The server did not return the created conversation.");
    return normalizeConversation(result.conversation);
  },
  list: async () => {
    const result = await call("/conversations", {}, () => ({ conversations: store("gs_hist") || [] }));
    if (!Array.isArray(result.conversations)) throw new Error("The server returned an invalid conversation list.");
    return result.conversations.map(normalizeConversation);
  },
  messages: async (id) => {
    const result = await call(`/conversations/${encodeURIComponent(id)}/messages`, {}, () => {
      const conversation = (store("gs_hist") || []).find((item) => item._id === id);
      if (!conversation) throw new Error("Conversation not found");
      return { messages: conversation.messages || [] };
    });
    if (!Array.isArray(result.messages)) throw new Error("The server returned invalid conversation messages.");
    return result.messages.map(normalizeMessage);
  },
  saveLocal: (assistant, id, messages) => {
    if (!MOCK || !id?.startsWith("demo-")) return;
    const conversations = store("gs_hist") || [];
    const index = conversations.findIndex((conversation) => conversation._id === id);
    const existing = conversations[index] || { _id: id, assistant, title: "New conversation" };
    const lastUserMessage = [...messages].reverse().find((message) => message.role === "user");
    const updated = {
      ...existing,
      assistant,
      title: existing.title === "New conversation" && lastUserMessage ? lastUserMessage.content.slice(0, 60) : existing.title,
      messages,
      updatedAt: new Date().toISOString(),
    };
    if (index === -1) conversations.unshift(updated);
    else conversations[index] = updated;
    store("gs_hist", conversations);
  },
};

export const chat = async ({ assistant, conversationId, message, language }) => {
  const path = `/${moduleFor(assistant)}/chat`;
  const result = await call(path, post({ conversationId, message, language }), () => mockAnswer(message, assistant));
  if (typeof result.answer !== "string") throw new Error("The server returned an invalid chat response.");
  const normalized = normalizeMessage({ ...result, role: "assistant" });
  return {
    answer: result.answer,
    sources: normalized.sources,
    status: normalized.status,
    needs_followup: normalized.followup,
    followUpQuestions: normalized.followUpQuestions,
    disclaimer: result.disclaimer || "",
    conversationId: result.conversationId || conversationId,
  };
};
