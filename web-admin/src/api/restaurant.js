import client from './client';

// =====================================================
// API UNIFIÉE - MÊMES ENDPOINTS QUE LE MOBILE
// Le restaurantId n'est plus nécessaire dans l'URL car il est
// extrait du token JWT par le middleware cloudAuth du serveur
// =====================================================

// =====================================================
// COMMANDES
// =====================================================

export const getOrders = (restaurantId, { start, end, status, limit = 999999, offset = 0 } = {}) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  if (status) params.append('status', status);
  params.append('limit', limit);
  params.append('offset', offset);
  return client.get(`/orders?${params}`).then((r) => r.data);
};

export const getActiveOrders = () =>
  client.get(`/orders/active`).then((r) => r.data.data || r.data || []);

export const getOrderById = (restaurantId, id) =>
  client.get(`/orders/${id}`).then((r) => r.data.data || r.data);

export const updateOrderStatus = (restaurantId, id, status) =>
  client.patch(`/orders/${id}/status`, { status }).then((r) => r.data);

export const cancelOrder = (restaurantId, id) =>
  client.patch(`/orders/${id}/cancel`).then((r) => r.data);

export const getOrderPayments = (restaurantId, orderId) =>
  client.get(`/orders/${orderId}/payments`).then((r) => r.data.data || r.data || []);

// =====================================================
// SESSIONS DE FACTURATION
// =====================================================

export const getBillSessions = (restaurantId, { start, end, status } = {}) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  if (status) params.append('status', status);
  return client.get(`/bill-sessions?${params}`).then((r) => r.data.data || r.data || []);
};

export const getBillSessionById = (restaurantId, id) =>
  client.get(`/bill-sessions/${id}`).then((r) => r.data.data || r.data);

export const getBillSessionByTable = (tableName) =>
  client.get(`/bill-sessions/table/${encodeURIComponent(tableName)}`).then((r) => r.data.data || r.data);

export const getBillSessionPayments = (restaurantId, sessionId) =>
  client.get(`/bill-sessions/${sessionId}/payments`).then((r) => r.data.data || r.data || []);

// =====================================================
// PAIEMENTS
// =====================================================

export const getPayments = (restaurantId, { start, end } = {}) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  return client.get(`/order-payments?${params}`).then((r) => r.data.data || r.data || []);
};

export const createOrderPayment = (restaurantId, data) =>
  client.post(`/order-payments`, data).then((r) => r.data.data || r.data);

// =====================================================
// STATISTIQUES
// =====================================================

// Utiliser les mêmes routes cloudSync que le mobile (/stats/... avec restaurantId en query param)
// Le middleware cloudAuth accepte les tokens du portail ET permet restaurantId en query pour admin/super_admin

export const getStats = (restaurantId) => {
  const params = new URLSearchParams();
  if (restaurantId) params.append('restaurantId', restaurantId);
  return client.get(`/stats/daily?${params}`).then((r) => r.data.data || r.data);
};

export const getDashboard = (restaurantId) => {
  const params = new URLSearchParams();
  if (restaurantId) params.append('restaurantId', restaurantId);
  return client.get(`/stats/dashboard?${params}`).then((r) => r.data.data || r.data);
};

export const getFilteredStats = (restaurantId, start, end) => {
  const params = new URLSearchParams();
  if (restaurantId) params.append('restaurantId', restaurantId);
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  return client.get(`/stats/filtered?${params}`).then((r) => r.data.data || r.data);
};

export const getPaymentStats = (restaurantId, start, end) => {
  const params = new URLSearchParams();
  if (restaurantId) params.append('restaurantId', restaurantId);
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  return client.get(`/stats/payment-stats?${params}`).then((r) => r.data.data || r.data);
};

export const getOrderTypeStats = (restaurantId, start, end) => {
  const params = new URLSearchParams();
  if (restaurantId) params.append('restaurantId', restaurantId);
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  return client.get(`/stats/order-type-stats?${params}`).then((r) => r.data.data || r.data);
};

export const getFinanceReport = (restaurantId, start, end) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  return client.get(`/stats/finance/report?${params}`).then((r) => r.data.data || r.data);
};

export const getStaffPerformance = (restaurantId, start, end) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  return client.get(`/stats/staff-performance?${params}`).then((r) => r.data.data || r.data);
};

export const getTopItems = (restaurantId, limit = 999999, start, end) => {
  const params = new URLSearchParams();
  params.append('limit', limit);
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  return client.get(`/stats/top-items?${params}`).then((r) => r.data.data || r.data);
};

// =====================================================
// CAISSE
// =====================================================

export const getCashBalance = (restaurantId) =>
  client.get(`/cash/balance`).then((r) => r.data.data || r.data);

export const getCashMovements = (restaurantId, limit = 999999) => {
  const params = new URLSearchParams();
  if (restaurantId) params.append('restaurantId', restaurantId);
  params.append('limit', limit);
  return client.get(`/cash/movements?${params}`).then((r) => r.data.data || r.data || []);
};

export const createCashMovement = (restaurantId, data) =>
  client.post(`/cash/movements`, data).then((r) => r.data.data || r.data);

export const transferToStockCash = (restaurantId, data) =>
  client.post(`/cash/transfer-to-stock`, data).then((r) => r.data.data || r.data);

export const getStockCashData = (restaurantId) =>
  client.get(`/stock/cash`).then((r) => r.data.data || r.data).catch(() => ({ balance: 0, movements: [] }));

// =====================================================
// TABLES
// =====================================================

export const tablesAPI = {
  getAll: (restaurantId) => client.get(`/tables`).then((r) => r.data.data || r.data || []),
  getById: (restaurantId, id) => client.get(`/tables/${id}`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) => client.post(`/tables`, data).then((r) => r.data.data || r.data),
  update: (restaurantId, id, data) => client.put(`/tables/${id}`, data).then((r) => r.data.data || r.data),
  remove: (restaurantId, id) => client.delete(`/tables/${id}`).then((r) => r.data),
};

export const updateTableStatus = (restaurantId, tableId, status) =>
  client.patch(`/tables/${tableId}/status`, { status }).then((r) => r.data.data || r.data);

export const resetAllTables = (restaurantId) =>
  client.post(`/tables/reset`).then((r) => r.data.data || r.data);

export const getTableByName = (tableName) =>
  client.get(`/tables/by-name/${encodeURIComponent(tableName)}`).then((r) => r.data.data || r.data);

// =====================================================
// ZONES
// =====================================================

export const zonesAPI = {
  getAll: (restaurantId) => client.get(`/zones`).then((r) => r.data.data || r.data || []),
  getById: (restaurantId, id) => client.get(`/zones/${id}`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) => client.post(`/zones`, data).then((r) => r.data.data || r.data),
  update: (restaurantId, id, data) => client.put(`/zones/${id}`, data).then((r) => r.data.data || r.data),
  remove: (restaurantId, id) => client.delete(`/zones/${id}`).then((r) => r.data),
};

// =====================================================
// MENU
// =====================================================

export const menuAPI = {
  getAll: (restaurantId) => client.get(`/menu`).then((r) => r.data.data || r.data || []),
  getById: (restaurantId, id) => client.get(`/menu/${id}`).then((r) => r.data.data || r.data),
  getWithModifiers: (restaurantId, id) => client.get(`/menu/${id}/with-modifiers`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) => client.post(`/menu`, data).then((r) => r.data.data || r.data),
  update: (restaurantId, id, data) => client.put(`/menu/${id}`, data).then((r) => r.data.data || r.data),
  updateStock: (restaurantId, id, data) => client.put(`/menu/${id}/stock`, data).then((r) => r.data.data || r.data),
  remove: (restaurantId, id) => client.delete(`/menu/${id}`).then((r) => r.data),
};

// =====================================================
// CATEGORIES
// =====================================================

export const categoriesAPI = {
  getAll: (restaurantId) => client.get(`/categories`).then((r) => r.data.data || r.data || []),
  getById: (restaurantId, id) => client.get(`/categories/${id}`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) => client.post(`/categories`, data).then((r) => r.data.data || r.data),
  update: (restaurantId, id, data) => client.put(`/categories/${id}`, data).then((r) => r.data.data || r.data),
  remove: (restaurantId, id) => client.delete(`/categories/${id}`).then((r) => r.data),
};

// =====================================================
// UTILISATEURS
// =====================================================

export const usersAPI = {
  getAll: (restaurantId) => client.get(`/users`).then((r) => r.data.data || r.data || []),
  getById: (restaurantId, id) => client.get(`/users/${id}`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) => client.post(`/users`, data).then((r) => r.data.data || r.data),
  update: (restaurantId, id, data) => client.put(`/users/${id}`, data).then((r) => r.data.data || r.data),
  remove: (restaurantId, id) => client.delete(`/users/${id}`).then((r) => r.data),
};

// =====================================================
// MODES DE PAIEMENT
// =====================================================

export const paymentMethodsAPI = {
  getAll: (restaurantId, includeInactive = false) =>
    client.get(`/payment-methods${includeInactive ? '?includeInactive=true' : ''}`).then((r) => r.data.data || r.data || []),
  getById: (restaurantId, id) => client.get(`/payment-methods/${id}`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) => client.post(`/payment-methods`, data).then((r) => r.data.data || r.data),
  update: (restaurantId, id, data) => client.put(`/payment-methods/${id}`, data).then((r) => r.data.data || r.data),
  remove: (restaurantId, id) => client.delete(`/payment-methods/${id}`).then((r) => r.data),
};

// =====================================================
// DEPENSES
// =====================================================

export const expensesAPI = {
  getAll: (restaurantId, limit = 999999) => client.get(`/expenses?limit=${limit}`).then((r) => r.data.data || r.data || []),
  getById: (restaurantId, id) => client.get(`/expenses/${id}`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) => client.post(`/expenses`, data).then((r) => r.data.data || r.data),
  update: (restaurantId, id, data) => client.put(`/expenses/${id}`, data).then((r) => r.data.data || r.data),
  remove: (restaurantId, id) => client.delete(`/expenses/${id}`).then((r) => r.data),
  getStats: (restaurantId) => client.get(`/expenses/stats`).then((r) => r.data.data || r.data),
};

export const expenseCategoriesAPI = {
  getAll: (restaurantId) => client.get(`/expense-categories`).then((r) => r.data.data || r.data || []),
  getById: (restaurantId, id) => client.get(`/expense-categories/${id}`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) => client.post(`/expense-categories`, data).then((r) => r.data.data || r.data),
  update: (restaurantId, id, data) => client.put(`/expense-categories/${id}`, data).then((r) => r.data.data || r.data),
  remove: (restaurantId, id) => client.delete(`/expense-categories/${id}`).then((r) => r.data),
};

// =====================================================
// STOCK - GENERAL
// =====================================================

export const getStockStats = (restaurantId) => {
  const params = new URLSearchParams();
  if (restaurantId) params.append('restaurantId', restaurantId);
  return client.get(`/stock/stats?${params}`).then((r) => r.data.data || r.data || {});
};

export const getLowStock = (restaurantId) =>
  client.get(`/stock/low-stock`).then((r) => r.data.data || r.data || []);

export const stockAPI = {
  getAll: (restaurantId) => client.get(`/stock/ingredients`).then((r) => r.data.data || r.data || []),
  getById: (restaurantId, id) => client.get(`/stock/ingredients/${id}`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) => client.post(`/stock/ingredients`, data).then((r) => r.data.data || r.data),
  update: (restaurantId, id, data) => client.put(`/stock/ingredients/${id}`, data).then((r) => r.data.data || r.data),
  remove: (restaurantId, id) => client.delete(`/stock/ingredients/${id}`).then((r) => r.data),
};

// =====================================================
// STOCK - INGREDIENTS
// =====================================================

export const getIngredients = (restaurantId) =>
  client.get(`/stock/ingredients`).then((r) => r.data.data || r.data || []);

export const getIngredientMovements = (restaurantId, ingredientId, limit = 999999) =>
  client.get(`/stock/ingredients/${ingredientId}/movements?limit=${limit}`).then((r) => r.data.data || r.data || []);

export const getIngredientPurchases = (restaurantId, ingredientId, limit = 999999) =>
  client.get(`/stock/ingredients/${ingredientId}/purchases?limit=${limit}`).then((r) => r.data.data || r.data || []);

export const getIngredientOutputs = (restaurantId, ingredientId, limit = 999999) =>
  client.get(`/stock/ingredients/${ingredientId}/outputs?limit=${limit}`).then((r) => r.data.data || r.data || []);

export const getIngredientPriceHistory = (restaurantId, ingredientId) =>
  client.get(`/stock/ingredients/${ingredientId}/price-history`).then((r) => r.data.data || r.data || []);

// =====================================================
// STOCK - MOUVEMENTS
// =====================================================

export const getStockMovements = (restaurantId, limit = 999999) =>
  client.get(`/stock/movements?limit=${limit}`).then((r) => r.data.data || r.data || []);

// =====================================================
// STOCK - ACHATS
// =====================================================

export const getStockPurchases = (restaurantId, { start, end, status } = {}) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  if (status) params.append('status', status);
  const query = params.toString() ? `?${params}` : '';
  return client.get(`/stock/purchases${query}`).then((r) => r.data.data || r.data || []);
};

export const getStockPurchaseById = (restaurantId, id) =>
  client.get(`/stock/purchases/${id}`).then((r) => r.data.data || r.data);

export const createStockPurchase = (restaurantId, data) =>
  client.post(`/stock/purchases`, data).then((r) => r.data.data || r.data);

export const deleteStockPurchase = (restaurantId, id) =>
  client.delete(`/stock/purchases/${id}`).then((r) => r.data);

export const payStockPurchase = (restaurantId, id, data) =>
  client.post(`/stock/purchases/${id}/pay`, data).then((r) => r.data.data || r.data);

// =====================================================
// STOCK - SORTIES
// =====================================================

export const getStockOutputs = (restaurantId, { start, end, status } = {}) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  if (status) params.append('status', status);
  const query = params.toString() ? `?${params}` : '';
  return client.get(`/stock/outputs${query}`).then((r) => r.data.data || r.data || []);
};

export const getStockOutputById = (restaurantId, id) =>
  client.get(`/stock/outputs/${id}`).then((r) => r.data.data || r.data);

export const createStockOutput = (restaurantId, data) =>
  client.post(`/stock/outputs`, data).then((r) => r.data.data || r.data);

export const cancelStockOutput = (restaurantId, id) =>
  client.post(`/stock/outputs/${id}/cancel`).then((r) => r.data.data || r.data);

// =====================================================
// STOCK - CAISSE STOCK
// =====================================================

export const getStockCash = (restaurantId) =>
  client.get(`/stock/cash`).then((r) => r.data.data || r.data);

export const getStockCashMovements = (restaurantId) =>
  client.get(`/stock/cash/movements`).then((r) => r.data.data || r.data || []);

export const createStockCashMovement = (restaurantId, data) =>
  client.post(`/stock/cash/movement`, data).then((r) => r.data.data || r.data);

// =====================================================
// STOCK - FOURNISSEURS
// =====================================================

export const suppliersAPI = {
  getAll: (restaurantId) => client.get(`/stock/suppliers`).then((r) => r.data.data || r.data || []),
  getById: (restaurantId, id) => client.get(`/stock/suppliers/${id}`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) => client.post(`/stock/suppliers`, data).then((r) => r.data.data || r.data),
  update: (restaurantId, id, data) => client.put(`/stock/suppliers/${id}`, data).then((r) => r.data.data || r.data),
  remove: (restaurantId, id) => client.delete(`/stock/suppliers/${id}`).then((r) => r.data),
  getScorecard: (restaurantId, id) => client.get(`/stock/suppliers/${id}/scorecard`).then((r) => r.data.data || r.data),
  getEvaluations: (restaurantId, id) => client.get(`/stock/suppliers/${id}/evaluations`).then((r) => r.data.data || r.data || []),
  addEvaluation: (restaurantId, id, data) => client.post(`/stock/suppliers/${id}/evaluations`, data).then((r) => r.data.data || r.data),
};

export const getStockSuppliers = (restaurantId) =>
  client.get(`/stock/suppliers`).then((r) => r.data.data || r.data || []);

// =====================================================
// STOCK - DECHETS
// =====================================================

export const getStockWaste = (restaurantId) =>
  client.get(`/stock/waste`).then((r) => r.data.data || r.data || []);

// =====================================================
// STOCK - INVENTAIRES
// =====================================================

export const getStockInventories = (restaurantId) =>
  client.get(`/stock/inventories`).then((r) => r.data.data || r.data || []);

export const createStockInventory = (restaurantId, data) =>
  client.post(`/stock/inventory`, data).then((r) => r.data.data || r.data);

export const getInventorySession = (restaurantId, sessionId) =>
  client.get(`/stock/inventory-sessions/${sessionId}`).then((r) => r.data.data || r.data);

export const completeInventorySession = (restaurantId, sessionId) =>
  client.post(`/stock/inventory-sessions/${sessionId}/complete`).then((r) => r.data.data || r.data);

// =====================================================
// STOCK - ENTREES
// =====================================================

export const createStockEntry = (restaurantId, data) =>
  client.post(`/stock/entries`, data).then((r) => r.data.data || r.data);

// =====================================================
// STOCK - CATEGORIES D'INGREDIENTS
// =====================================================

export const stockCategoriesAPI = {
  getAll: (restaurantId) => client.get(`/stock/categories`).then((r) => r.data.data || r.data || []),
  remove: (restaurantId, id) => client.delete(`/stock/categories/${id}`).then((r) => r.data),
};

// =====================================================
// STOCK - LOTS
// =====================================================

export const getStockBatch = (restaurantId, batchId) =>
  client.get(`/stock/batches/${batchId}`).then((r) => r.data.data || r.data);

export const getExpiringBatches = (restaurantId, days = 30) =>
  client.get(`/stock/batches/expiring?days=${days}`).then((r) => r.data.data || r.data || []);

// =====================================================
// STOCK - AUDIT
// =====================================================

export const getStockAudit = (restaurantId, { start, end, type } = {}) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  if (type) params.append('type', type);
  const query = params.toString() ? `?${params}` : '';
  return client.get(`/stock/audit${query}`).then((r) => r.data.data || r.data || []);
};

// =====================================================
// STOCK - AUTRES
// =====================================================

export const getStockValuation = (restaurantId, method = 'fifo') =>
  client.get(`/stock/valuation?method=${method}`).then((r) => r.data.data || r.data);

export const getStockAlerts = (restaurantId, { type } = {}) => {
  const params = type ? `?type=${type}` : '';
  return client.get(`/stock/alerts${params}`).then((r) => r.data.data || r.data || []);
};

export const resolveStockAlert = (restaurantId, alertId) =>
  client.patch(`/stock/alerts/${alertId}/resolve`).then((r) => r.data.data || r.data);

export const getPriceComparison = (restaurantId, ingredientId) =>
  client.get(`/stock/price-comparison/${ingredientId}`).then((r) => r.data.data || r.data);

export const getConsumptionTrends = (restaurantId, ingredientId) =>
  client.get(`/stock/analytics/consumption-trends/${ingredientId}`).then((r) => r.data.data || r.data);

export const getStockForecast = (restaurantId, ingredientId) =>
  client.get(`/stock/analytics/forecast/${ingredientId}`).then((r) => r.data.data || r.data);

// =====================================================
// ALERTES
// =====================================================

export const getAlerts = (restaurantId, limit = 999999) => {
  const params = new URLSearchParams();
  if (restaurantId) params.append('restaurantId', restaurantId);
  params.append('limit', limit);
  return client.get(`/alerts?${params}`).then((r) => r.data.data || r.data || []);
};

export const getUnreadAlerts = (restaurantId) =>
  client.get(`/alerts/unread`).then((r) => r.data.data || r.data || []);

export const markAlertAsRead = (restaurantId, id) =>
  client.patch(`/alerts/${id}/read`).then((r) => r.data);

export const markAllAlertsAsRead = (restaurantId) =>
  client.post(`/alerts/read-all`).then((r) => r.data);

export const deleteAlert = (restaurantId, id) =>
  client.delete(`/alerts/${id}`).then((r) => r.data);

// =====================================================
// APPAREILS CONNECTES
// =====================================================

export const devicesAPI = {
  getAll: (restaurantId) => client.get(`/connected-devices`).then((r) => r.data.data || r.data || []),
  updateType: (restaurantId, id, deviceType) => client.put(`/connected-devices/${id}/type`, { device_type: deviceType }).then((r) => r.data),
  remove: (restaurantId, id) => client.delete(`/connected-devices/${id}`).then((r) => r.data),
};

// =====================================================
// SAUVEGARDES
// =====================================================

export const backupsAPI = {
  getAll: (restaurantId) => client.get(`/backups`).then((r) => r.data.data || r.data || []),
  create: (restaurantId, data) => client.post(`/backups`, data).then((r) => r.data.data || r.data),
  restore: (restaurantId, id) => client.post(`/backups/${id}/restore`).then((r) => r.data),
  remove: (restaurantId, id) => client.delete(`/backups/${id}`).then((r) => r.data),
};

// =====================================================
// RESERVATIONS
// =====================================================

export const reservationsAPI = {
  getAll: (restaurantId, date) => {
    const params = date ? `?date=${date}` : '';
    return client.get(`/reservations${params}`).then((r) => r.data.data || r.data || []);
  },
  getById: (restaurantId, id) => client.get(`/reservations/${id}`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) => client.post(`/reservations`, data).then((r) => r.data.data || r.data),
  update: (restaurantId, id, data) => client.put(`/reservations/${id}`, data).then((r) => r.data.data || r.data),
  remove: (restaurantId, id) => client.delete(`/reservations/${id}`).then((r) => r.data),
};

// =====================================================
// COMMANDES A EMPORTER
// =====================================================

export const takeawayAPI = {
  getAll: (restaurantId) => client.get(`/takeaway-orders`).then((r) => r.data.data || r.data || []),
  getById: (restaurantId, id) => client.get(`/takeaway-orders/${id}`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) => client.post(`/takeaway-orders`, data).then((r) => r.data.data || r.data),
  updateStatus: (restaurantId, id, status) => client.patch(`/takeaway-orders/${id}/status`, { status }).then((r) => r.data),
};

// =====================================================
// RESTAURANT SETTINGS
// =====================================================

export const getRestaurantInfo = (restaurantId) =>
  client.get(`/restaurant`).then((r) => r.data.data || r.data);

export const updateRestaurantInfo = (restaurantId, data) =>
  client.put(`/restaurant`, data).then((r) => r.data.data || r.data);

export const getSettings = (restaurantId) =>
  client.get(`/restaurant`).then((r) => r.data.data || r.data || {});

export const updateSettings = (restaurantId, data) =>
  client.put(`/restaurant`, data).then((r) => r.data.data || r.data);

// =====================================================
// SYNC STATUS (garde l'ancien format car pas d'équivalent mobile)
// =====================================================

export const getSyncStatus = (restaurantId) =>
  client.get(`/r/${restaurantId}/license/status`).then((r) => r.data.data || r.data || {});

// =====================================================
// AUDIT LOGS
// =====================================================

export const getAuditLogs = (restaurantId) =>
  client.get(`/audit-logs`).then((r) => r.data.data || r.data || []);

// =====================================================
// ACTIVITY LOGS
// =====================================================

export const getActivityLogs = (restaurantId) =>
  client.get(`/activity-logs`).then((r) => r.data.data || r.data || []);

// =====================================================
// PERSONNEL CLOUD (pour connexion directe mobile)
// =====================================================

export const cloudStaffAPI = {
  getAll: (restaurantId) =>
    client.get(`/cloud-staff/${restaurantId}`).then((r) => r.data.data || r.data || []),
  getById: (restaurantId, id) =>
    client.get(`/cloud-staff/${restaurantId}/${id}`).then((r) => r.data.data || r.data),
  create: (restaurantId, data) =>
    client.post(`/cloud-staff/${restaurantId}`, data).then((r) => r.data.data || r.data),
  update: (restaurantId, id, data) =>
    client.put(`/cloud-staff/${restaurantId}/${id}`, data).then((r) => r.data.data || r.data),
  remove: (restaurantId, id) =>
    client.delete(`/cloud-staff/${restaurantId}/${id}`).then((r) => r.data),
  toggleActive: (restaurantId, id) =>
    client.post(`/cloud-staff/${restaurantId}/${id}/toggle-active`).then((r) => r.data.data || r.data),
  getLicenseInfo: (restaurantId) =>
    client.get(`/cloud-staff/${restaurantId}/license-info`).then((r) => r.data.data || r.data),
};
