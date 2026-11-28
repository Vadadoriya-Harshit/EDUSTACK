// Parses ?page=&limit=&sort=field:asc and builds a consistent paginated response.
function parsePage(query, { defaultLimit = 10, maxLimit = 100, sortable = [], defaultSort = '-createdAt' } = {}) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || defaultLimit, 1), maxLimit);
  let sort = defaultSort;
  if (typeof query.sort === 'string') {
    const [field, dir] = query.sort.split(':');
    if (sortable.includes(field)) sort = `${dir === 'asc' ? '' : '-'}${field}`;
  }
  return { page, limit, skip: (page - 1) * limit, sort };
}

function pageResult(items, total, { page, limit }) {
  return { items, meta: { total, page, limit, pages: Math.max(Math.ceil(total / limit), 1) } };
}

const escapeRegex = (s = '') => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { parsePage, pageResult, escapeRegex };
