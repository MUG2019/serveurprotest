/**
 * Script de sauvegarde de la base de données
 * Crée une copie horodatée de la base de données
 */

const fs = require('fs');
const path = require('path');

const DB_PATH = process.env.DB_PATH || './database.sqlite';
const BACKUP_DIR = './backups';

console.log('💾 Sauvegarde de la base de données...');

try {
  // Créer le dossier backups s'il n'existe pas
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    console.log(`📁 Dossier ${BACKUP_DIR} créé`);
  }

  // Vérifier que la base de données existe
  if (!fs.existsSync(DB_PATH)) {
    console.error(`❌ La base de données ${DB_PATH} n'existe pas`);
    process.exit(1);
  }

  // Créer le nom du fichier de sauvegarde avec timestamp
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFileName = `backup-${timestamp}.sqlite`;
  const backupPath = path.join(BACKUP_DIR, backupFileName);

  // Copier le fichier
  fs.copyFileSync(DB_PATH, backupPath);

  const stats = fs.statSync(backupPath);
  const fileSizeInMB = (stats.size / (1024 * 1024)).toFixed(2);

  console.log(`✅ Sauvegarde créée avec succès!`);
  console.log(`📁 Fichier: ${backupPath}`);
  console.log(`📊 Taille: ${fileSizeInMB} MB`);

  // Lister toutes les sauvegardes
  const backups = fs.readdirSync(BACKUP_DIR)
    .filter(file => file.endsWith('.sqlite'))
    .sort()
    .reverse();

  console.log(`\n📚 Sauvegardes disponibles (${backups.length}):`);
  backups.slice(0, 5).forEach(backup => {
    const backupStats = fs.statSync(path.join(BACKUP_DIR, backup));
    const size = (backupStats.size / (1024 * 1024)).toFixed(2);
    console.log(`  - ${backup} (${size} MB)`);
  });

  if (backups.length > 5) {
    console.log(`  ... et ${backups.length - 5} autres`);
  }

  // Nettoyer les anciennes sauvegardes (garder les 10 dernières)
  const MAX_BACKUPS = 10;
  if (backups.length > MAX_BACKUPS) {
    console.log(`\n🧹 Nettoyage des anciennes sauvegardes...`);
    const toDelete = backups.slice(MAX_BACKUPS);
    toDelete.forEach(backup => {
      fs.unlinkSync(path.join(BACKUP_DIR, backup));
      console.log(`  ✓ Supprimé: ${backup}`);
    });
    console.log(`✅ ${toDelete.length} anciennes sauvegardes supprimées`);
  }

} catch (error) {
  console.error('\n❌ Erreur lors de la sauvegarde:', error);
  process.exit(1);
}
