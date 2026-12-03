const { createAIChatController } = require("./aiChat.controller");
const { askNyayaSathi } = require("../services/ai.service");

const askNyayaSathiController = createAIChatController({
  module: "nyayasathi",
  contextFields: ["country", "state", "category"],
  ask: askNyayaSathi,
});

module.exports = { askNyayaSathiController };
