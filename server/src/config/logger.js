/**
 * Configuration du logging centralisé avec Winston
 * - En production: logs structurés JSON pour parsing facile
 * - En développement: logs colorés et lisibles
 */

const isProduction = process.env.NODE_ENV === 'production';
const LOG_LEVEL = process.env.LOG_LEVEL || (isProduction ? 'info' : 'debug');

// Tenter d'utiliser Winston si disponible, sinon fallback console
let winston;
try {
  winston = require('winston');
} catch (e) {
  // Winston n'est pas installé, on utilise un logger console compatible
}

/**
 * Formater un message de log
 */
const formatLogMessage = (level, message, meta = {}) => {
  const timestamp = new Date().toISOString();

  if (isProduction) {
    // Format JSON structuré pour parsing (ELK, CloudWatch, etc.)
    return JSON.stringify({
      timestamp,
      level,
      message,
      ...meta,
      pid: process.pid,
      hostname: process.env.HOSTNAME || 'localhost'
    });
  }

  // Format lisible pour le développement
  const levelColors = {
    error: '\x1b[31m',   // Rouge
    warn: '\x1b[33m',    // Jaune
    info: '\x1b[36m',    // Cyan
    debug: '\x1b[90m',   // Gris
    verbose: '\x1b[90m'  // Gris
  };

  const color = levelColors[level] || '';
  const reset = '\x1b[0m';
  const metaStr = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';

  return `${timestamp} ${color}[${level.toUpperCase()}]${reset} ${message}${metaStr}`;
};

/**
 * Niveaux de log
 */
const levels = ['error', 'warn', 'info', 'debug', 'verbose'];
const currentLevelIndex = levels.indexOf(LOG_LEVEL);

/**
 * Logger principal
 */
const logger = {
  _shouldLog(level) {
    const levelIndex = levels.indexOf(level);
    return levelIndex <= currentLevelIndex;
  },

  error(message, meta = {}) {
    if (this._shouldLog('error')) {
      console.error(formatLogMessage('error', message, meta));
    }
  },

  warn(message, meta = {}) {
    if (this._shouldLog('warn')) {
      console.warn(formatLogMessage('warn', message, meta));
    }
  },

  info(message, meta = {}) {
    if (this._shouldLog('info')) {
      console.log(formatLogMessage('info', message, meta));
    }
  },

  debug(message, meta = {}) {
    if (this._shouldLog('debug')) {
      console.log(formatLogMessage('debug', message, meta));
    }
  },

  verbose(message, meta = {}) {
    if (this._shouldLog('verbose')) {
      console.log(formatLogMessage('verbose', message, meta));
    }
  },

  // Log d'audit pour les actions sensibles
  audit(action, details = {}) {
    const auditLog = {
      type: 'AUDIT',
      action,
      ...details,
      timestamp: new Date().toISOString()
    };

    if (isProduction) {
      console.log(JSON.stringify(auditLog));
    } else {
      console.log(`\x1b[35m[AUDIT]\x1b[0m ${action}`, details);
    }
  },

  // Log de sécurité
  security(event, details = {}) {
    const securityLog = {
      type: 'SECURITY',
      event,
      ...details,
      timestamp: new Date().toISOString()
    };

    // Toujours logger les événements de sécurité
    if (isProduction) {
      console.log(JSON.stringify(securityLog));
    } else {
      console.log(`\x1b[31m[SECURITY]\x1b[0m ${event}`, details);
    }
  },

  // Log HTTP pour les requêtes
  http(req, res, duration) {
    const logData = {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      ip: req.ip,
      userAgent: req.get('User-Agent')?.substring(0, 100)
    };

    if (res.statusCode >= 500) {
      this.error('HTTP Request Error', logData);
    } else if (res.statusCode >= 400) {
      this.warn('HTTP Request Warning', logData);
    } else {
      this.debug('HTTP Request', logData);
    }
  }
};

/**
 * Middleware Express pour le logging HTTP
 */
const httpLogger = () => {
  return (req, res, next) => {
    const startTime = Date.now();

    res.on('finish', () => {
      const duration = Date.now() - startTime;

      // Ne pas logger les health checks en production
      if (isProduction && (req.path === '/health' || req.path === '/api/health')) {
        return;
      }

      logger.http(req, res, duration);
    });

    next();
  };
};

/**
 * Rediriger console.log/error vers le logger en production
 */
const redirectConsole = () => {
  if (isProduction) {
    const originalLog = console.log;
    const originalError = console.error;
    const originalWarn = console.warn;

    console.log = (...args) => {
      if (typeof args[0] === 'string' && args[0].startsWith('{')) {
        // Déjà un JSON, ne pas transformer
        originalLog.apply(console, args);
      } else {
        logger.info(args.join(' '));
      }
    };

    console.error = (...args) => {
      logger.error(args.join(' '));
    };

    console.warn = (...args) => {
      logger.warn(args.join(' '));
    };
  }
};

module.exports = {
  logger,
  httpLogger,
  redirectConsole,
  LOG_LEVEL
};
