/**
 * Composant StatCard réutilisable pour afficher des statistiques
 * @param {Component} icon - Composant icône Lucide
 * @param {string} label - Libellé de la statistique
 * @param {string|number} value - Valeur principale
 * @param {string} subtext - Texte secondaire (optionnel)
 * @param {string} color - Couleur du thème (indigo, green, blue, orange, red, yellow, purple)
 * @param {string} className - Classes CSS additionnelles
 */
export default function StatCard({
  icon: Icon,
  label,
  value,
  subtext,
  color = 'indigo',
  className = ''
}) {
  const colors = {
    indigo: 'bg-indigo-50 text-indigo-600',
    green: 'bg-green-50 text-green-600',
    blue: 'bg-blue-50 text-blue-600',
    orange: 'bg-orange-50 text-orange-600',
    red: 'bg-red-50 text-red-600',
    yellow: 'bg-yellow-50 text-yellow-600',
    purple: 'bg-purple-50 text-purple-600',
    gray: 'bg-gray-50 text-gray-600',
    pink: 'bg-pink-50 text-pink-600',
    cyan: 'bg-cyan-50 text-cyan-600',
  };

  return (
    <div className={`bg-white rounded-lg border border-gray-200 p-4 ${className}`}>
      <div className="flex items-center gap-3">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${colors[color] || colors.indigo}`}>
          {Icon && <Icon className="w-6 h-6" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm text-gray-500 truncate">{label}</p>
          <p className="text-xl font-bold text-gray-900 truncate">{value}</p>
          {subtext && (
            <p className="text-xs text-gray-400 truncate">{subtext}</p>
          )}
        </div>
      </div>
    </div>
  );
}
