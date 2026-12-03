const parsePagination = (query, defaultLimit = 20) => {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? defaultLimit : Number(query.limit);

  if (!Number.isSafeInteger(page) || page < 1) {
    return { error: "page must be a positive integer" };
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    return { error: "limit must be an integer between 1 and 100" };
  }

  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    return { error: "page and limit exceed the supported range" };
  }

  return { page, limit, skip };
};

module.exports = { parsePagination };
