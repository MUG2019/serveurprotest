/**
 * Script d'initialisation de la base de données
 * Crée toutes les tables nécessaires
 */

const DatabaseService = require('../src/services/databaseService');
const path = require('path');

const DB_PATH = process.env.DB_PATH || './database.sqlite';

console.log('🗄️  Initialisation de la base de données...');
console.log(`📁 Chemin: ${DB_PATH}`);

try {
  const db = new DatabaseService(DB_PATH);
  db.initializeTables();

  // Créer 10 tables par défaut
  console.log('\n🪑 Création des tables du restaurant...');
  for (let i = 1; i <= 10; i++) {
    db.upsertTable(i, 'free');
  }
  console.log('✅ 10 tables créées');

  db.close();

  console.log('\n✅ Base de données initialisée avec succès!');
  console.log('💡 Vous pouvez maintenant exécuter "npm run seed" pour ajouter des données de démonstration');

} catch (error) {
  console.error('\n❌ Erreur lors de l\'initialisation:', error);
  process.exit(1);
}
