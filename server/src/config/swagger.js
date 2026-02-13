/**
 * Configuration Swagger/OpenAPI
 */

const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Restaurant Orders API',
      version: '1.0.0',
      description: `
API REST pour le système de gestion des commandes restaurant.
Fonctionne entièrement hors ligne sur réseau local.

## Authentification
L'API utilise JWT Bearer tokens. Obtenez un token via \`/api/auth/login\`.

## Rôles
- **admin**: Accès complet à toutes les fonctionnalités
- **server**: Gestion des commandes et tables
- **kitchen**: Vue cuisine des commandes
- **stock_manager**: Gestion des stocks
      `,
      contact: {
        name: 'Restaurant Orders'
      }
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Serveur de développement'
      }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Token JWT obtenu via /api/auth/login'
        }
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            error: { type: 'string', example: 'Message d\'erreur' }
          }
        },
        Success: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            data: { type: 'object' }
          }
        },
        User: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            username: { type: 'string', example: 'jean.dupont' },
            full_name: { type: 'string', example: 'Jean Dupont' },
            role: { type: 'string', enum: ['admin', 'server', 'kitchen', 'stock_manager'] },
            is_active: { type: 'integer', enum: [0, 1] }
          }
        },
        LoginRequest: {
          type: 'object',
          required: ['username', 'password'],
          properties: {
            username: { type: 'string', example: 'admin' },
            password: { type: 'string', example: 'password123' }
          }
        },
        LoginResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            data: {
              type: 'object',
              properties: {
                user: { $ref: '#/components/schemas/User' },
                token: { type: 'string' },
                expiresIn: { type: 'string', example: '7d' }
              }
            }
          }
        },
        MenuItem: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string', example: 'Burger Classic' },
            category: { type: 'string', example: 'Plats' },
            price: { type: 'number', example: 12.50 },
            description: { type: 'string' },
            available: { type: 'integer', enum: [0, 1] },
            stock_quantity: { type: 'integer', nullable: true }
          }
        },
        Order: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            table_name: { type: 'string', example: 'T1' },
            total_amount: { type: 'number', example: 45.00 },
            status: { type: 'string', enum: ['new', 'preparing', 'ready', 'served'] },
            server_name: { type: 'string' },
            created_at: { type: 'integer', description: 'Timestamp en millisecondes' },
            items: {
              type: 'array',
              items: { $ref: '#/components/schemas/OrderItem' }
            }
          }
        },
        OrderItem: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            menu_item_id: { type: 'string' },
            name: { type: 'string' },
            quantity: { type: 'integer' },
            unit_price: { type: 'number' },
            total_price: { type: 'number' },
            notes: { type: 'string' }
          }
        },
        Table: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            table_name: { type: 'string', example: 'T1' },
            zone_id: { type: 'string' },
            status: { type: 'string', enum: ['free', 'occupied', 'reserved'] },
            capacity: { type: 'integer', example: 4 }
          }
        },
        Zone: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string', example: 'Terrasse' },
            description: { type: 'string' },
            color: { type: 'string', example: '#3498db' }
          }
        },
        Category: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string', example: 'Boissons' },
            sort_order: { type: 'integer' },
            icon: { type: 'string' }
          }
        }
      }
    },
    tags: [
      { name: 'Auth', description: 'Authentification' },
      { name: 'Orders', description: 'Gestion des commandes' },
      { name: 'Menu', description: 'Gestion du menu' },
      { name: 'Tables', description: 'Gestion des tables' },
      { name: 'Zones', description: 'Gestion des zones' },
      { name: 'Users', description: 'Gestion des utilisateurs' },
      { name: 'Categories', description: 'Gestion des catégories' },
      { name: 'Stats', description: 'Statistiques et rapports' },
      { name: 'Stock', description: 'Gestion des stocks' },
      { name: 'Cash', description: 'Gestion de la caisse' },
      { name: 'PaymentMethods', description: 'Modes de paiement' }
    ]
  },
  apis: ['./src/routes/*.js']
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
