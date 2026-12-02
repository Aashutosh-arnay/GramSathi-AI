const attachmentProcessingUnavailable = (req, res) =>
  res.status(501).json({
    success: false,
    code: "AI_ATTACHMENTS_UNSUPPORTED",
    message: "The configured AI services do not support file attachments yet",
    requestId: req.requestId,
  });

module.exports = { attachmentProcessingUnavailable };
