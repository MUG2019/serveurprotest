import client from './client';

// Factory pour créer des fonctions CRUD par entité
function createCRUD(entity) {
  return {
    getAll: (restaurantId) =>
      client.get(`/r/${restaurantId}/${entity}`).then((r) => r.data.data),
    getById: (restaurantId, id) =>
      client.get(`/r/${restaurantId}/${entity}/${id}`).then((r) => r.data.data),
    create: (restaurantId, data) =>
      client.post(`/r/${restaurantId}/${entity}`, data).then((r) => r.data.data),
    update: (restaurantId, id, data) =>
      client.put(`/r/${restaurantId}/${entity}/${id}`, data).then((r) => r.data.data),
    remove: (restaurantId, id) =>
      client.delete(`/r/${restaurantId}/${entity}/${id}`).then((r) => r.data),
  };
}

export const menuAPI = createCRUD('menu');
export const categoriesAPI = createCRUD('categories');
export const usersAPI = createCRUD('users');
export const zonesAPI = createCRUD('zones');
export const tablesAPI = createCRUD('tables');
export const paymentMethodsAPI = createCRUD('payment-methods');
export const expenseCategoriesAPI = createCRUD('expense-categories');
export const expensesAPI = createCRUD('expenses');
export const stockAPI = createCRUD('stock');
export const modifierGroupsAPI = createCRUD('modifier-groups');
export const modifiersAPI = createCRUD('modifiers');
export const allergensAPI = createCRUD('allergens');

export const getStats = (restaurantId) =>
  client.get(`/r/${restaurantId}/stats`).then((r) => r.data.data);

export const getSettings = (restaurantId) =>
  client.get(`/r/${restaurantId}/settings`).then((r) => r.data.data);

export const updateSettings = (restaurantId, data) =>
  client.put(`/r/${restaurantId}/settings`, data).then((r) => r.data.data);

export const getAuditLogs = (restaurantId) =>
  client.get(`/r/${restaurantId}/audit-logs`).then((r) => r.data.data);

export const getCashMovements = (restaurantId) =>
  client.get(`/r/${restaurantId}/cash-movements`).then((r) => r.data.data);

export const getSyncStatus = (restaurantId) =>
  client.get(`/r/${restaurantId}/sync-status`).then((r) => r.data.data);

// Stock Purchases (lecture seule)
export const getStockPurchases = (restaurantId) =>
  client.get(`/r/${restaurantId}/stock-purchases`).then((r) => r.data.data);

export const getStockPurchaseById = (restaurantId, id) =>
  client.get(`/r/${restaurantId}/stock-purchases/${id}`).then((r) => r.data.data);

export const getStockPurchaseItems = (restaurantId, purchaseId = null) => {
  const url = purchaseId
    ? `/r/${restaurantId}/stock-purchase-items?purchase_id=${purchaseId}`
    : `/r/${restaurantId}/stock-purchase-items`;
  return client.get(url).then((r) => r.data.data);
};

// Stock Outputs (lecture seule)
export const getStockOutputs = (restaurantId) =>
  client.get(`/r/${restaurantId}/stock-outputs`).then((r) => r.data.data);

export const getStockOutputById = (restaurantId, id) =>
  client.get(`/r/${restaurantId}/stock-outputs/${id}`).then((r) => r.data.data);

export const getStockOutputItems = (restaurantId, outputId = null) => {
  const url = outputId
    ? `/r/${restaurantId}/stock-output-items?output_id=${outputId}`
    : `/r/${restaurantId}/stock-output-items`;
  return client.get(url).then((r) => r.data.data);
};

// Dashboard avec stats du jour
export const getDashboard = (restaurantId) =>
  client.get(`/r/${restaurantId}/dashboard`).then((r) => r.data.data);

// Orders avec filtres
export const getOrders = (restaurantId, { start, end, status, limit = 100, offset = 0 } = {}) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  if (status) params.append('status', status);
  params.append('limit', limit);
  params.append('offset', offset);
  return client.get(`/r/${restaurantId}/orders?${params}`).then((r) => r.data);
};

export const getOrderById = (restaurantId, id) =>
  client.get(`/r/${restaurantId}/orders/${id}`).then((r) => r.data.data);

// Bill Sessions
export const getBillSessions = (restaurantId, { start, end, status } = {}) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  if (status) params.append('status', status);
  return client.get(`/r/${restaurantId}/bill-sessions?${params}`).then((r) => r.data.data);
};

export const getBillSessionById = (restaurantId, id) =>
  client.get(`/r/${restaurantId}/bill-sessions/${id}`).then((r) => r.data.data);

// Payments
export const getPayments = (restaurantId, { start, end } = {}) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  return client.get(`/r/${restaurantId}/payments?${params}`).then((r) => r.data.data);
};

// Sales Report
export const getSalesReport = (restaurantId, { start, end, groupBy = 'day' }) =>
  client.get(`/r/${restaurantId}/sales-report?start=${start}&end=${end}&groupBy=${groupBy}`).then((r) => r.data.data);

// Staff Performance
export const getStaffPerformance = (restaurantId, { start, end }) =>
  client.get(`/r/${restaurantId}/staff-performance?start=${start}&end=${end}`).then((r) => r.data.data);

// Alerts
export const getAlerts = (restaurantId, { is_read, severity, type } = {}) => {
  const params = new URLSearchParams();
  if (is_read !== undefined) params.append('is_read', is_read);
  if (severity) params.append('severity', severity);
  if (type) params.append('type', type);
  const query = params.toString();
  return client.get(`/r/${restaurantId}/alerts${query ? '?' + query : ''}`).then((r) => r.data.data);
};

export const markAlertAsRead = (restaurantId, alertId) =>
  client.put(`/r/${restaurantId}/alerts/${alertId}/read`).then((r) => r.data);

export const markAllAlertsAsRead = async (restaurantId) => {
  const alerts = await getAlerts(restaurantId, { is_read: 0 });
  await Promise.all(alerts.map(alert => markAlertAsRead(restaurantId, alert.id)));
  return { success: true };
};

// Connected Devices
export const getConnectedDevices = (restaurantId) =>
  client.get(`/r/${restaurantId}/connected-devices`).then((r) => r.data.data);

// Tips
export const getTips = (restaurantId, { start, end } = {}) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  return client.get(`/r/${restaurantId}/tips?${params}`).then((r) => r.data.data);
};

// Reservations
export const getReservations = (restaurantId, { start, end, status } = {}) => {
  const params = new URLSearchParams();
  if (start) params.append('start', start);
  if (end) params.append('end', end);
  if (status) params.append('status', status);
  return client.get(`/r/${restaurantId}/reservations?${params}`).then((r) => r.data.data);
};

export const reservationsAPI = createCRUD('reservations');

// Cash Movements avec filtres
export const getCashMovementsFiltered = (restaurantId, { start, end, type } = {}) => {
  // Pour l'instant, récupérer tout et filtrer côté client
  // Le backend peut être étendu plus tard pour supporter les filtres
  return getCashMovements(restaurantId);
};

// Expenses avec filtres (côté client pour l'instant)
export const getExpensesFiltered = (restaurantId, { start, end, category_id } = {}) => {
  return expensesAPI.getAll(restaurantId);
};

// ==================== STOCK AUDIT API (lecture seule) ====================

// Caisse stock
export const getStockCashData = (restaurantId) =>
  client.get(`/stock/cash?restaurant_id=${restaurantId}`).then((r) => r.data.data);

export const getStockCashMovements = (restaurantId) =>
  client.get(`/stock/cash/movements?restaurant_id=${restaurantId}`).then((r) => r.data.data);

// Fournisseurs
export const getStockSuppliers = (restaurantId) =>
  client.get(`/stock/suppliers?restaurant_id=${restaurantId}`).then((r) => r.data.data);

// Pertes
export const getStockWaste = (restaurantId) =>
  client.get(`/stock/waste?restaurant_id=${restaurantId}`).then((r) => r.data.data);

export const getStockWasteStats = (restaurantId) =>
  client.get(`/stock/waste/stats?restaurant_id=${restaurantId}`).then((r) => r.data.data);

// Mouvements de stock
export const getStockMovements = (restaurantId, limit = 500) =>
  client.get(`/stock/movements?restaurant_id=${restaurantId}&limit=${limit}`).then((r) => r.data.data);

// Stats stock
export const getStockStats = (restaurantId) =>
  client.get(`/stock/stats?restaurant_id=${restaurantId}`).then((r) => r.data.data);

// Alertes stock
export const getStockAlerts = (restaurantId) =>
  client.get(`/stock/alerts?restaurant_id=${restaurantId}`).then((r) => r.data.data);

// Sessions d'inventaire
export const getInventorySessions = (restaurantId) =>
  client.get(`/stock/inventory-sessions?restaurant_id=${restaurantId}`).then((r) => r.data.data);

// Lots expiration
export const getExpiringBatches = (restaurantId) =>
  client.get(`/stock/batches/expiring?restaurant_id=${restaurantId}`).then((r) => r.data.data);

// Transfert caisse admin -> stock
export const transferToStockCash = (restaurantId, { amount, notes, created_by }) =>
  client.post(`/cash/transfer-to-stock?restaurant_id=${restaurantId}`, { amount, notes, created_by }).then((r) => r.data);

// ==================== API AVEC PAGINATION ====================

/**
 * Récupère les achats avec pagination
 * @param {string} restaurantId
 * @param {Object} options - { page, limit, supplier, status, start_date, end_date }
 * @returns {Promise<{ data: Array, pagination: Object }>}
 */
export const getStockPurchasesPaginated = (restaurantId, { page = 1, limit = 25, ...filters } = {}) => {
  const params = new URLSearchParams();
  params.append('restaurant_id', restaurantId);
  params.append('page', page);
  params.append('limit', limit);
  if (filters.supplier) params.append('supplier', filters.supplier);
  if (filters.status) params.append('status', filters.status);
  if (filters.start_date) params.append('start_date', filters.start_date);
  if (filters.end_date) params.append('end_date', filters.end_date);

  return client.get(`/stock/purchases?${params}`).then((r) => ({
    data: r.data.data,
    pagination: r.data.pagination
  }));
};

/**
 * Récupère les sorties avec pagination
 */
export const getStockOutputsPaginated = (restaurantId, { page = 1, limit = 25, ...filters } = {}) => {
  const params = new URLSearchParams();
  params.append('restaurant_id', restaurantId);
  params.append('page', page);
  params.append('limit', limit);
  if (filters.destination) params.append('destination', filters.destination);
  if (filters.status) params.append('status', filters.status);
  if (filters.start_date) params.append('start_date', filters.start_date);
  if (filters.end_date) params.append('end_date', filters.end_date);

  return client.get(`/stock/outputs?${params}`).then((r) => ({
    data: r.data.data,
    pagination: r.data.pagination
  }));
};

/**
 * Récupère les pertes avec pagination
 */
export const getStockWastePaginated = (restaurantId, { page = 1, limit = 25, ...filters } = {}) => {
  const params = new URLSearchParams();
  params.append('restaurant_id', restaurantId);
  params.append('page', page);
  params.append('limit', limit);
  if (filters.ingredient_id) params.append('ingredient_id', filters.ingredient_id);
  if (filters.waste_reason_id) params.append('waste_reason_id', filters.waste_reason_id);
  if (filters.status) params.append('status', filters.status);
  if (filters.start_date) params.append('start_date', filters.start_date);
  if (filters.end_date) params.append('end_date', filters.end_date);

  return client.get(`/stock/waste?${params}`).then((r) => ({
    data: r.data.data,
    pagination: r.data.pagination
  }));
};

/**
 * Récupère les logs d'audit avec pagination
 */
export const getStockAuditLogsPaginated = (restaurantId, { page = 1, limit = 50, ...filters } = {}) => {
  const params = new URLSearchParams();
  params.append('restaurant_id', restaurantId);
  params.append('page', page);
  params.append('limit', limit);
  if (filters.user_id) params.append('user_id', filters.user_id);
  if (filters.action_category) params.append('action_category', filters.action_category);
  if (filters.action_type) params.append('action_type', filters.action_type);
  if (filters.entity_type) params.append('entity_type', filters.entity_type);
  if (filters.start_date) params.append('start_date', filters.start_date);
  if (filters.end_date) params.append('end_date', filters.end_date);

  return client.get(`/stock/audit?${params}`).then((r) => ({
    data: r.data.data,
    pagination: r.data.pagination
  }));
};
