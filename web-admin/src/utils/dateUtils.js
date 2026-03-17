/**
 * Utilitaires pour la gestion des dates et timestamps
 */

/**
 * Parse un timestamp en millisecondes, peu importe le format d'entrée
 * Gère: string ISO, number en ms, number en secondes
 * @param {string|number|Date} value - La valeur à parser
 * @returns {number} - Timestamp en millisecondes
 */
export function parseTimestamp(value) {
  if (!value) return 0;

  // Si c'est déjà un objet Date
  if (value instanceof Date) {
    return value.getTime();
  }

  // Si c'est une string (format ISO ou autre)
  if (typeof value === 'string') {
    const parsed = new Date(value).getTime();
    return isNaN(parsed) ? 0 : parsed;
  }

  // Si c'est un number
  if (typeof value === 'number') {
    // Si le nombre est trop petit pour être en millisecondes (avant l'an 2000 en ms)
    // alors c'est probablement en secondes
    if (value < 946684800000 && value > 946684800) {
      return value * 1000; // Convertir secondes en millisecondes
    }
    return value;
  }

  return 0;
}

/**
 * Vérifie si un timestamp est dans une plage de dates
 * @param {string|number|Date} timestamp - Le timestamp à vérifier
 * @param {number} start - Début de la plage (en ms)
 * @param {number} end - Fin de la plage (en ms)
 * @returns {boolean}
 */
export function isInDateRange(timestamp, start, end) {
  const ts = parseTimestamp(timestamp);
  if (ts === 0) return false;
  return ts >= start && ts <= end;
}

/**
 * Formate une date pour l'affichage
 * @param {string|number|Date} value - La valeur à formater
 * @param {object} options - Options de formatage
 * @returns {string}
 */
export function formatDate(value, options = {}) {
  const ts = parseTimestamp(value);
  if (ts === 0) return '-';

  const defaultOptions = {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...options
  };

  return new Date(ts).toLocaleString('fr-FR', defaultOptions);
}

/**
 * Formate une date courte (sans l'heure)
 * @param {string|number|Date} value - La valeur à formater
 * @returns {string}
 */
export function formatDateShort(value) {
  const ts = parseTimestamp(value);
  if (ts === 0) return '-';

  return new Date(ts).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
}

/**
 * Obtient le jour de la date pour grouper par jour
 * @param {string|number|Date} value - La valeur
 * @returns {string} - Format dd/mm
 */
export function getDayKey(value) {
  const ts = parseTimestamp(value);
  if (ts === 0) return 'N/A';

  return new Date(ts).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit'
  });
}
