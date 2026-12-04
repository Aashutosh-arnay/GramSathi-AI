const BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
const MOCK = import.meta.env.VITE_USE_MOCK === "true";
const store = (key, value) =>
  value === undefined
    ? JSON.parse(localStorage.getItem(key) || "null")
    : localStorage.setItem(key, JSON.stringify(value));
const post = (body) => ({ method: "POST", body: JSON.stringify(body) });

async function request(path, options = {}) {
  const token = localStorage.getItem("gs_token");
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
      ...options.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.message || data.error?.message || "Request failed";
    throw Object.assign(new Error(message), { status: response.status });
  }
  return data;
}

async function call(path, options, mock) {
  try {
    return await request(path, options);
  } catch (error) {
    if (MOCK && (!error.status || error.status === 404)) return mock();
    throw error;
  }
}

const createMockConversation = (module, title) => {
  const conversation = {
    _id: `demo-${Date.now()}`,
    module,
    title,
    updatedAt: new Date().toISOString(),
    messages: [],
  };
  store("gs_hist", [conversation, ...(store("gs_hist") || [])].slice(0, 100));
  return conversation;
};

const createMockAnswer = (assistant, language) => ({
  requestId: `demo-${Date.now()}`,
  answer:
    language === "hi"
      ? "यह डेमो उत्तर है। लाइव जवाब के लिए AI सेवा से जुड़ें।"
      : "This is a demo response. Connect the AI service for live answers.",
  language,
  answerStatus: "insufficient_information",
  sources: [],
  followUpQuestions: [],
  disclaimer:
    assistant === "nyaya"
      ? "This is general legal information, not legal advice."
      : null,
  metadata: { service: assistant === "farm" ? "farmsathi" : "nyayasathi" },
});

export const auth = {
  login: (body) =>
    call("/auth/login", post(body), () => ({
      token: "demo",
      user: { name: body.email.split("@")[0], email: body.email },
    })),
  register: async (body) => {
    await call(
      "/auth/register",
      post({ ...body, preferredLanguage: body.preferredLanguage || "hi" }),
      () => ({})
    );
    return auth.login({ email: body.email, password: body.password });
  },
};

export const createConversation = async (module, title) => {
  const result = await call(
    "/conversations",
    post({ module, title }),
    () => ({ conversation: createMockConversation(module, title) })
  );
  if (!result.conversation?._id) {
    throw new Error("Backend returned an invalid conversation");
  }
  return result.conversation;
};

export const chat = ({ assistant, conversationId, message, language }) => {
  const module = assistant === "farm" ? "farmsathi" : "nyayasathi";
  const endpoint =
    assistant === "farm" ? "/farmsathi/ask" : "/nyayasathi/ask";
  const context = assistant === "nyaya" ? { country: "India" } : {};

  return call(
    endpoint,
    post({ conversationId, message, language, context }),
    () => createMockAnswer(assistant, language)
  ).then((result) => ({
    ...result,
    conversationId: result.conversationId || conversationId,
    metadata: result.metadata || { service: module },
  }));
};

export const history = {
  list: async () => {
    const result = await call(
      "/conversations?limit=100",
      {},
      () => ({ conversations: store("gs_hist") || [] })
    );
    return result.conversations || [];
  },
  messages: async (conversationId) => {
    const result = await call(
      `/conversations/${encodeURIComponent(conversationId)}/messages?limit=100`,
      {},
      () => {
        const conversation = (store("gs_hist") || []).find(
          (item) => item._id === conversationId
        );
        return { messages: conversation?.messages || [] };
      }
    );
    return result.messages || [];
  },
  saveLocal: (conversationId, assistant, messages) => {
    if (!MOCK || !conversationId) return;
    const conversations = store("gs_hist") || [];
    const current = conversations.find((item) => item._id === conversationId);
    const conversation = {
      ...current,
      _id: conversationId,
      module: assistant === "farm" ? "farmsathi" : "nyayasathi",
      assistant,
      title:
        current?.title ||
        messages.find((item) => item.role === "user")?.content.slice(0, 48) ||
        "New conversation",
      messages,
      updatedAt: new Date().toISOString(),
    };
    store("gs_hist", [
      conversation,
      ...conversations.filter((item) => item._id !== conversationId),
    ].slice(0, 100));
  },
};
