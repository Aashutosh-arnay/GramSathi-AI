const { createAIChatController } = require("./aiChat.controller");
const { askFarmSathi } = require("../services/ai.service");

const askFarmSathiController = createAIChatController({
  module: "farmsathi",
  contextFields: ["state", "district", "crop", "cropStage"],
  ask: askFarmSathi,
});

module.exports = { askFarmSathiController };
