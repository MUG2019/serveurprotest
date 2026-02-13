/**
 * Service d'impression des tickets et additions
 * Permet de générer et imprimer des tickets de caisse
 * Fonctionne hors ligne grâce au cache local
 */

import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getServerUrl } from '../utils/api';

const RESTAURANT_INFO_CACHE_KEY = '@restaurant_info_cache';

class PrintService {
  constructor() {
    this.restaurantInfo = null;
  }

  /**
   * Charge les informations du restaurant (avec cache hors ligne)
   */
  async loadRestaurantInfo() {
    // D'abord, essayer de charger depuis le cache
    try {
      const cached = await AsyncStorage.getItem(RESTAURANT_INFO_CACHE_KEY);
      if (cached) {
        this.restaurantInfo = JSON.parse(cached);
      }
    } catch (cacheError) {
      console.log('Pas de cache disponible');
    }

    // Ensuite, essayer de mettre à jour depuis le serveur
    try {
      const serverUrl = await getServerUrl();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000); // Timeout 3s

      const response = await fetch(`${serverUrl}/api/restaurant`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const data = await response.json();
      if (data.success && data.data) {
        this.restaurantInfo = data.data;
        // Sauvegarder dans le cache pour utilisation hors ligne
        await AsyncStorage.setItem(RESTAURANT_INFO_CACHE_KEY, JSON.stringify(data.data));
      }
    } catch (error) {
      console.log('Mode hors ligne - utilisation du cache pour les infos restaurant');
    }

    // Si toujours pas d'infos, utiliser des valeurs par défaut
    if (!this.restaurantInfo) {
      this.restaurantInfo = {
        name: 'Restaurant',
        address: '',
        phone: '',
      };
    }

    return this.restaurantInfo;
  }

  /**
   * Formate un prix
   */
  formatPrice(amount) {
    const currency = this.restaurantInfo?.currency || 'GNF';
    return new Intl.NumberFormat('fr-FR').format(amount || 0) + ' ' + currency;
  }

  /**
   * Formate une date
   */
  formatDate(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  /**
   * Formate une heure
   */
  formatTime(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  /**
   * Génère le HTML du ticket pour une session (addition)
   */
  generateBillHTML(session, options = {}) {
    const { includeDetails = true } = options;
    const restaurant = this.restaurantInfo || {};
    const now = Date.now();

    // Calculer tous les articles de toutes les commandes
    const allItems = [];
    if (session.orders) {
      session.orders.forEach((order, orderIndex) => {
        if (order.items) {
          order.items.forEach(item => {
            // Vérifier si l'article existe déjà
            const existing = allItems.find(i => i.name === item.name && i.unit_price === item.unit_price);
            if (existing) {
              existing.quantity += item.quantity;
              existing.total_price += item.total_price;
            } else {
              allItems.push({
                name: item.name,
                quantity: item.quantity,
                unit_price: item.unit_price,
                total_price: item.total_price,
              });
            }
          });
        }
      });
    }

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: 'Courier New', monospace;
      font-size: 12px;
      width: 80mm;
      padding: 5mm;
      background: white;
    }
    .header {
      text-align: center;
      margin-bottom: 10px;
      padding-bottom: 10px;
      border-bottom: 1px dashed #000;
    }
    .restaurant-name {
      font-size: 18px;
      font-weight: bold;
      margin-bottom: 5px;
    }
    .restaurant-info {
      font-size: 10px;
      color: #333;
    }
    .ticket-info {
      margin: 10px 0;
      padding: 10px 0;
      border-bottom: 1px dashed #000;
    }
    .ticket-row {
      display: flex;
      justify-content: space-between;
      margin: 3px 0;
    }
    .items-header {
      display: flex;
      justify-content: space-between;
      font-weight: bold;
      padding: 5px 0;
      border-bottom: 1px solid #000;
      margin-bottom: 5px;
    }
    .item-row {
      display: flex;
      justify-content: space-between;
      padding: 3px 0;
    }
    .item-name {
      flex: 1;
    }
    .item-qty {
      width: 30px;
      text-align: center;
    }
    .item-price {
      width: 70px;
      text-align: right;
    }
    .totals {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px dashed #000;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 3px 0;
    }
    .grand-total {
      font-size: 16px;
      font-weight: bold;
      margin-top: 5px;
      padding-top: 5px;
      border-top: 2px solid #000;
    }
    .footer {
      margin-top: 15px;
      padding-top: 10px;
      border-top: 1px dashed #000;
      text-align: center;
      font-size: 10px;
    }
    .thank-you {
      font-size: 14px;
      font-weight: bold;
      margin-bottom: 5px;
    }
    .orders-detail {
      margin: 10px 0;
      padding: 10px 0;
      border-top: 1px dashed #000;
    }
    .order-header {
      font-weight: bold;
      margin: 5px 0;
      padding: 3px 0;
      background: #f0f0f0;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="restaurant-name">${restaurant.name || 'Restaurant'}</div>
    <div class="restaurant-info">
      ${restaurant.address ? `<div>${restaurant.address}</div>` : ''}
      ${restaurant.phone ? `<div>Tel: ${restaurant.phone}</div>` : ''}
    </div>
  </div>

  <div class="ticket-info">
    <div class="ticket-row">
      <span>Table:</span>
      <span><strong>${session.table_name}</strong></span>
    </div>
    <div class="ticket-row">
      <span>Date:</span>
      <span>${this.formatDate(now)}</span>
    </div>
    <div class="ticket-row">
      <span>Heure:</span>
      <span>${this.formatTime(now)}</span>
    </div>
    ${session.server_name ? `
    <div class="ticket-row">
      <span>Serveur:</span>
      <span>${session.server_name}</span>
    </div>
    ` : ''}
    <div class="ticket-row">
      <span>Nb commandes:</span>
      <span>${session.orders?.length || 0}</span>
    </div>
  </div>

  <div class="items-section">
    <div class="items-header">
      <span class="item-name">Article</span>
      <span class="item-qty">Qte</span>
      <span class="item-price">Prix</span>
    </div>
    ${allItems.map(item => `
      <div class="item-row">
        <span class="item-name">${item.name}</span>
        <span class="item-qty">${item.quantity}</span>
        <span class="item-price">${this.formatPrice(item.total_price)}</span>
      </div>
    `).join('')}
  </div>

  <div class="totals">
    <div class="total-row grand-total">
      <span>TOTAL A PAYER</span>
      <span>${this.formatPrice(session.total_amount)}</span>
    </div>
  </div>

  ${includeDetails && session.orders && session.orders.length > 1 ? `
  <div class="orders-detail">
    <div style="text-align: center; font-weight: bold; margin-bottom: 5px;">
      --- Detail par commande ---
    </div>
    ${session.orders.map((order, idx) => `
      <div class="order-header">
        Cmd #${idx + 1} - ${this.formatTime(order.created_at)}
      </div>
      ${order.items?.map(item => `
        <div class="item-row" style="font-size: 10px;">
          <span class="item-name">${item.quantity}x ${item.name}</span>
          <span class="item-price">${this.formatPrice(item.total_price)}</span>
        </div>
      `).join('')}
    `).join('')}
  </div>
  ` : ''}

  <div class="footer">
    <div class="thank-you">Merci de votre visite !</div>
    <div>A bientot</div>
    ${restaurant.website ? `<div>${restaurant.website}</div>` : ''}
  </div>
</body>
</html>
    `;

    return html;
  }

  /**
   * Imprime une addition
   */
  async printBill(session, options = {}) {
    try {
      // Charger les infos du restaurant si pas encore fait
      if (!this.restaurantInfo) {
        await this.loadRestaurantInfo();
      }

      const html = this.generateBillHTML(session, options);

      // Imprimer
      await Print.printAsync({
        html,
        width: 302, // 80mm en points (80 * 72 / 19.05)
        height: 792, // Hauteur auto
      });

      return { success: true };
    } catch (error) {
      console.error('Erreur lors de l\'impression:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Génère un PDF et le partage
   */
  async shareBillAsPDF(session, options = {}) {
    try {
      // Charger les infos du restaurant si pas encore fait
      if (!this.restaurantInfo) {
        await this.loadRestaurantInfo();
      }

      const html = this.generateBillHTML(session, options);

      // Générer le PDF
      const { uri } = await Print.printToFileAsync({
        html,
        width: 302,
        height: 792,
      });

      // Vérifier si le partage est disponible
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: `Addition Table ${session.table_name}`,
          UTI: 'com.adobe.pdf',
        });
        return { success: true };
      } else {
        return { success: false, error: 'Partage non disponible sur cet appareil' };
      }
    } catch (error) {
      console.error('Erreur lors du partage:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Génère le HTML d'un ticket de commande individuel
   */
  generateOrderTicketHTML(order, tableName) {
    const restaurant = this.restaurantInfo || {};

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Courier New', monospace;
      font-size: 12px;
      width: 80mm;
      padding: 5mm;
    }
    .header {
      text-align: center;
      margin-bottom: 10px;
      font-weight: bold;
      font-size: 14px;
    }
    .info-row {
      display: flex;
      justify-content: space-between;
      margin: 3px 0;
    }
    .items {
      margin: 10px 0;
      padding: 10px 0;
      border-top: 1px dashed #000;
      border-bottom: 1px dashed #000;
    }
    .item {
      padding: 5px 0;
      font-size: 14px;
    }
    .item-notes {
      font-size: 10px;
      color: #666;
      font-style: italic;
      margin-left: 15px;
    }
    .footer {
      text-align: center;
      margin-top: 10px;
      font-size: 10px;
    }
  </style>
</head>
<body>
  <div class="header">
    BON DE COMMANDE
  </div>

  <div class="info-section">
    <div class="info-row">
      <span>Table:</span>
      <span><strong>${tableName}</strong></span>
    </div>
    <div class="info-row">
      <span>Heure:</span>
      <span>${this.formatTime(order.created_at)}</span>
    </div>
    ${order.server_name ? `
    <div class="info-row">
      <span>Serveur:</span>
      <span>${order.server_name}</span>
    </div>
    ` : ''}
  </div>

  <div class="items">
    ${order.items?.map(item => `
      <div class="item">
        <strong>${item.quantity}x</strong> ${item.name}
        ${item.notes ? `<div class="item-notes">Note: ${item.notes}</div>` : ''}
      </div>
    `).join('')}
  </div>

  ${order.general_notes ? `
  <div style="margin: 10px 0; font-style: italic;">
    Notes: ${order.general_notes}
  </div>
  ` : ''}

  <div class="footer">
    ${this.formatDate(order.created_at)} - ${this.formatTime(order.created_at)}
  </div>
</body>
</html>
    `;

    return html;
  }

  /**
   * Imprime un bon de commande (pour la cuisine)
   */
  async printOrderTicket(order, tableName) {
    try {
      if (!this.restaurantInfo) {
        await this.loadRestaurantInfo();
      }

      const html = this.generateOrderTicketHTML(order, tableName);

      await Print.printAsync({
        html,
        width: 302,
        height: 400,
      });

      return { success: true };
    } catch (error) {
      console.error('Erreur lors de l\'impression du bon:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Génère le HTML pour un ticket de commande à emporter/livraison
   */
  generateTakeawayBillHTML(takeaway) {
    const restaurant = this.restaurantInfo || {};
    const now = Date.now();
    const order = takeaway.order || {};
    const items = order.items || [];
    const isDelivery = takeaway.order_type === 'delivery';
    const deliveryFee = takeaway.delivery_fee || 0;
    const subtotal = order.total_amount || 0;
    const total = subtotal + deliveryFee;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: 'Courier New', monospace;
      font-size: 12px;
      width: 80mm;
      padding: 5mm;
      background: white;
    }
    .header {
      text-align: center;
      margin-bottom: 10px;
    }
    .restaurant-name {
      font-size: 18px;
      font-weight: bold;
      margin-bottom: 5px;
    }
    .restaurant-info {
      font-size: 10px;
      color: #666;
    }
    .order-type-badge {
      display: inline-block;
      background: ${isDelivery ? '#3b82f6' : '#10b981'};
      color: white;
      padding: 5px 15px;
      border-radius: 15px;
      font-weight: bold;
      font-size: 14px;
      margin: 10px 0;
    }
    .divider {
      border-top: 1px dashed #ccc;
      margin: 10px 0;
    }
    .section-title {
      font-weight: bold;
      font-size: 11px;
      margin-bottom: 5px;
      text-transform: uppercase;
    }
    .customer-info {
      margin: 10px 0;
    }
    .customer-name {
      font-size: 14px;
      font-weight: bold;
    }
    .customer-phone {
      font-size: 11px;
      color: #666;
    }
    .address-box {
      background: #f5f5f5;
      padding: 8px;
      border-radius: 5px;
      margin: 10px 0;
    }
    .address-label {
      font-size: 10px;
      color: #666;
      margin-bottom: 3px;
    }
    .address-text {
      font-size: 12px;
    }
    .items-section {
      margin: 10px 0;
    }
    .item-row {
      display: flex;
      justify-content: space-between;
      padding: 3px 0;
      border-bottom: 1px dotted #eee;
    }
    .item-name {
      flex: 1;
    }
    .item-price {
      text-align: right;
      min-width: 80px;
    }
    .totals {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 2px solid #333;
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 3px 0;
    }
    .grand-total {
      font-size: 16px;
      font-weight: bold;
      margin-top: 5px;
      padding-top: 5px;
      border-top: 1px solid #333;
    }
    .footer {
      text-align: center;
      margin-top: 15px;
      font-size: 10px;
      color: #666;
    }
    .thank-you {
      font-size: 12px;
      font-weight: bold;
      margin-bottom: 5px;
    }
    .notes-box {
      background: #fff9e6;
      border: 1px solid #ffd700;
      padding: 8px;
      border-radius: 5px;
      margin: 10px 0;
      font-size: 11px;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="restaurant-name">${restaurant.name || 'Restaurant'}</div>
    ${restaurant.address ? `<div class="restaurant-info">${restaurant.address}</div>` : ''}
    ${restaurant.phone ? `<div class="restaurant-info">Tel: ${restaurant.phone}</div>` : ''}
  </div>

  <div style="text-align: center;">
    <div class="order-type-badge">
      ${isDelivery ? 'LIVRAISON' : 'A EMPORTER'}
    </div>
  </div>

  <div class="divider"></div>

  <div class="customer-info">
    <div class="customer-name">${takeaway.customer_name || 'Client'}</div>
    ${takeaway.customer_phone ? `<div class="customer-phone">Tel: ${takeaway.customer_phone}</div>` : ''}
  </div>

  ${isDelivery && takeaway.delivery_address ? `
  <div class="address-box">
    <div class="address-label">Adresse de livraison:</div>
    <div class="address-text">${takeaway.delivery_address}</div>
  </div>
  ` : ''}

  <div class="divider"></div>

  <div class="total-row">
    <span>Date:</span>
    <span>${this.formatDate(now)}</span>
  </div>
  <div class="total-row">
    <span>Heure:</span>
    <span>${this.formatTime(now)}</span>
  </div>

  <div class="divider"></div>

  <div class="items-section">
    <div class="section-title">Articles</div>
    ${items.map(item => `
      <div class="item-row">
        <span class="item-name">${item.quantity}x ${item.name}</span>
        <span class="item-price">${this.formatPrice(item.total_price)}</span>
      </div>
    `).join('')}
  </div>

  <div class="totals">
    <div class="total-row">
      <span>Sous-total</span>
      <span>${this.formatPrice(subtotal)}</span>
    </div>
    ${deliveryFee > 0 ? `
    <div class="total-row">
      <span>Frais de livraison</span>
      <span>${this.formatPrice(deliveryFee)}</span>
    </div>
    ` : ''}
    <div class="total-row grand-total">
      <span>TOTAL</span>
      <span>${this.formatPrice(total)}</span>
    </div>
  </div>

  ${takeaway.notes ? `
  <div class="notes-box">
    <strong>Notes:</strong> ${takeaway.notes}
  </div>
  ` : ''}

  <div class="footer">
    <div class="thank-you">Merci pour votre commande !</div>
    <div>A bientot</div>
    ${restaurant.website ? `<div>${restaurant.website}</div>` : ''}
  </div>
</body>
</html>
    `;

    return html;
  }

  /**
   * Imprime un ticket pour commande à emporter/livraison
   */
  async printTakeawayBill(takeaway) {
    try {
      if (!this.restaurantInfo) {
        await this.loadRestaurantInfo();
      }

      const html = this.generateTakeawayBillHTML(takeaway);

      await Print.printAsync({
        html,
        width: 302,
        height: 792,
      });

      return { success: true };
    } catch (error) {
      console.error('Erreur lors de l\'impression:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Partage un ticket de commande à emporter/livraison en PDF
   */
  async shareTakeawayBillAsPDF(takeaway) {
    try {
      if (!this.restaurantInfo) {
        await this.loadRestaurantInfo();
      }

      const html = this.generateTakeawayBillHTML(takeaway);

      const { uri } = await Print.printToFileAsync({
        html,
        width: 302,
        height: 792,
      });

      if (await Sharing.isAvailableAsync()) {
        const orderType = takeaway.order_type === 'delivery' ? 'Livraison' : 'Emporter';
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: `${orderType} - ${takeaway.customer_name}`,
          UTI: 'com.adobe.pdf',
        });
        return { success: true };
      } else {
        return { success: false, error: 'Partage non disponible sur cet appareil' };
      }
    } catch (error) {
      console.error('Erreur lors du partage:', error);
      return { success: false, error: error.message };
    }
  }
}

// Export singleton
export default new PrintService();
