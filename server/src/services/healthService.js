/**
 * Service de Health Check et Monitoring
 * - Health checks approfondis
 * - Métriques de performance
 * - Alertes
 */

const os = require('os');
const { logger } = require('../config/logger');

class HealthService {
  constructor(db, options = {}) {
    this.db = db;
    this.startTime = Date.now();
    this.options = {
      memoryThreshold: options.memoryThreshold || 0.9, // 90% de mémoire utilisée
      cpuThreshold: options.cpuThreshold || 0.8, // 80% CPU
      dbResponseThreshold: options.dbResponseThreshold || 1000 // 1 seconde
    };

    // Métriques
    this.metrics = {
      requests: {
        total: 0,
        success: 0,
        errors: 0
      },
      database: {
        queries: 0,
        errors: 0
      },
      websocket: {
        connections: 0,
        messages: 0
      }
    };
  }

  /**
   * Incrémente les métriques
   */
  incrementMetric(category, metric, value = 1) {
    if (this.metrics[category] && this.metrics[category][metric] !== undefined) {
      this.metrics[category][metric] += value;
    }
  }

  /**
   * Health check simple (pour les load balancers)
   */
  getBasicHealth() {
    return {
      status: 'ok',
      timestamp: Date.now(),
      uptime: Math.floor((Date.now() - this.startTime) / 1000)
    };
  }

  /**
   * Health check complet avec toutes les vérifications
   */
  async getDetailedHealth() {
    const checks = {
      server: this.checkServer(),
      database: await this.checkDatabase(),
      memory: this.checkMemory(),
      disk: await this.checkDisk()
    };

    const allHealthy = Object.values(checks).every(c => c.status === 'healthy');
    const hasWarnings = Object.values(checks).some(c => c.status === 'warning');

    return {
      status: allHealthy ? 'healthy' : (hasWarnings ? 'degraded' : 'unhealthy'),
      timestamp: new Date().toISOString(),
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      checks,
      metrics: this.getMetrics()
    };
  }

  /**
   * Vérifie l'état du serveur
   */
  checkServer() {
    const cpuUsage = os.loadavg()[0] / os.cpus().length;

    return {
      status: cpuUsage < this.options.cpuThreshold ? 'healthy' : 'warning',
      pid: process.pid,
      nodeVersion: process.version,
      cpuUsage: `${(cpuUsage * 100).toFixed(1)}%`,
      cpuCount: os.cpus().length,
      platform: os.platform(),
      hostname: os.hostname()
    };
  }

  /**
   * Vérifie l'état de la base de données
   */
  async checkDatabase() {
    try {
      const startTime = Date.now();

      // Test simple de lecture
      if (this.db && this.db.db) {
        this.db.db.prepare('SELECT 1').get();
      }

      const responseTime = Date.now() - startTime;
      const isHealthy = responseTime < this.options.dbResponseThreshold;

      return {
        status: isHealthy ? 'healthy' : 'warning',
        responseTime: `${responseTime}ms`,
        type: 'SQLite'
      };
    } catch (error) {
      logger.error('Database health check failed', { error: error.message });
      return {
        status: 'unhealthy',
        error: error.message
      };
    }
  }

  /**
   * Vérifie l'utilisation de la mémoire
   */
  checkMemory() {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const memUsage = usedMem / totalMem;

    const processMemory = process.memoryUsage();

    return {
      status: memUsage < this.options.memoryThreshold ? 'healthy' : 'warning',
      system: {
        total: this.formatBytes(totalMem),
        free: this.formatBytes(freeMem),
        used: this.formatBytes(usedMem),
        usagePercent: `${(memUsage * 100).toFixed(1)}%`
      },
      process: {
        heapTotal: this.formatBytes(processMemory.heapTotal),
        heapUsed: this.formatBytes(processMemory.heapUsed),
        rss: this.formatBytes(processMemory.rss),
        external: this.formatBytes(processMemory.external)
      }
    };
  }

  /**
   * Vérifie l'espace disque
   */
  async checkDisk() {
    try {
      const fs = require('fs');
      const path = require('path');

      // Vérifier l'espace disponible dans le dossier data
      const dataDir = process.env.DB_PATH ? path.dirname(process.env.DB_PATH) : '.';

      // Simple vérification: on peut écrire dans le dossier
      const testFile = path.join(dataDir, '.health-check-test');
      fs.writeFileSync(testFile, 'test');
      fs.unlinkSync(testFile);

      return {
        status: 'healthy',
        writable: true,
        path: dataDir
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message
      };
    }
  }

  /**
   * Retourne les métriques actuelles
   */
  getMetrics() {
    return {
      ...this.metrics,
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Formate les bytes en format lisible
   */
  formatBytes(bytes) {
    const units = ['B', 'KB', 'MB', 'GB'];
    let unitIndex = 0;
    let size = bytes;

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex++;
    }

    return `${size.toFixed(2)} ${units[unitIndex]}`;
  }

  /**
   * Middleware Express pour tracker les requêtes
   */
  requestTracker() {
    return (req, res, next) => {
      this.incrementMetric('requests', 'total');

      res.on('finish', () => {
        if (res.statusCode >= 400) {
          this.incrementMetric('requests', 'errors');
        } else {
          this.incrementMetric('requests', 'success');
        }
      });

      next();
    };
  }

  /**
   * Routes Express pour le health check
   */
  setupRoutes(app) {
    // Health check simple (pour load balancer)
    app.get('/health', (req, res) => {
      res.json(this.getBasicHealth());
    });

    // Health check détaillé (pour monitoring)
    app.get('/health/detailed', async (req, res) => {
      try {
        const health = await this.getDetailedHealth();
        const statusCode = health.status === 'healthy' ? 200 :
          health.status === 'degraded' ? 200 : 503;
        res.status(statusCode).json(health);
      } catch (error) {
        res.status(503).json({
          status: 'unhealthy',
          error: error.message
        });
      }
    });

    // Métriques pour Prometheus (format simple)
    app.get('/metrics', (req, res) => {
      const metrics = this.getMetrics();
      const lines = [
        `# HELP app_requests_total Total number of requests`,
        `# TYPE app_requests_total counter`,
        `app_requests_total ${metrics.requests.total}`,
        `app_requests_success ${metrics.requests.success}`,
        `app_requests_errors ${metrics.requests.errors}`,
        `# HELP app_uptime_seconds Application uptime in seconds`,
        `# TYPE app_uptime_seconds gauge`,
        `app_uptime_seconds ${metrics.uptime}`,
        `# HELP app_memory_heap_bytes Process heap memory in bytes`,
        `# TYPE app_memory_heap_bytes gauge`,
        `app_memory_heap_bytes ${process.memoryUsage().heapUsed}`
      ];

      res.set('Content-Type', 'text/plain');
      res.send(lines.join('\n'));
    });
  }
}

module.exports = HealthService;
